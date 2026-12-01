// Glastemia - fishing animation player. Default run = 6 s; the wait can be stretched until the server says "bite".
// Sheet: npc_wojownik_piwo_{dir}_fishing.png, cell 192x144, feet anchor (96,100). Frame data: fishing.json.

/** build a playable sequence: cast -> wait (loops until biteAt) -> bite -> reel -> catch (or 'escape') */
export function fishingSequence(meta, { biteAt = null, caught = true } = {}) {
  const fr = meta.frames, seg = meta.segments;
  const range = ([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (biteAt == null) return meta.default_timeline.map((i) => ({ frame: i, s: fr[i].s }));
  const out = [];
  const push = (i) => out.push({ frame: i, s: fr[i].s });
  range(seg.cast).forEach(push);
  let t = out.reduce((a, f) => a + f.s, 0);
  const wait = range(seg.wait_loop);
  for (let k = 0; t < biteAt; k++) { const i = wait[k % wait.length]; push(i); t += fr[i].s; }
  range(seg.bite).forEach(push);
  if (caught) { range(seg.reel).forEach(push); range(seg.catch).forEach(push); }
  else { push(seg.reel[0]); push(seg.wait_loop[1]); }        // strike, the fish got away
  return out;
}

/** frame to show at time t (seconds since the start); null when finished */
export function frameAt(seq, t) {
  let acc = 0;
  for (const f of seq) { acc += f.s; if (t < acc) return f.frame; }
  return null;
}

export const sequenceLength = (seq) => seq.reduce((a, f) => a + f.s, 0);
