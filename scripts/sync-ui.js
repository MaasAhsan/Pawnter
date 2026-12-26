// Copies the shared cursor page into the app and swaps web fonts for bundled ones, so it works offline.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), ui = path.join(root, 'ui');
const src = process.argv[2] || path.join(root, 'web', 'index.html');
fs.mkdirSync(ui, { recursive: true });
const fonts = [['Figtree', '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2', '300 900'], ['Caveat Brush', '@fontsource/caveat-brush/files/caveat-brush-latin-400-normal.woff2', '400']];
const css = fonts.map(([n, f, w]) => { const b = path.basename(f); fs.copyFileSync(path.join(root, 'node_modules', f), path.join(ui, b)); return `@font-face{font-family:"${n}";src:url(${b}) format("woff2");font-weight:${w}}`; }).join('\n');
let html = fs.readFileSync(src, 'utf8');
const link = /<link href="https:\/\/fonts\.googleapis\.com[^>]*>/;
if (!link.test(html)) throw new Error('Font link not found in ' + src);
html = html.replace(link, `<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';font-src 'self';img-src 'self' data:">\n<style>${css}</style>`);
fs.writeFileSync(path.join(ui, 'index.html'), html);
console.log('ui synced');
