import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { buildCity } from './city.js';
import { Player } from './player.js';
import { FloodSystem } from './flood.js';
import { createRain, createPuddleDecals } from './effects.js';

const canvas = document.getElementById('c');
const titleScreen = document.getElementById('title-screen');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const floodFill = document.getElementById('flood-fill');
const floodTimer = document.getElementById('flood-timer');
const floodMeter = document.getElementById('flood-meter');
const coverStatus = document.getElementById('cover-status');
const distanceEl = document.getElementById('distance');
const warningEl = document.getElementById('warning');
const pushFlash = document.getElementById('push-flash');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a0e);
scene.fog = new THREE.FogExp2(0x0a1018, 0.012);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  400
);

// Atmosphere
const hemi = new THREE.HemisphereLight(0x6a8aaa, 0x1a1510, 0.55);
scene.add(hemi);

const moon = new THREE.DirectionalLight(0xa8c4d8, 0.65);
moon.position.set(-40, 80, 20);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.near = 10;
moon.shadow.camera.far = 250;
moon.shadow.camera.left = -80;
moon.shadow.camera.right = 80;
moon.shadow.camera.top = 80;
moon.shadow.camera.bottom = -80;
moon.shadow.bias = -0.0002;
scene.add(moon);

const fill = new THREE.DirectionalLight(0x2a4050, 0.25);
fill.position.set(30, 20, -40);
scene.add(fill);

const city = buildCity(scene);
createPuddleDecals(scene, city);
const rain = createRain(scene, city);
const player = new Player(camera, document.body, city);
const flood = new FloodSystem(scene, city);

// Post-processing
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.45,
  0.6,
  0.85
);
composer.addPass(bloom);

const GrungeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 1.1 },
    uGrain: { value: 0.08 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float grain = hash(vUv * vec2(1024.0) + uTime) * 2.0 - 1.0;
      color.rgb += grain * uGrain;

      float d = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.85, 0.2, d * uVignette);
      color.rgb *= vig;

      // slight cold grade
      color.rgb = mix(color.rgb, color.rgb * vec3(0.92, 0.97, 1.05), 0.35);
      gl_FragColor = color;
    }
  `,
};

const grungePass = new ShaderPass(GrungeShader);
composer.addPass(grungePass);

let running = false;
let won = false;
let clock = new THREE.Clock();

startBtn.addEventListener('click', () => {
  titleScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  running = true;
  player.lock();
});

player.controls.addEventListener('unlock', () => {
  if (running && !won) {
    titleScreen.classList.remove('hidden');
    hud.classList.add('hidden');
    const tag = titleScreen.querySelector('.tagline');
    tag.innerHTML =
      'Paused. Click ENTER CITY to continue.<br />Hide behind dumpsters, cars, and barriers when the surge hits.';
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloom.setSize(window.innerWidth, window.innerHeight);
});

function showPushFlash() {
  pushFlash.classList.remove('hidden');
  pushFlash.style.animation = 'none';
  // retrigger
  void pushFlash.offsetWidth;
  pushFlash.style.animation = '';
  setTimeout(() => pushFlash.classList.add('hidden'), 800);
}

function updateHUD(inCover, pushed) {
  const left = flood.secondsLeft;
  floodTimer.textContent = `${left.toFixed(1)}s`;
  floodFill.style.width = `${flood.fillRatio * 100}%`;
  floodMeter.classList.toggle('danger', flood.isWarning || flood.isSurging);

  coverStatus.textContent = inCover ? 'IN COVER' : 'EXPOSED';
  coverStatus.classList.toggle('safe', inCover);
  coverStatus.classList.toggle('exposed', !inCover);

  const meters = Math.floor(player.distanceTowardGoal());
  distanceEl.textContent = `${meters}m into the district`;

  warningEl.classList.toggle(
    'hidden',
    !(flood.isWarning || flood.isSurging) || inCover
  );

  if (pushed) showPushFlash();
}

function win() {
  won = true;
  running = false;
  player.controls.unlock();
  hud.classList.add('hidden');
  titleScreen.classList.remove('hidden');
  titleScreen.querySelector('h1').textContent = 'CLEAR';
  titleScreen.querySelector('.tagline').innerHTML =
    `You reached the beacon after ${Math.floor(player.distanceTowardGoal())}m of flooded streets.<br />Reload to run Sector 9 again.`;
  startBtn.textContent = 'RELOAD';
  startBtn.onclick = () => location.reload();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  grungePass.uniforms.uTime.value += dt;

  // Flicker neon
  for (const light of city.neonLights) {
    if (Math.random() > 0.97) {
      light.intensity = 0.4 + Math.random() * 1.6;
    }
  }

  rain.update(dt, camera);

  if (running && !won) {
    player.update(dt, city.collisions);
    const inCover = player.isInCover(city.covers, flood.isSurging);
    const pushed = flood.update(dt, player, inCover);
    updateHUD(inCover, pushed);

    if (player.reachedGoal()) win();
  }

  composer.render();
}

animate();
