// Obrona Stilden: kto rusza do walki, a na serwerze – potwór za murami ginie z rąk mieszkańców.
import { describe, expect, it } from 'vitest';
import { makeMob, mobDef, seeded, type Vec } from '../src/logic/combat';
import { MobWorld } from '../src/logic/mobworld';
import { defenderOf, inTown, pickFoe } from '../src/logic/towndefence';
import { loadWorld } from '../server/world';

const W = loadWorld(new URL('../', import.meta.url));
describe('obrona miasta', () => {
  it('cel: najbliższy żywy potwór za murami, nie ten sprzed bramy', () => {
    const d = defenderOf('woodcutter')!, home: Vec = [1416, 1980];
    const near = makeMob(1, 'wolf', [0, 1], [1500, 1960]), far = makeMob(2, 'wolf', [0, 1], [1700, 1960]), out = makeMob(3, 'wolf', [0, 1], [1300, 1960]);
    expect(inTown(near.pos)).toBe(true);
    expect(inTown(out.pos)).toBe(false);
    expect(pickFoe(d, home, [far, out, near], null)?.id).toBe(1);
    expect(pickFoe(d, home, [far, out, near], 2)?.id).toBe(2);       // trzyma się rozpoczętej walki
    near.state = 'dead';
    expect(pickFoe(d, home, [out, near], null)).toBeNull();
    expect(defenderOf('captain')).toBeNull();
  });
  it('serwer zna pięcioro mieszkańców i Golina; wilk w mieście ginie, przed murem przy pustej łące – nie', () => {
    expect(W.folk.map((f) => f.kind).sort()).toEqual(['elder', 'guard', 'smith', 'vendor', 'woman', 'woodcutter']);
    const w = new MobWorld(W.mobs, W.cells, W.dungeons, [], seeded(5), W.folk);
    const m = [...w.mobs.values()].find((x) => x.kind === 'wolf')!, killed: number[] = [];
    w.onKill = (x) => killed.push(x.id);
    m.pos = [1960, 1700]; m.home = [1960, 1700];
    const f = { id: 'a', g: [2100, 1900] as Vec, h: 48, alive: true, level: 5, cap: 0 };
    for (let i = 0; i < 100 && !killed.length; i++) w.tick(0.1, [f]);
    expect(killed).toEqual([m.id]);
    const n = [...w.mobs.values()].find((x) => x.kind === 'wolf' && x.id !== m.id)!, hp = mobDef(n).hp;
    for (let i = 0; i < 50; i++) w.tick(0.1, [{ ...f, g: [n.pos[0] + 300, n.pos[1]] }]);
    expect(n.hp).toBe(hp);
  });
});
