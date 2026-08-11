import * as THREE from 'three';

const INTERVAL = 30;
const SURGE_DURATION = 4.2;
const WARN_TIME = 5;

const waterVertex = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec3 p = position;
    float w1 = sin(p.x * 0.15 + uTime * 3.5) * 0.35;
    float w2 = sin(p.z * 0.22 + uTime * 2.8) * 0.45;
    float w3 = sin((p.x + p.z) * 0.08 + uTime * 4.0) * 0.25;
    vWave = (w1 + w2 + w3) * uIntensity;
    p.y += vWave;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const waterFragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    float foam = smoothstep(0.2, 0.7, vWave + 0.3);
    float pulse = 0.55 + 0.45 * sin(uTime * 6.0 + vUv.x * 20.0);
    vec3 col = mix(uDeep, uFoam, foam * 0.65 * uIntensity);
    col += vec3(0.1, 0.2, 0.25) * pulse * uIntensity * 0.3;
    float alpha = mix(0.55, 0.92, uIntensity) * (0.75 + foam * 0.25);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class FloodSystem {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.timer = INTERVAL;
    this.phase = 'idle'; // idle | warning | surge
    this.surgeT = 0;
    this.frontZ = city.floodOriginZ;

    const geo = new THREE.PlaneGeometry(
      city.worldW + 60,
      90,
      64,
      32
    );
    this.uniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uDeep: { value: new THREE.Color(0x0a3048) },
      uFoam: { value: new THREE.Color(0x8ec8e8) },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(city.worldW / 2, 0.35, city.floodOriginZ);
    this.mesh.visible = false;
    scene.add(this.mesh);

    // Mist / spray wall at front
    this.spray = new THREE.Mesh(
      new THREE.PlaneGeometry(city.worldW + 40, 6),
      new THREE.MeshBasicMaterial({
        color: 0xa8d4ec,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.spray.position.set(city.worldW / 2, 2.5, city.floodOriginZ);
    scene.add(this.spray);

    this.ambientBoost = new THREE.DirectionalLight(0x4a90b8, 0);
    this.ambientBoost.position.set(0, 20, 40);
    scene.add(this.ambientBoost);
  }

  get interval() {
    return INTERVAL;
  }

  get secondsLeft() {
    if (this.phase === 'surge') return 0;
    return Math.max(0, this.timer);
  }

  get fillRatio() {
    if (this.phase === 'surge') return 1;
    return 1 - this.timer / INTERVAL;
  }

  get isWarning() {
    return this.phase === 'warning' || (this.phase === 'idle' && this.timer <= WARN_TIME);
  }

  get isSurging() {
    return this.phase === 'surge';
  }

  update(dt, player, inCover) {
    this.uniforms.uTime.value += dt;
    let pushed = false;

    if (this.phase === 'idle' || this.phase === 'warning') {
      this.timer -= dt;
      if (this.timer <= WARN_TIME) this.phase = 'warning';
      if (this.timer <= 0) {
        this.phase = 'surge';
        this.surgeT = 0;
        this.frontZ = this.city.floodOriginZ;
        this.mesh.visible = true;
        this.uniforms.uIntensity.value = 1;
      }
    } else if (this.phase === 'surge') {
      this.surgeT += dt;
      const t = this.surgeT / SURGE_DURATION;
      // Sweep from far +Z toward -Z across the map
      this.frontZ = THREE.MathUtils.lerp(
        this.city.floodOriginZ,
        -20,
        Math.min(1, t)
      );
      this.mesh.position.z = this.frontZ - 35;
      this.mesh.position.y = 0.2 + Math.sin(this.uniforms.uTime.value * 4) * 0.15;
      this.spray.position.z = this.frontZ;
      this.spray.material.opacity = 0.35 * (1 - t);
      this.ambientBoost.intensity = 1.8 * (1 - t);

      // Push if flood front is near player and not in cover
      const pz = player.position.z;
      const dist = Math.abs(this.frontZ - pz);
      if (dist < 18 && this.frontZ >= pz - 2) {
        if (!inCover) {
          const force = (1 - dist / 18) * 55 * dt;
          player.applyFloodPush(force);
          // Hard shove when wall hits
          if (dist < 6) {
            player.position.z -= 28 * dt;
            player.camera.position.z = player.position.z;
            pushed = true;
          }
        }
      }

      this.uniforms.uIntensity.value = Math.max(0, 1 - t);

      if (this.surgeT >= SURGE_DURATION) {
        this.phase = 'idle';
        this.timer = INTERVAL;
        this.mesh.visible = false;
        this.spray.material.opacity = 0;
        this.ambientBoost.intensity = 0;
        this.uniforms.uIntensity.value = 0;
      }
    }

    return pushed;
  }
}
