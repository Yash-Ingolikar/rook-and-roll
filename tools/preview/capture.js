const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/tmp/sample';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); 
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }).listen(8765);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('console', m => console.log('console', m.text())); pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.READY, null, { timeout: 120000 });
  if (process.env.WIDE) await pg.evaluate(() => { window.WIDE = true; });
  const fps = +(process.argv[2] || 30), only = process.argv[3];
  const dur = await pg.evaluate(() => window.DURATION);
  fs.mkdirSync('/tmp/frames', { recursive: true });
  const n = Math.ceil(dur * fps); const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const data = await pg.evaluate((dt) => { window.step(dt); return window.frame(); }, 1 / fps);
    if (!only || only.split(',').includes(String(i)))
      fs.writeFileSync(`/tmp/frames/f${String(i).padStart(4, '0')}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
  }
  console.log('frames', n, 'secs', (Date.now() - t0) / 1000);
  await b.close(); srv.close();
})();
