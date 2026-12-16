import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Framework-agnostic Three.js wrapper. React only talks to this class through
 * its public methods; it never touches the scene graph directly. That keeps
 * rendering concerns out of React's render cycle (no re-render per frame).
 */
export class ViewerEngine {
  constructor(container, { onPick } = {}) {
    this.container = container;
    this.onPick = onPick;
    this.model = null;
    this.wireframe = false;
    this.tint = null;
    this.annotations = [];
    this.markers = new Map();
    this.loadToken = 0;
    this.gridOn = true;
    this.grid = null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e1120');

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    this.camera.position.set(2.5, 1.5, 3.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';

    // Minimal light rig: ambient fill + one key directional light.
    this.ambient = new THREE.AmbientLight(0xffffff, 0.8);
    this.key = new THREE.DirectionalLight(0xffffff, 2.2);
    this.key.position.set(5, 8, 6);
    this.scene.add(this.ambient, this.key);

    // Rotate (left drag), zoom (wheel / pinch), pan (right drag / two-finger).
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enableRotate = this.controls.enableZoom = this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;

    this.overlay = document.createElement('div');
    this.overlay.className = 'annotation-layer';
    container.appendChild(this.overlay);

    this.raycaster = new THREE.Raycaster();
    this.renderer.domElement.addEventListener('dblclick', this.handleDoubleClick);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.updateMarkers();
    });
  }

  // ---------- public API ----------

  loadModel(url) {
    const token = ++this.loadToken; // ignore stale loads if the user picks another file quickly
    return new Promise((resolve, reject) => {
      // A model may only read itself and embedded data: no requests to third-party hosts.
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((u) => (u === url || /^(data|blob):/.test(u) ? u : 'data:,'));
      new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).load(
        url,
        (gltf) => {
          if (token !== this.loadToken) return this.disposeObject(gltf.scene);
          this.setModel(gltf.scene);
          resolve();
        },
        undefined,
        (err) => token === this.loadToken && reject(new Error(err?.message || 'Could not load model')),
      );
    });
  }

  loadFallback() {
    const mesh = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.6, 0.22, 200, 32),
      new THREE.MeshStandardMaterial({ color: '#7c9cff', metalness: 0.6, roughness: 0.3 }),
    );
    this.setModel(mesh);
  }

  setAutoRotate(on) {
    this.controls.autoRotate = on;
    this.controls.autoRotateSpeed = 1.6;
  }

  setGrid(on) {
    this.gridOn = on;
    if (this.grid) this.grid.visible = on;
  }

  setBackground(hex) {
    this.scene.background = new THREE.Color(hex);
  }

  setWireframe(on) {
    this.wireframe = on;
    this.forEachMaterial((m) => (m.wireframe = on));
  }

  /** HDRI-style image based lighting (generated procedurally; no external file needed). */
  setEnvironment(on) {
    if (on && !this.envTexture) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.envTexture = pmrem.fromScene(room, 0.04).texture;
      room.dispose();
      pmrem.dispose();
    }
    this.scene.environment = on ? this.envTexture : null;
    this.ambient.intensity = on ? 0.2 : 0.8;
  }

  /** Material override: pass a hex to tint every material, or null to restore originals. */
  setTint(hex) {
    this.tint = hex;
    this.forEachMaterial((m) => {
      if (!m.color) return;
      m.userData.origColor ??= m.color.clone();
      hex ? m.color.set(hex) : m.color.copy(m.userData.origColor);
    });
  }

  setAnnotations(list) {
    this.annotations = list;
    const ids = new Set(list.map((a) => a.id));
    for (const [id, el] of this.markers) {
      if (!ids.has(id)) { el.remove(); this.markers.delete(id); }
    }
    list.forEach((a, i) => {
      let el = this.markers.get(a.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'hotspot';
        this.overlay.appendChild(el);
        this.markers.set(a.id, el);
      }
      el.innerHTML = `<span class="dot">${i + 1}</span><span class="tag"></span>`;
      el.querySelector('.tag').textContent = a.label; // textContent: labels are user input
    });
  }

  /** PNG of the current view (hotspot labels are HTML and are not included). */
  screenshot() {
    this.renderer.render(this.scene, this.camera); // the buffer is only readable right after a render
    return this.renderer.domElement.toDataURL('image/png');
  }

  resetView() {
    if (this.model) this.frameModel();
  }

  dispose() {
    this.loadToken++;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('dblclick', this.handleDoubleClick);
    this.controls.dispose();
    if (this.model) this.disposeObject(this.model);
    this.envTexture?.dispose();
    if (this.grid) { this.grid.geometry.dispose(); this.grid.material.dispose(); }
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.overlay.remove();
  }

  // ---------- internals ----------

  setModel(object) {
    if (this.model) {
      this.scene.remove(this.model);
      this.disposeObject(this.model);
    }
    this.model = object;
    this.scene.add(object);
    this.frameModel();
    // Re-apply current UI state to the new model.
    this.setWireframe(this.wireframe);
    this.setTint(this.tint);
  }

  /** Centre the model at the origin and place the camera so it fits the viewport. */
  frameModel() {
    const box = new THREE.Box3().setFromObject(this.model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    this.model.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    // Fit the narrower field of view so portrait screens don't crop the model.
    const halfV = Math.tan((this.camera.fov * Math.PI) / 360);
    const dist = (maxDim / (2 * halfV * Math.min(1, this.camera.aspect))) * 1.6;
    this.camera.position.set(dist * 0.7, dist * 0.45, dist);
    this.camera.near = maxDim / 100;
    this.camera.far = maxDim * 100;
    this.camera.updateProjectionMatrix();
    // Soft floor grid under the model for depth and scale.
    if (this.grid) { this.scene.remove(this.grid); this.grid.geometry.dispose(); this.grid.material.dispose(); }
    this.grid = new THREE.GridHelper(maxDim * 4, 48, 0x8b5cf6, 0x6b7280);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.22;
    this.grid.position.y = -size.y / 2;
    this.grid.visible = this.gridOn;
    this.scene.add(this.grid);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = maxDim * 0.2;
    this.controls.maxDistance = maxDim * 20;
    this.controls.update();
  }

  forEachMaterial(fn) {
    this.model?.traverse((o) => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(fn);
    });
  }

  disposeObject(root) {
    root.traverse((o) => {
      o.geometry?.dispose();
      [o.material].flat().filter(Boolean).forEach((m) => {
        Object.values(m).forEach((v) => v?.isTexture && v.dispose());
        m.dispose();
      });
    });
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  handleDoubleClick = (e) => {
    if (!this.model || !this.onPick) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.model, true)[0];
    if (hit) this.onPick(hit.point.toArray().map((n) => +n.toFixed(4)));
  };

  updateMarkers() {
    if (!this.annotations.length) return;
    const { clientWidth: w, clientHeight: h } = this.container;
    const v = new THREE.Vector3();
    for (const a of this.annotations) {
      const el = this.markers.get(a.id);
      if (!el) continue;
      v.set(...a.position).project(this.camera);
      const visible = v.z < 1;
      el.style.display = visible ? 'block' : 'none';
      if (visible) el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }
}
