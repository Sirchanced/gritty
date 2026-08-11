import * as THREE from 'three';

export function createRain(scene, city) {
  const count = 12000;
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = Math.random() * (city.worldW + 40) - 20;
    positions[i * 3 + 1] = Math.random() * 60;
    positions[i * 3 + 2] = Math.random() * (city.worldD + 40) - 20;
    velocities[i] = 18 + Math.random() * 22;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0x8aa8bc,
    size: 0.08,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);

  return {
    update(dt, camera) {
      const pos = geo.attributes.position.array;
      const cx = camera.position.x;
      const cz = camera.position.z;
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] -= velocities[i] * dt;
        pos[i * 3] -= 2.5 * dt; // wind
        if (pos[i * 3 + 1] < 0) {
          pos[i * 3] = cx + (Math.random() - 0.5) * 50;
          pos[i * 3 + 1] = 25 + Math.random() * 35;
          pos[i * 3 + 2] = cz + (Math.random() - 0.5) * 50;
        }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function createPuddleDecals(scene, city, rand = Math.random) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1a3040,
    metalness: 0.85,
    roughness: 0.15,
    transparent: true,
    opacity: 0.55,
  });

  for (let i = 0; i < 40; i++) {
    const w = 2 + rand() * 5;
    const d = 1.5 + rand() * 4;
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(Math.max(w, d) * 0.5, 16), mat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(
      rand() * city.worldW,
      0.02,
      rand() * city.worldD
    );
    puddle.scale.set(w / Math.max(w, d), d / Math.max(w, d), 1);
    scene.add(puddle);
  }
}
