// Pomiar wczytywania i obrotów: czas do menu i do gry (zimna pamięć podręczna, łącze jak w domu), liczba żądań i MB,
// a potem 4 obroty widoku w mieście: czas do pokazania nowego widoku, najdłuższa klatka, czas do powrotu wszystkich sąsiadów.
// Użycie: npm run build; npx vite preview --port 4175; node tools/perf/load.cjs [--mbit 50] [--rtt 30] [--menu 5 (s w menu)] [--files]
const { chromium } = require('playwright');
const A = process.argv, opt = (k, d) => (A.includes(k) ? Number(A[A.indexOf(k) + 1]) : d);
const BASE = process.env.PERF_URL || 'http://localhost:4175/', mbit = opt('--mbit', 50), rtt = opt('--rtt', 30);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), c = await p.context().newCDPSession(p);
  await c.send('Network.enable');
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: rtt, downloadThroughput: mbit * 125000, uploadThroughput: 1e7 });
  let n = 0, bytes = 0; const big = new Map(), url = new Map(), dirs = {};
  c.on('Network.requestWillBeSent', (e) => { n++; url.set(e.requestId, e.request.url); });
  c.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; const u = (url.get(e.requestId) || '').replace(BASE, ''); big.set(u, e.encodedDataLength); const d = u.split('/').slice(0, 3).join('/'); (dirs[d] ??= [0, 0])[0]++; dirs[d][1] += e.encodedDataLength; });
  const snap = (what, t0) => console.log(`${what}: ${Date.now() - t0} ms, żądań ${n}, ${(bytes / 1e6).toFixed(1)} MB`);
  p.on('pageerror', (e) => console.log('BŁĄD', String(e).slice(0, 200)));
  let t = Date.now();
  await p.goto(BASE); await p.waitForFunction(() => !!window.__menu); snap('menu', t);
  await p.waitForTimeout(opt('--menu', 5) * 1000);                // gracz wybiera postać
  t = Date.now();
  await p.evaluate(() => window.__menu.quickPlay('Perf', 'human', 'warrior'));
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 120000 }); snap('gra', t);
  if (A.includes('--files')) console.log(Object.entries(dirs).sort((x, y) => y[1][1] - x[1][1]).slice(0, 14).map(([k, v]) => `  ${k}: ${v[0]} szt., ${(v[1] / 1e6).toFixed(2)} MB`).join('\n'), '\n', [...big].sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${(v / 1e6).toFixed(2)} ${k}`).join('\n '));
  await p.evaluate(() => window.__game.peace(true)); await p.waitForTimeout(9000);
  for (let i = 0; i < 4; i++) {
    const r = await p.evaluate(async () => {
      const g = window.__game, t0 = performance.now(); let last = t0, max = 0, stop = false;
      const tick = (t) => { max = Math.max(max, t - last); last = t; if (!stop) requestAnimationFrame(tick); }; requestAnimationFrame((t) => { last = t; requestAnimationFrame(tick); });
      await g.rotate(1); const shown = performance.now() - t0;
      await new Promise((r) => setTimeout(r, 2500)); stop = true;
      return { shown: Math.round(shown), max: Math.round(max) };
    });
    console.log('obrót', i + 1, JSON.stringify(r)); await p.waitForTimeout(3000);
  }
  // nieruchomo w mieście: klatki
  const f = await p.evaluate(() => new Promise((res) => { const d = []; let l = performance.now(); const k = (t) => { d.push(t - l); l = t; if (d.length < 300) requestAnimationFrame(k); else { d.sort((a, b) => a - b); res({ mediana: +d[150].toFixed(1), p95: +d[285].toFixed(1), max: +d[299].toFixed(1) }); } }; requestAnimationFrame(k); }));
  console.log('klatki w mieście', JSON.stringify(f));
  await b.close();
})();
