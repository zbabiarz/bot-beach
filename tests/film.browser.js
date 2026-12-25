// Dev page only: draws a strip of close-up frames of one surfer. film({every, frames, stage, from}) then take a screenshot.
window.film = ({ who, every = 0.5, frames = 12, stage, from = [0, 2.2, 7.5], cols = 4 }) => {
  const { crew, camera, renderer, step, cams } = beachTest, s = crew.surfers.get(who);
  renderer.setAnimationLoop(null);
  let n = 0;
  while (stage && s.wave.k !== stage && n++ < 3000) step(1 / 30);
  let c = document.getElementById('film');
  if (!c) { c = document.createElement('canvas'); c.id = 'film'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99'; c.onclick = () => c.remove(); document.body.append(c); }
  c.width = innerWidth; c.height = innerHeight;
  const x = c.getContext('2d'), rows = Math.ceil(frames / cols), w = c.width / cols, h = c.height / rows, log = [];
  for (let i = 0; i < frames; i++) {
    cams.controls.enabled = false;
    const p = s.pos;
    camera.position.set(p.x + from[0], p.y + from[1], p.z + from[2]);
    camera.lookAt(p.x, p.y + 0.8, p.z);
    camera.updateMatrixWorld();
    renderer.render(beachTest.crew.group.parent, camera);
    const g = renderer.domElement, sw = Math.min(g.width, (g.height * w) / h) * 0.8, sh = (sw * h) / w;
    x.drawImage(g, (g.width - sw) / 2, (g.height - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w - 3, h - 3);
    log.push(`${s.phase}/${s.wave.k} ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`);
    for (let k = 0; k < every * 30; k++) step(1 / 30);
  }
  return log.join(' | ');
};
