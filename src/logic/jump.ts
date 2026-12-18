// Skok (paczka glastemia_skok, jump.js): fazy, grawitacja, wysokość z, bufor wejścia, odnowienie. Czysta logika.
// Wysokość na osi z: postać rysowana w (x, y − z), cień zostaje na ziemi. Klatki: 0 przysiad, 1 wybicie, 2 wznoszenie,
// 3 zawis, 4 opadanie, 5 lądowanie, 6 powrót – w powietrzu wybierane z prędkości pionowej.

export const JUMP = {
  anticipation: 0.08,   // s  przysiad przed oderwaniem od ziemi
  takeoffFrame: 0.06,   // s  jak długo widać klatkę wybicia
  v0: 220,              // px/s  prędkość pionowa na starcie
  gravity: 950,         // px/s²  → szczyt ok. 25 px, lot ok. 0,46 s
  fallGravityMul: 1.25, // szybsze opadanie
  apexBand: 45,         // px/s  |vz| poniżej – klatka zawisu
  land: 0.09,           // s  przysiad po lądowaniu
  recover: 0.08,        // s  powrót do postawy
  cooldown: 0.15,       // s  po powrocie, zanim przyjmie następny skok
  bufferTime: 0.1,      // s  skok wciśnięty tuż przed lądowaniem i tak się wykona
};
export type JumpCfg = typeof JUMP;

export const FRAME = { anticipation: 0, takeoff: 1, rise: 2, apex: 3, fall: 4, land: 5, recover: 6 } as const;

export type JumpPhase = 'ground' | 'anticipation' | 'air' | 'land' | 'recover';
export type JumpEvent = 'takeoff' | 'apex' | 'landed' | 'done';
export interface JumpState { phase: JumpPhase; t: number; z: number; vz: number; airT: number; cooldown: number; buffered: number; apex: boolean;
  /** wysokość lądowania względem miejsca odbicia (px): +24 – na wyższy taras, ujemna – zeskok */ floor: number }

export const createJump = (): JumpState => ({ phase: 'ground', t: 0, z: 0, vz: 0, airT: 0, cooldown: 0, buffered: 0, apex: false, floor: 0 });

/** czy animacja skoku prowadzi postać (blokuje atak, siad i czary) */
export const isJumping = (s: JumpState) => s.phase !== 'ground';
export const isAirborne = (s: JumpState) => s.phase === 'air';

/** prośba o skok; true – skok się zaczął */
export function requestJump(s: JumpState, cfg: JumpCfg = JUMP, floor = 0): boolean {
  if (s.phase === 'ground' && s.cooldown <= 0) { s.phase = 'anticipation'; s.t = 0; s.floor = floor; return true; }
  if (s.phase === 'air' || s.phase === 'land' || s.phase === 'recover') s.buffered = cfg.bufferTime;
  return false;
}

/** krok skoku; zwraca zdarzenia (dźwięki, kurz przy lądowaniu) */
export function stepJump(s: JumpState, dt: number, cfg: JumpCfg = JUMP): JumpEvent[] {
  const ev: JumpEvent[] = [];
  if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
  if (s.buffered > 0 && s.phase === 'air') s.buffered = Math.max(0, s.buffered - dt);
  s.t += dt;
  switch (s.phase) {
    case 'anticipation':
      if (s.t >= cfg.anticipation) { s.phase = 'air'; s.t = 0; s.airT = 0; s.vz = cfg.v0; s.z = 0; s.apex = false; ev.push('takeoff'); }
      break;
    case 'air': {
      s.airT += dt;
      const g = s.vz > 0 ? cfg.gravity : cfg.gravity * cfg.fallGravityMul;
      s.vz -= g * dt;
      s.z += s.vz * dt;
      if (!s.apex && s.vz <= 0) { s.apex = true; ev.push('apex'); }
      if (s.vz <= 0 && s.z <= s.floor) { s.z = s.floor; s.vz = 0; s.phase = 'land'; s.t = 0; ev.push('landed'); }
      break;
    }
    case 'land':
      if (s.t >= cfg.land) { s.phase = 'recover'; s.t = 0; }
      break;
    case 'recover':
      if (s.t >= cfg.recover) {
        s.phase = 'ground'; s.t = 0; s.cooldown = cfg.cooldown;
        ev.push('done');
        if (s.buffered > 0) { s.buffered = 0; s.cooldown = 0; requestJump(s, cfg); }
      }
      break;
    default:
      break;
  }
  return ev;
}

/** klatka paska skoku albo −1 na ziemi (chód / stanie) */
export function jumpFrame(s: JumpState, cfg: JumpCfg = JUMP): number {
  switch (s.phase) {
    case 'anticipation': return FRAME.anticipation;
    case 'air':
      if (s.airT < cfg.takeoffFrame) return FRAME.takeoff;
      if (Math.abs(s.vz) < cfg.apexBand) return FRAME.apex;
      return s.vz > 0 ? FRAME.rise : FRAME.fall;
    case 'land': return FRAME.land;
    case 'recover': return FRAME.recover;
    default: return -1;
  }
}

/** skala i przezroczystość cienia na ziemi przy wysokości z */
export function shadowFor(z: number, maxZ = 26) {
  const k = Math.min(1, Math.max(0, z / maxZ));
  return { scale: 1 - 0.35 * k, alpha: 0.45 - 0.2 * k };
}

/** szczyt, czas lotu i czas całego skoku (strojenie, przyszła walidacja na serwerze) */
export function jumpStats(cfg: JumpCfg = JUMP, floor = 0) {
  const up = cfg.v0 / cfg.gravity;
  const peak = (cfg.v0 * cfg.v0) / (2 * cfg.gravity);
  const down = Math.sqrt((2 * (peak - floor)) / (cfg.gravity * cfg.fallGravityMul));
  return { peak, airtime: up + down, total: cfg.anticipation + up + down + cfg.land + cfg.recover };
}

// ------------------------------------------------------------------ tarasy: wskakiwanie i zeskakiwanie
/** wysokość tarasu terenu (px) */
export const TERRACE = 24;
/** skok na wyższy taras: mocniejsze wybicie (szczyt ok. 47 px) */
export const JUMP_UP: JumpCfg = { ...JUMP, v0: 300 };
export const jumpCfgFor = (floor: number): JumpCfg => (floor > 4 ? JUMP_UP : JUMP);

/**
 * Miejsce lądowania: po prostej co 4 teksele do odległości dist. height zwraca wysokość pola albo null (przeszkoda, woda –
 * skok kończy się przed nią). W górę najwyżej o `up` nad miejscem odbicia, w dół dowolnie.
 */
export function planJump(from: [number, number], dir: [number, number], dist: number, h0: number,
  height: (u: number, v: number) => number | null, up: number): { to: [number, number]; dh: number } {
  let to: [number, number] = [from[0], from[1]], dh = 0;
  for (let s = 4; s <= dist; s += 4) {
    const u = from[0] + dir[0] * s, v = from[1] + dir[1] * s, h = height(u, v);
    if (h == null || h - h0 > up) break;
    to = [u, v]; dh = h - h0;
  }
  return { to, dh };
}

/** część zdrowia tracona przy upadku z wysokości drop (px): do `safe` px bez obrażeń, potem perTerrace za każdy taras */
export const fallDamagePct = (drop: number, cfg: { safe: number; perTerrace: number }) =>
  drop <= cfg.safe ? 0 : Math.min(1, Math.ceil((drop - cfg.safe) / TERRACE) * cfg.perTerrace);
