// Profil CPU wejścia do gry i jednego obrotu: funkcje z największym czasem łącznym i własnym (build bez minifikacji).
// Użycie: npx vite build --minify false; npx vite preview --port 4175; node tools/perf/prof.cjs
const { chromium } = require('playwright');
const BASE = process.env.PERF_URL || 'http://localhost:4175/';
const report = (what, p) => {
  const by = new Map(p.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of p.nodes) for (const c of n.children || []) par.set(c, n.id);
  const nm = (n) => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`, self = new Map(), tot = new Map();
  p.samples.forEach((id, i) => { const d = (p.timeDeltas[i + 1] || 0) / 1000; const n = by.get(id); self.set(nm(n), (self.get(nm(n)) || 0) + d); const seen = new Set(); for (let k = id; k !== undefined; k = par.get(k)) { const q = nm(by.get(k)); if (!seen.has(q)) { seen.add(q); tot.set(q, (tot.get(q) || 0) + d); } } });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, v]) => `${Math.round(v)} ${n}`).join('\n  ');
  console.log(`== ${what}: ${Math.round((p.endTime - p.startTime) / 1000)} ms\n własny:\n  ${top(self, 16)}\n łączny:\n  ${top(tot, 45)}`);
};
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), c = await p.context().newCDPSession(p);
  await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 });
  await p.goto(BASE); await p.waitForFunction(() => !!window.__menu); await p.waitForTimeout(6000);
  await c.send('Profiler.start');
  await p.evaluate(() => window.__menu.quickPlay('Perf', 'human', 'warrior')); await p.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
  report('wejście do gry', (await c.send('Profiler.stop')).profile);
  await p.evaluate(() => window.__game.peace(true)); await p.waitForTimeout(9000);
  await c.send('Profiler.start'); await p.evaluate(() => window.__game.rotate(1)); await p.waitForTimeout(400);
  report('obrót', (await c.send('Profiler.stop')).profile);
  await p.waitForTimeout(5000); await c.send('Profiler.start'); await p.waitForTimeout(3000); report('spokój w mieście 3 s', (await c.send('Profiler.stop')).profile);
  await b.close();
})();
