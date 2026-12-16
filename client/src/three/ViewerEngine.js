import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTurntable, tintTurntable } from './turntable.js';

/**
 * Framework-agnostic Three.js wrapper. React only talks to this class through
 * its public methods; it never touches the scene graph directly. That keeps
 * rendering concerns out of React's render cycle (no re-render per frame).
 */
const VIEWS = {
  hero: [0.7, 0.45, 1],
  front: [0, 0.12, 1],
  side: [1, 0.12, 0],
  top: [0, 1, 0.001],
};
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => 1 - Math.pow(1 - t, 3);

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
    this.stage = null;
    this.tween = null;
    this.intro = null;
    this.pickMode = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#161c33');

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
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.controls.addEventListener('start', () => (this.tween = null)); // the user always wins over animation

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.renderer.setAnimationLoop(() => {
      this.animate(performance.now());
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.updateMarkers();
    });
  }

  // ---------- public API ----------

  loadModel(url, onProgress) {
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
        (e) => token === this.loadToken && e.total && onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100))),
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
    if (this.stage) this.stage.visible = on;
  }

  setBackground(hex) {
    this.scene.background = new THREE.Color(hex);
    if (this.stage) tintTurntable(this.stage, this.scene.background);
  }

  setPickMode(on) {
    this.pickMode = on;
    this.renderer.domElement.style.cursor = on ? 'crosshair' : 'grab';
  }

  /** Fly the camera to a named view, orbiting around the model rather than cutting through it. */
  setView(name, duration = 900) {
    if (!this.model || !VIEWS[name]) return;
    const to = new THREE.Spherical().setFromVector3(new THREE.Vector3(...VIEWS[name]));
    to.radius = this.fitDistance * Math.hypot(...VIEWS.hero);
    const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    this.flyTo(from, to, duration);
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
    this.setView('hero');
  }

  dispose() {
    this.loadToken++;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('dblclick', this.handleDoubleClick);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    if (this.model) this.disposeObject(this.model);
    this.envTexture?.dispose();
    if (this.stage) this.disposeObject(this.stage);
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
    this.fitDistance = (maxDim / (2 * halfV * Math.min(1, this.camera.aspect))) * 1.85;
    this.camera.near = maxDim / 100;
    this.camera.far = maxDim * 100;
    this.camera.updateProjectionMatrix();
    this.buildStage(size, maxDim);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = maxDim * 0.2;
    this.controls.maxDistance = maxDim * 20;

    // Entrance: the camera swings round while the product settles onto the turntable.
    const end = new THREE.Spherical().setFromVector3(new THREE.Vector3(...VIEWS.hero));
    end.radius *= this.fitDistance;
    const start = new THREE.Spherical(end.radius * 1.7, end.phi - 0.45, end.theta - 1.9);
    this.flyTo(start, end, 1600);
    this.intro = calm() ? null : { t0: performance.now(), rest: this.model.position.y, lift: maxDim * 0.3 };
  }

  buildStage(size, maxDim) {
    if (this.stage) {
      this.scene.remove(this.stage);
      this.disposeObject(this.stage);
    }
    this.stage = createTurntable(size, maxDim);
    this.stage.visible = this.gridOn;
    this.scene.add(this.stage);
    tintTurntable(this.stage, this.scene.background);
  }

  flyTo(from, to, duration) {
    const turn = THREE.MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, Math.PI * 2) - Math.PI;
    this.tween = { from, to, turn, t0: performance.now(), duration: calm() ? 1 : duration };
  }

  animate(now) {
    if (this.tween) {
      const { from, to, turn, t0, duration } = this.tween;
      const t = Math.min(1, Math.max(0, (now - t0) / duration));
      const k = ease(t);
      const lerp = THREE.MathUtils.lerp;
      this.camera.position
        .setFromSpherical(new THREE.Spherical(lerp(from.radius, to.radius, k), lerp(from.phi, to.phi, k), from.theta + turn * k))
        .add(this.controls.target.multiplyScalar(1 - k));
      if (t === 1) this.tween = null;
    }
    if (this.intro && this.model) {
      const t = Math.min(1, Math.max(0, (now - this.intro.t0) / 1100));
      this.model.position.y = this.intro.rest + this.intro.lift * (1 - ease(t));
      if (t === 1) this.intro = null;
    }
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

  handlePointerDown = (e) => {
    this.down = [e.clientX, e.clientY];
  };

  // In hotspot mode a single tap places a pin; a drag still rotates.
  handlePointerUp = (e) => {
    if (!this.pickMode || !this.down || e.button !== 0) return;
    if (Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) < 6) this.pick(e);
  };

  handleDoubleClick = (e) => {
    if (!this.pickMode) this.pick(e);
  };

  pick(e) {
    if (!this.model || !this.onPick || this.intro) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.model, true)[0];
    if (hit) this.onPick(hit.point.toArray().map((n) => +n.toFixed(4)));
  }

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
