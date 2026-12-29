import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type CamMode = 'beach' | 'follow' | 'cruise' | 'table' | 'bench';
const TABLE_FROM = new THREE.Vector3(4.6, 5.8, 13), TABLE_LOOK = new THREE.Vector3(9, 1.5, 2);
const BENCH_FROM = new THREE.Vector3(-8.2, 3.7, 11.6), BENCH_LOOK = new THREE.Vector3(-10.9, 1.15, 6.5);
const HOME = new THREE.Vector3(0, 6.9, 25.4), LOOK = new THREE.Vector3(0, 2.7, -1);

export class Cameras {
  mode: CamMode = 'beach';
  readonly controls: OrbitControls;
  private flying = false;
  private goal = new THREE.Vector3();
  private look = new THREE.Vector3();
  private t = 0;
  /** How far back to stand, so a big crew fits. */
  private back = 1;
  constructor(private cam: THREE.PerspectiveCamera, dom: HTMLElement) {
    const c = (this.controls = new OrbitControls(cam, dom));
    c.enableDamping = true;
    c.enablePan = false;
    c.minDistance = 4;
    c.maxDistance = 72;
    c.minPolarAngle = 0.7;
    c.maxPolarAngle = 1.5;
    c.addEventListener('start', () => { this.flying = false; });
    cam.position.copy(this.home());
    c.target.copy(LOOK);
    this.limits();
  }
  /** Tall phone screens step back so more of the beach fits. */
  private home() { return HOME.clone().sub(LOOK).multiplyScalar((this.cam.aspect < 1 ? 1.6 : 1) * this.back).add(LOOK).setY(HOME.y + (this.cam.aspect < 1 ? 2.52 : 0) + (this.back - 1) * 10); }
  /** Steps back or closer when the crew grows or shrinks. `now` skips the flight. */
  fit(back: number, now: boolean) {
    if (back === this.back) return;
    this.back = back;
    if (this.mode !== 'beach') return;
    if (now) { this.cam.position.copy(this.home()); this.controls.target.copy(LOOK); } else this.flying = true;
  }
  private limits() {
    // From the whole-beach view, stay on the sand side looking out to sea.
    const free = this.mode === 'follow';
    this.controls.minAzimuthAngle = free ? -Infinity : -1.15;
    this.controls.maxAzimuthAngle = free ? Infinity : 1.15;
    this.controls.enabled = this.mode !== 'cruise';
  }
  set(mode: CamMode) {
    this.mode = mode;
    this.flying = true;
    this.t = 0;
    this.limits();
  }
  update(dt: number, who: THREE.Vector3 | null) {
    const k = 1 - Math.exp(-dt * 2.6), c = this.controls;
    if (this.mode === 'cruise') {
      this.t += dt;
      const a = Math.sin(this.t * 0.11) * 0.85, r = (17 + Math.sin(this.t * 0.17 + 1) * 4) * this.back;
      this.goal.set(Math.sin(a) * r, 3.6 + Math.sin(this.t * 0.13) * 1.5, Math.cos(a) * r);
      this.look.set(Math.sin(a) * 2.5, 1.7, -2);
      const s = 1 - Math.exp(-dt * 1.2);
      this.cam.position.lerp(this.goal, s);
      c.target.lerp(this.look, s);
      this.cam.lookAt(c.target);
      return;
    }
    if (this.mode === 'follow' && who) {
      this.look.set(who.x, who.y + 1.3, who.z);
      const step = this.look.clone().sub(c.target).multiplyScalar(1 - Math.exp(-dt * 5));
      c.target.add(step);
      this.cam.position.add(step);
      if (this.flying) {
        this.goal.copy(this.look).add(new THREE.Vector3(1.8, 1.7, 6.6));
        this.cam.position.lerp(this.goal, k);
        if (this.cam.position.distanceTo(this.goal) < 0.1) this.flying = false;
      }
    } else if (this.flying) {
      const [from, look] = this.mode === 'table' ? [TABLE_FROM, TABLE_LOOK] : this.mode === 'bench' ? [BENCH_FROM, BENCH_LOOK] : [null, LOOK];
      const home = from ? from.clone().sub(look).multiplyScalar(this.cam.aspect < 1 ? 1.35 : 1).add(look) : this.home();
      this.cam.position.lerp(home, k);
      c.target.lerp(look, k);
      if (this.cam.position.distanceTo(home) < 0.05) this.flying = false;
    }
    c.update();
  }
}
