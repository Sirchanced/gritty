import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';

const PLAYER_HEIGHT = 1.7;
const RADIUS = 0.35;
const WALK = 7.5;
const SPRINT = 12.5;
const JUMP = 8.5;
const GRAVITY = 22;

export class Player {
  constructor(camera, domElement, city) {
    this.camera = camera;
    this.city = city;
    this.controls = new PointerLockControls(camera, domElement);

    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.onGround = true;
    this.keys = {
      forward: false,
      back: false,
      left: false,
      right: false,
      sprint: false,
      jump: false,
    };

    this.position = city.startPos.clone();
    this.camera.position.copy(this.position);
    this.maxZ = this.position.z;
    this.pushedFlash = 0;

    this._bindInput();
  }

  _bindInput() {
    const onKey = (e, down) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.forward = down;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.back = down;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = down;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = down;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.sprint = down;
          break;
        case 'Space':
          this.keys.jump = down;
          if (down) e.preventDefault();
          break;
        default:
          break;
      }
    };

    document.addEventListener('keydown', (e) => onKey(e, true));
    document.addEventListener('keyup', (e) => onKey(e, false));
  }

  lock() {
    this.controls.lock();
  }

  get isLocked() {
    return this.controls.isLocked;
  }

  /**
   * Is the player sheltered behind cover from a flood coming from +Z (pushing -Z)?
   */
  isInCover(covers, floodActive) {
    if (!floodActive) {
      // Still show cover status for upcoming flood
    }
    const pos = this.position;
    for (const cover of covers) {
      const c = cover.center;
      const box = cover.box;
      // Cover must be upstream (higher Z than player) and nearby in X
      if (c.z < pos.z - 0.2) continue;
      if (c.z - pos.z > 4.5 * cover.strength) continue;
      const dx = Math.abs(c.x - pos.x);
      const halfW = (box.max.x - box.min.x) * 0.5 + 1.1 * cover.strength;
      if (dx > halfW) continue;
      // Player should be roughly on the leeward (-Z) face
      if (pos.z > box.min.z + 0.15) continue;
      // Close enough behind it
      if (box.min.z - pos.z > 2.8) continue;
      return true;
    }
    return false;
  }

  applyFloodPush(amount) {
    this.velocity.z -= amount;
    this.pushedFlash = 0.8;
  }

  update(dt, collisions) {
    if (!this.controls.isLocked) return;

    const speed = this.keys.sprint ? SPRINT : WALK;

    this.direction.set(0, 0, 0);
    if (this.keys.forward) this.direction.z -= 1;
    if (this.keys.back) this.direction.z += 1;
    if (this.keys.left) this.direction.x -= 1;
    if (this.keys.right) this.direction.x += 1;
    if (this.direction.lengthSq() > 0) this.direction.normalize();

    // Camera-relative move
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    const wish = new THREE.Vector3();
    wish.addScaledVector(forward, -this.direction.z);
    wish.addScaledVector(right, this.direction.x);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    // Horizontal accel / friction
    const accel = 40;
    const friction = this.onGround ? 18 : 4;
    this.velocity.x += (wish.x - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (wish.z - this.velocity.z) * Math.min(1, accel * dt);
    if (wish.lengthSq() === 0) {
      this.velocity.x -= this.velocity.x * Math.min(1, friction * dt);
      this.velocity.z -= this.velocity.z * Math.min(1, friction * dt);
    }

    // Jump / gravity
    if (this.onGround && this.keys.jump) {
      this.velocity.y = JUMP;
      this.onGround = false;
    }
    this.velocity.y -= GRAVITY * dt;

    // Integrate with collision
    const next = this.position.clone();
    next.x += this.velocity.x * dt;
    this._resolveAxis(next, collisions, 'x');
    next.z += this.velocity.z * dt;
    this._resolveAxis(next, collisions, 'z');
    next.y += this.velocity.y * dt;

    if (next.y <= PLAYER_HEIGHT) {
      next.y = PLAYER_HEIGHT;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // World bounds
    next.x = THREE.MathUtils.clamp(next.x, 1.5, this.city.worldW - 1.5);
    next.z = THREE.MathUtils.clamp(next.z, 1.5, this.city.worldD - 1.5);

    this.position.copy(next);
    this.camera.position.copy(this.position);

    if (this.position.z > this.maxZ) this.maxZ = this.position.z;
    if (this.pushedFlash > 0) this.pushedFlash -= dt;
  }

  _resolveAxis(pos, collisions, axis) {
    const minY = pos.y - PLAYER_HEIGHT + 0.2;
    const maxY = pos.y + 0.2;
    for (const box of collisions) {
      if (box.max.y < minY || box.min.y > maxY) continue;

      const px = pos.x;
      const pz = pos.z;
      const closestX = THREE.MathUtils.clamp(px, box.min.x, box.max.x);
      const closestZ = THREE.MathUtils.clamp(pz, box.min.z, box.max.z);
      const dx = px - closestX;
      const dz = pz - closestZ;

      if (axis === 'x') {
        if (Math.abs(dz) < RADIUS && Math.abs(dx) < RADIUS) {
          const sign = dx === 0 ? (this.velocity.x > 0 ? -1 : 1) : Math.sign(dx);
          pos.x = closestX + sign * RADIUS;
          this.velocity.x = 0;
        }
      } else {
        if (Math.abs(dx) < RADIUS && Math.abs(dz) < RADIUS) {
          const sign = dz === 0 ? (this.velocity.z > 0 ? -1 : 1) : Math.sign(dz);
          pos.z = closestZ + sign * RADIUS;
          this.velocity.z = 0;
        }
      }
    }
  }

  distanceTowardGoal() {
    return Math.max(0, this.position.z - this.city.startPos.z);
  }

  reachedGoal() {
    return this.position.z >= this.city.goalZ - 4;
  }
}
