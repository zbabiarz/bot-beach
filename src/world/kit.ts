// Small toy-building helpers: paint simple shapes, then join them so each toy is one quick draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const toy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
export const leafy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
type V3 = [number, number, number];

export function part(g: THREE.BufferGeometry, color: string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]) {
  const o = g.index ? g.toNonIndexed() : g;
  o.deleteAttribute('uv');
  o.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const c = new THREE.Color(color), n = o.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  o.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return o;
}
export const join = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;
export function mesh(parts: THREE.BufferGeometry[], m: THREE.Material = toy) {
  const o = new THREE.Mesh(join(parts), m);
  o.castShadow = o.receiveShadow = true;
  return o;
}
export const ball = (r: number, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
export const rod = (r: number, h: number, r2 = r, n = 14) => new THREE.CylinderGeometry(r, r2, h, n);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Small seeded random, so the beach looks the same every visit. */
export function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
