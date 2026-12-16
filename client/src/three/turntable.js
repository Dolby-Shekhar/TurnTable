import * as THREE from 'three';

/** A disc with degree ticks and a soft contact shadow, sized to the model. */
export function createTurntable(size, maxDim) {
  const r = Math.max(Math.hypot(size.x, size.z) / 2, maxDim * 0.35) * 1.3;
  const h = maxDim * 0.06;
  const stage = new THREE.Group();
  const flat = (opacity) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 96), flat(0.07));
  disc.position.y = -h / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, maxDim * 0.004, 8, 128), flat(0.55));
  rim.rotation.x = Math.PI / 2;

  const points = [];
  for (let deg = 0; deg < 360; deg += 5) {
    const a = THREE.MathUtils.degToRad(deg);
    const inner = r * (deg % 45 === 0 ? 0.86 : 0.94);
    points.push(new THREE.Vector3(Math.cos(a) * inner, 0.001 * maxDim, Math.sin(a) * inner));
    points.push(new THREE.Vector3(Math.cos(a) * r * 0.975, 0.001 * maxDim, Math.sin(a) * r * 0.975));
  }
  const ticks = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ transparent: true, opacity: 0.4 }),
  );

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,.6)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 1.6, r * 1.6),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002 * maxDim;

  stage.add(disc, rim, ticks, shadow);
  stage.position.y = -size.y / 2 - maxDim * 0.01;
  stage.userData.inked = [disc.material, rim.material, ticks.material];
  return stage;
}

/** Keep the turntable visible on light and dark backdrops alike. */
export function tintTurntable(stage, background) {
  const light = background.r * 0.2126 + background.g * 0.7152 + background.b * 0.0722 > 0.35;
  stage.userData.inked.forEach((m) => m.color.set(light ? '#1b2340' : '#cfe4ff'));
}
