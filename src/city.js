import * as THREE from 'three';

const CITY = {
  blocksX: 7,
  blocksZ: 12,
  blockSize: 28,
  streetWidth: 14,
  alleyWidth: 6,
};

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createWindowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1a1e24';
  ctx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 12;
  const padX = 8;
  const padY = 6;
  const cellW = (size - padX * 2) / cols;
  const cellH = (size - padY * 2) / rows;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = Math.random() > 0.42;
      const r = lit ? 40 + Math.random() * 50 : 8 + Math.random() * 8;
      const g = lit ? 45 + Math.random() * 40 : 10 + Math.random() * 8;
      const b = lit ? 35 + Math.random() * 25 : 12 + Math.random() * 10;
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      const wx = padX + x * cellW + 2;
      const wy = padY + y * cellH + 2;
      ctx.fillRect(wx, wy, cellW - 4, cellH - 4);
      if (lit && Math.random() > 0.7) {
        ctx.fillStyle = `rgba(255, 220, 160, ${0.15 + Math.random() * 0.25})`;
        ctx.fillRect(wx, wy, cellW - 4, cellH - 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createAsphaltTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1c1f24';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4000; i++) {
    const v = 20 + Math.random() * 30;
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},${0.08 + Math.random() * 0.15})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1);
  }

  // lane marks
  ctx.strokeStyle = 'rgba(180, 170, 120, 0.35)';
  ctx.setLineDash([18, 14]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(8, 20);
  return tex;
}

function createConcreteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2a2e34';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 800; i++) {
    const v = 30 + Math.random() * 40;
    ctx.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the city mesh + collision boxes + cover volumes.
 * Flood pushes along -Z (toward lower Z / start of map).
 */
export function buildCity(scene) {
  const rand = mulberry32(90210);
  const group = new THREE.Group();
  group.name = 'city';

  const collisions = [];
  const covers = [];
  const neonLights = [];

  const windowTex = createWindowTexture();
  const asphaltTex = createAsphaltTexture();
  const concreteTex = createConcreteTexture();

  const worldW =
    CITY.blocksX * CITY.blockSize + (CITY.blocksX + 1) * CITY.streetWidth;
  const worldD =
    CITY.blocksZ * CITY.blockSize + (CITY.blocksZ + 1) * CITY.streetWidth;

  // Ground
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.55,
    metalness: 0.15,
    color: 0x3a4048,
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(worldW + 80, worldD + 80),
    groundMat
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(worldW / 2, 0, worldD / 2);
  ground.receiveShadow = true;
  group.add(ground);

  // Sidewalk material
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.85,
    metalness: 0.05,
    color: 0x4a5058,
  });

  const facadeMats = [
    new THREE.MeshStandardMaterial({
      map: windowTex,
      roughness: 0.7,
      metalness: 0.25,
      color: 0x6a7078,
      emissive: 0x1a1408,
      emissiveMap: windowTex,
      emissiveIntensity: 0.55,
    }),
    new THREE.MeshStandardMaterial({
      map: windowTex,
      roughness: 0.65,
      metalness: 0.35,
      color: 0x4a5560,
      emissive: 0x081018,
      emissiveMap: windowTex,
      emissiveIntensity: 0.7,
    }),
    new THREE.MeshStandardMaterial({
      map: windowTex,
      roughness: 0.8,
      metalness: 0.15,
      color: 0x5a4840,
      emissive: 0x180c04,
      emissiveMap: windowTex,
      emissiveIntensity: 0.45,
    }),
  ];

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    roughness: 0.9,
    metalness: 0.2,
  });

  function addBox(mesh, solid = true) {
    group.add(mesh);
    if (solid) {
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      collisions.push(box);
    }
  }

  function addCover(mesh, strength = 1) {
    addBox(mesh, true);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    covers.push({
      box,
      center: box.getCenter(new THREE.Vector3()),
      strength,
      // Shelter is on the -Z (downstream / leeward) side of the object
      leeward: true,
    });
  }

  // Buildings on a grid
  for (let bz = 0; bz < CITY.blocksZ; bz++) {
    for (let bx = 0; bx < CITY.blocksX; bx++) {
      const x0 = CITY.streetWidth + bx * (CITY.blockSize + CITY.streetWidth);
      const z0 = CITY.streetWidth + bz * (CITY.blockSize + CITY.streetWidth);

      const towers = 1 + Math.floor(rand() * 3);
      for (let t = 0; t < towers; t++) {
        const tw = 6 + rand() * (CITY.blockSize / towers - 2);
        const td = 6 + rand() * (CITY.blockSize * 0.45);
        const th = 18 + rand() * 55 + (bz > 4 ? rand() * 40 : 0);
        const ox = (rand() * 0.4 + 0.1) * (CITY.blockSize - tw);
        const oz = (rand() * 0.35 + 0.1) * (CITY.blockSize - td);

        const mat = facadeMats[Math.floor(rand() * facadeMats.length)].clone();
        mat.map = windowTex.clone();
        mat.map.repeat.set(Math.max(2, tw / 4), Math.max(3, th / 5));
        mat.map.needsUpdate = true;
        if (mat.emissiveMap) {
          mat.emissiveMap = mat.map;
        }

        const building = new THREE.Mesh(
          new THREE.BoxGeometry(tw, th, td),
          [mat, mat, roofMat, sidewalkMat, mat, mat]
        );
        building.position.set(x0 + ox + tw / 2, th / 2, z0 + oz + td / 2);
        building.castShadow = true;
        building.receiveShadow = true;
        addBox(building);

        // rooftop AC / water tanks for silhouette
        if (rand() > 0.4) {
          const ac = new THREE.Mesh(
            new THREE.BoxGeometry(1.5 + rand(), 1.2, 1.5 + rand()),
            roofMat
          );
          ac.position.set(
            building.position.x + (rand() - 0.5) * tw * 0.4,
            th + 0.6,
            building.position.z + (rand() - 0.5) * td * 0.4
          );
          addBox(ac, false);
        }
      }

      // Alleys between towers — dumpsters & crates
      if (rand() > 0.25) {
        spawnAlleyProps(x0, z0, rand, addCover, neonLights, group);
      }
    }
  }

  // Street props along main corridors
  for (let bz = 0; bz < CITY.blocksZ + 1; bz++) {
    const z = bz * (CITY.blockSize + CITY.streetWidth) + CITY.streetWidth * 0.5;
    for (let bx = 0; bx < CITY.blocksX; bx++) {
      const x =
        CITY.streetWidth +
        bx * (CITY.blockSize + CITY.streetWidth) +
        CITY.blockSize * 0.5;

      if (rand() > 0.35) spawnParkedCar(x + (rand() - 0.5) * 8, z + (rand() - 0.5) * 3, rand, addCover);
      if (rand() > 0.5) spawnBarrier(x + (rand() - 0.5) * 10, z + 3, addCover);
      if (rand() > 0.6) spawnStreetLamp(x - CITY.blockSize * 0.4, z, neonLights, group);
    }
  }

  // Vertical alleys (narrow Z corridors between blocks) — extra cover
  for (let bz = 0; bz < CITY.blocksZ; bz++) {
    for (let bx = 0; bx < CITY.blocksX - 1; bx++) {
      const x =
        CITY.streetWidth +
        (bx + 1) * (CITY.blockSize + CITY.streetWidth) -
        CITY.streetWidth * 0.5;
      const z =
        CITY.streetWidth +
        bz * (CITY.blockSize + CITY.streetWidth) +
        CITY.blockSize * 0.5;

      spawnDumpster(x + (rand() - 0.5) * 2, z + (rand() - 0.5) * 8, addCover);
      if (rand() > 0.4) spawnCrateStack(x, z + 4, rand, addCover);
      if (rand() > 0.55) spawnDumpster(x, z - 5, addCover);
    }
  }

  // Boundary walls so you don't fall off
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.95,
  });
  const wallH = 12;
  const walls = [
    { w: worldW + 40, d: 4, x: worldW / 2, z: -2 },
    { w: worldW + 40, d: 4, x: worldW / 2, z: worldD + 2 },
    { w: 4, d: worldD + 40, x: -2, z: worldD / 2 },
    { w: 4, d: worldD + 40, x: worldW + 2, z: worldD / 2 },
  ];
  for (const w of walls) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.w, wallH, w.d), wallMat);
    mesh.position.set(w.x, wallH / 2, w.z);
    addBox(mesh);
  }

  // Goal marker far end
  const goalZ = worldD - CITY.streetWidth * 0.8;
  const goalLight = new THREE.PointLight(0x66aadd, 4, 40);
  goalLight.position.set(worldW / 2, 8, goalZ);
  group.add(goalLight);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0x88ccee,
      emissive: 0x4488aa,
      emissiveIntensity: 1.2,
      roughness: 0.4,
    })
  );
  beacon.position.set(worldW / 2, 5, goalZ);
  group.add(beacon);

  scene.add(group);

  const startPos = new THREE.Vector3(
    worldW / 2,
    1.7,
    CITY.streetWidth * 0.6
  );

  return {
    group,
    collisions,
    covers,
    neonLights,
    worldW,
    worldD,
    startPos,
    goalZ,
    floodOriginZ: worldD + 20,
    floodDir: new THREE.Vector3(0, 0, -1),
  };
}

function spawnAlleyProps(x0, z0, rand, addCover, neonLights, group) {
  const ax = x0 + 2 + rand() * 8;
  const az = z0 + 2 + rand() * 8;
  spawnDumpster(ax, az, addCover);
  if (rand() > 0.5) spawnCrateStack(ax + 3, az + 1, rand, addCover);

  if (rand() > 0.55) {
    const colors = [0xff6644, 0x44aaff, 0xff44aa, 0xaaff44];
    const col = colors[Math.floor(rand() * colors.length)];
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3 + rand() * 2, 0.8, 0.15),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.4,
        roughness: 0.4,
      })
    );
    sign.position.set(ax, 3.5 + rand() * 2, az - 2);
    group.add(sign);
    const light = new THREE.PointLight(col, 1.8, 14);
    light.position.copy(sign.position);
    neonLights.push(light);
    group.add(light);
  }
}

function spawnDumpster(x, z, addCover) {
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.55, 1.3),
    new THREE.MeshStandardMaterial({
      color: 0x2a5a3a,
      roughness: 0.65,
      metalness: 0.55,
    })
  );
  body.position.set(x, 0.78, z);
  body.castShadow = true;
  body.receiveShadow = true;
  addCover(body, 1.2);
}

function spawnCrateStack(x, z, rand, addCover) {
  const n = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const s = 0.7 + rand() * 0.4;
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(s, s, s),
      new THREE.MeshStandardMaterial({
        color: 0x6a4a2a,
        roughness: 0.9,
        metalness: 0.05,
      })
    );
    crate.position.set(x + (rand() - 0.5) * 0.3, s / 2 + i * s * 0.95, z + (rand() - 0.5) * 0.3);
    crate.rotation.y = rand() * 0.4;
    crate.castShadow = true;
    addCover(crate, 0.7);
  }
}

function spawnParkedCar(x, z, rand, addCover) {
  const colors = [0x1a1a1e, 0x3a2020, 0x202830, 0x2a2a20];
  const col = colors[Math.floor(rand() * colors.length)];
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.7, 4.5),
    new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.35,
      metalness: 0.7,
    })
  );
  body.position.set(x, 0.55, z);
  body.castShadow = true;
  addCover(body, 1.4);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.65, 2.2),
    new THREE.MeshStandardMaterial({
      color: 0x111418,
      roughness: 0.2,
      metalness: 0.8,
      transparent: true,
      opacity: 0.85,
    })
  );
  cabin.position.set(x, 1.15, z - 0.2);
  cabin.castShadow = true;
  addCover(cabin, 0.5);
}

function spawnBarrier(x, z, addCover) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xc45a20,
    roughness: 0.7,
    metalness: 0.2,
  });
  const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 0.45), mat);
  barrier.position.set(x, 0.5, z);
  barrier.castShadow = true;
  addCover(barrier, 1.0);
}

function spawnStreetLamp(x, z, neonLights, group) {
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x22262c,
    metalness: 0.8,
    roughness: 0.4,
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.5, 8), poleMat);
  pole.position.set(x, 2.75, z);
  group.add(pole);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.15, 0.35),
    new THREE.MeshStandardMaterial({
      color: 0xffe0a0,
      emissive: 0xffc060,
      emissiveIntensity: 1.5,
    })
  );
  head.position.set(x, 5.5, z);
  group.add(head);

  const light = new THREE.PointLight(0xffd0a0, 1.2, 18);
  light.position.set(x, 5.3, z);
  neonLights.push(light);
  group.add(light);
}

export { CITY };
