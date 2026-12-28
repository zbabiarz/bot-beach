// The owner's North Star, shining over the beach once they have one.
import * as THREE from 'three';

function glow() {
  const c = document.createElement('canvas'), S = 256, m = S / 2;
  c.width = c.height = S;
  const g = c.getContext('2d')!, halo = g.createRadialGradient(m, m, 0, m, m, m);
  halo.addColorStop(0, 'rgba(255,244,205,.85)');
  halo.addColorStop(0.18, 'rgba(255,226,150,.34)');
  halo.addColorStop(1, 'rgba(255,210,130,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, S, S);
  // Four long points and four short ones.
  g.fillStyle = '#fffdf2';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2, r = i % 4 === 0 ? 96 : i % 4 === 2 ? 40 : 15;
    g.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
  }
  g.fill();
  return new THREE.CanvasTexture(c);
}

export function makeNorthStar() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  s.position.set(32, 28, -150);
  s.visible = false;
  s.userData.twinkle = (t: number) => { s.scale.setScalar(17 * (1 + 0.07 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 4.3))); };
  s.userData.twinkle(0);
  return s;
}
