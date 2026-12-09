// Pomiar przycięć w przeglądarce (Playwright + Chrome): przejście przez bramę miasta i spacer wzdłuż brzegu morza.
// Zapisuje czasy klatek (rAF), długie klatki (Long Animation Frames) z przypisaniem skryptów i profil CPU (CDP),
// a dla klatek > 40 ms – funkcje, które zajęły najwięcej czasu w tej klatce.
// Użycie: npm run build; npx vite preview --port 4175; node tools/perf/measure.cjs [gate|shore|all] [--headed] [--out plik.json]
const { chromium } = require('playwright');

const BASE = process.env.PERF_URL || 'http://localhost:4175/';
const args = process.argv.slice(2);
const which = args.find((a) => !a.startsWith('--')) || 'all';
const headed = args.includes('--headed');
const outIdx = args.indexOf('--out');
const out = outIdx >= 0 ? args[outIdx + 1] : null;

async function enter(page) {
  await page.goto(BASE);
  await page.waitForFunction(() => !!window.__menu);
  await page.evaluate(() => window.__menu.quickPlay('Perf', 'human', 'warrior'));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 90_000 });
  await page.evaluate(() => window.__game.peace(true));
}

/** nagrywanie klatek w stronie */
async function startRec(page) {
  await page.evaluate(() => {
    const r = (window.__perf = { frames: [], loaf: [], t0: performance.now() });
    let last = performance.now();
    const tick = (t) => { r.frames.push([last - r.t0, t - last]); last = t; if (!r.stop) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    try {
      const po = new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
          r.loaf.push({ start: e.startTime - r.t0, dur: e.duration, block: e.blockingDuration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
            scripts: (e.scripts || []).map((s) => ({ fn: s.sourceFunctionName, src: (s.sourceURL || '').split('/').pop(), dur: s.duration, inv: s.invoker })) });
        }
      });
      po.observe({ type: 'long-animation-frame', buffered: false });
      r.po = po;
    } catch { /* brak LoAF */ }
  });
}
async function stopRec(page) {
  return page.evaluate(() => { const r = window.__perf; r.stop = true; r.po?.disconnect(); return { frames: r.frames, loaf: r.loaf }; });
}

function stats(frames) {
  const d = frames.map((f) => f[1]).slice(2);
  const s = [...d].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: d.length, median: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), p99: +q(0.99).toFixed(1), max: +s[s.length - 1].toFixed(1),
    over33: d.filter((x) => x > 33.4).length, over50: d.filter((x) => x > 50).length, over100: d.filter((x) => x > 100).length };
}

/** najcięższe funkcje (self time) w oknach długich klatek – z profilu CPU */
function heavy(profile, windows, t0Prof) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
  const res = [];
  for (const w of windows) {
    const acc = new Map();
    let t = profile.startTime;
    for (let i = 0; i < profile.samples.length; i++) {
      t += profile.timeDeltas[i];
      const ms = (t - t0Prof) / 1000;
      if (ms < w.start || ms > w.end) continue;
      const n = byId.get(profile.samples[i]);
      const k = name(n);
      acc.set(k, (acc.get(k) || 0) + (profile.timeDeltas[i + 1] || 0) / 1000);
    }
    res.push({ at: +w.start.toFixed(0), dur: +(w.end - w.start).toFixed(1), top: [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${v.toFixed(1)}ms ${k}`) });
  }
  return res;
}

async function holdKeys(page, keys, ms) {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  for (const k of keys) await page.keyboard.up(k);
}

const SCEN = {
  /** spoza miasta (1,2) przez południową bramę na rynek (pierwsze wejście), z powrotem i znów do miasta */
  async gate(page) {
    await page.evaluate(() => { window.__game.warp(1, 2, 640, 160); });
    await page.waitForFunction(() => !window.__game.busy());
    await page.waitForTimeout(6000);                      // sąsiedzi wczytani, spokój
    await startRec(page);
    const cells = [];
    // W + D = w górę-prawo ekranu = −v (widok 0); S + A = +v
    for (const keys of [['w', 'd'], ['s', 'a'], ['w', 'd']]) {
      await holdKeys(page, keys, 9000);
      cells.push(await page.evaluate(() => ({ ...window.__game.cell(), ...window.__game.hero() })));
      await page.waitForTimeout(1500);
    }
    return { cells };
  },
  /** wzdłuż brzegu morza przez dolny rząd: 0,2 → 1,2 → 2,2 */
  async shore(page) {
    await page.evaluate(() => { window.__game.warp(1, 2, 820, 520); });
    await page.waitForFunction(() => !window.__game.busy());
    await page.waitForTimeout(6000);
    await startRec(page);
    const cells = [];
    // S + D = w dół-prawo ekranu = +u (widok 0); potem z powrotem W + A = −u
    for (let i = 0; i < 4; i++) { await holdKeys(page, ['s', 'd'], 6000); cells.push(await page.evaluate(() => ({ ...window.__game.cell(), ...window.__game.hero() }))); }
    for (let i = 0; i < 6; i++) { await holdKeys(page, ['w', 'a'], 6000); cells.push(await page.evaluate(() => ({ ...window.__game.cell(), ...window.__game.hero() }))); }
    return { cells };
  },
};

(async () => {
  const browser = await chromium.launch({ headless: !headed, args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await enter(page);
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl2');
    const d = c && c.getExtension('WEBGL_debug_renderer_info');
    return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  const result = { gl, scen: {} };
  for (const name of which === 'all' ? Object.keys(SCEN) : [which]) {
    await cdp.send('Profiler.start');
    const profStartPage = await page.evaluate(() => performance.now());
    // zegar profilera (µs, monotoniczny) ↔ performance.now strony: przesunięcie z pierwszej próbki
    const info = await SCEN[name](page);
    const { profile } = await cdp.send('Profiler.stop');
    const rec = await stopRec(page);
    const st = stats(rec.frames);
    // performance.now() i profiler korzystają z tego samego zegara monotonicznego, przesuniętego o timeOrigin
    const origin = await page.evaluate(() => performance.timeOrigin);
    const nowMono = await page.evaluate(() => performance.now());
    void origin; void nowMono;
    // okna długich klatek w czasie strony (ms od t0)
    const longs = rec.frames.filter((f) => f[1] > 40).map((f) => ({ start: f[0], end: f[0] + f[1] }));
    // dopasowanie zegarów: profil zaczyna się tuż po startRec – przyjmujemy start profilu ≈ t0 strony
    // początek nagrania (startRec) w zegarze profilu: performance.now() ≈ (czas profilu − timeOrigin), obie wartości monotoniczne
    const t0Page = await page.evaluate(() => window.__perf.t0);
    const prof = heavy(profile, longs.slice(0, 25), profile.startTime + (t0Page - profStartPage) * 1000);
    const loafTop = new Map();
    for (const l of rec.loaf) for (const s of l.scripts) { const k = `${s.fn || '?'} ${s.src} (${s.inv})`; loafTop.set(k, (loafTop.get(k) || 0) + s.dur); }
    result.scen[name] = { info, stats: st, longFrames: longs.length, worst: rec.frames.slice(2).sort((a, b) => b[1] - a[1]).slice(0, 12).map((f) => [+f[0].toFixed(0), +f[1].toFixed(1)]),
      loafCount: rec.loaf.length, loafScripts: [...loafTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${v.toFixed(0)}ms ${k}`),
      loafWorst: rec.loaf.sort((a, b) => b.dur - a.dur).slice(0, 6).map((l) => ({ at: +l.start.toFixed(0), dur: +l.dur.toFixed(0), render: +l.render.toFixed(0), scripts: l.scripts.slice(0, 4).map((s) => `${s.dur.toFixed(0)}ms ${s.fn} ${s.src}`) })),
      profile: prof, t0Page };
    console.log(name, JSON.stringify(st));
  }
  result.errors = errors;
  if (out) require('fs').writeFileSync(out, JSON.stringify(result, null, 1));
  else console.log(JSON.stringify(result, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
