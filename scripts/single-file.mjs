// Packs the built page into one HTML file that opens with a double-click.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = 'dist/assets/', files = readdirSync(dir);
const read = (ext) => files.filter((f) => f.endsWith(ext)).map((f) => readFileSync(dir + f, 'utf8'));
const js = read('.js'), css = read('.css');
if (js.length !== 1 || css.length !== 1) throw new Error(`Expected one script and one style file, found ${js.length} and ${css.length}`);
const html = readFileSync('dist/index.html', 'utf8')
  .replace(/\s*<script type="module"[^>]*><\/script>/, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n<style>${css[0]}</style>`)
  .replace('</body>', () => `<script type="module">${js[0].replaceAll('</script', '<\\/script')}</script>\n</body>`);
if (/(src|href)="\/assets/.test(html)) throw new Error('Something still points at a separate file');
writeFileSync('Bot Beach demo.html', html);
console.log(`Bot Beach demo.html: ${(html.length / 1e6).toFixed(2)} MB`);
