import * as THREE from 'three';

const m = (c) => new THREE.MeshLambertMaterial({ color: c });

// Karakter kartun sederhana. Menghadap +Z saat rotasi 0.
export function createPlayer() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = 0xffd9b8;
  const shirt = 0x1f2b3d;
  const pants = 0x2a2f3a;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 0.5), m(shirt));
  torso.position.y = 1.2;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 16), m(skin));
  head.position.y = 2.0;
  body.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.49, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m(0x3a2a22));
  hair.position.y = 2.04;
  hair.rotation.x = -0.15;
  body.add(hair);

  for (const x of [-0.17, 0.17]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), m(0x1f2a26));
    e.position.set(x, 2.02, 0.42);
    body.add(e);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), m(0xc0614f));
  mouth.position.set(0, 1.86, 0.45);
  body.add(mouth);

  // Tas punggung kecil
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.28), m(0x3fae9c));
  pack.position.set(0, 1.25, -0.38);
  body.add(pack);

  function limb(w, h, d, color, x, y) {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m(color));
    mesh.position.y = -h / 2;
    g.add(mesh);
    body.add(g);
    return g;
  }
  const armL = limb(0.24, 0.8, 0.26, skin, -0.58, 1.6);
  const armR = limb(0.24, 0.8, 0.26, skin, 0.58, 1.6);
  const legL = limb(0.3, 0.8, 0.32, pants, -0.22, 0.8);
  const legR = limb(0.3, 0.8, 0.32, pants, 0.22, 0.8);

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });

  // Bayangan lembut di tanah (cadangan saat bayangan dimatikan)
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.04;
  root.add(blob);

  let phase = 0;

  function animate(dt, speed, airborne, time) {
    const moving = speed > 0.2;
    if (moving && !airborne) phase += dt * (6 + speed * 0.9);
    const swing = moving ? Math.min(0.9, 0.35 + speed * 0.07) : 0;
    const k = Math.sin(phase);
    const damp = airborne ? 0.0 : 1;
    legL.rotation.x = k * swing * damp;
    legR.rotation.x = -k * swing * damp;
    armL.rotation.x = -k * swing * damp;
    armR.rotation.x = k * swing * damp;
    if (airborne) {
      armL.rotation.x = -2.4;
      armR.rotation.x = -2.4;
      legL.rotation.x = 0.4;
      legR.rotation.x = -0.3;
    }
    body.position.y = moving && !airborne ? Math.abs(Math.sin(phase)) * 0.07 : Math.sin(time * 2) * 0.012;
  }

  return { root, animate, blob };
}
