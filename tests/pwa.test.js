const fs=require('fs'),assert=require('assert');
const m=JSON.parse(fs.readFileSync('manifest.json'));
assert.equal(m.display,'standalone');assert(m.start_url&&m.scope&&m.name&&m.short_name);
for(const i of m.icons){assert(fs.existsSync(i.src),'falta '+i.src)}
assert(m.icons.some(i=>i.sizes==='192x192')&&m.icons.some(i=>i.sizes==='512x512')&&m.icons.some(i=>i.purpose==='maskable'));
const sw=fs.readFileSync('sw.js','utf8'),html=fs.readFileSync('index.html','utf8');
for(const i of m.icons)assert(sw.includes(i.src)&&html.includes(i.src)||sw.includes(i.src));
assert(html.includes('apple-touch-icon')&&html.includes('apple-mobile-web-app-capable'));
console.log('PWA OK: manifest, iconos existentes, maskable, SW, Safari meta');
