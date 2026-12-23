// Wierzchowce: kto i na czym jeździ, prędkość jazdy i kłusa, obrażenia z siodła. Liczby – BALANCE.mount; bez grafiki.
import { BALANCE } from '../data/balance';
import type { Race } from './character';

const K = BALANCE.mount;
export type MountKind = 'horse' | 'pony';
/** niziołek – kucyk, półolbrzym – nic go nie uniesie, pozostali – koń */
export const mountOf = (race: Race): MountKind | null => (race === 'halfgiant' ? null : race === 'halfling' ? 'pony' : 'horse');
/** powód, dla którego postać nie może jeździć (tekst dla gracza), albo null */
export function mountError(race: Race, level: number): string | null {
  const k = mountOf(race);
  return !k ? 'No horse can carry a half-giant' : level < K.level ? `You can ride a ${k} from level ${K.level}` : null;
}
/** mnożnik prędkości ruchu w siodle; kłus – K.canter.speed prędkości jazdy */
export const rideSpeed = (canter: boolean) => (1 + K.speed) * (canter ? K.canter.speed : 1);
/** część obrażeń zadawanych z siodła wg rangi „Mounted Combat”; 0 – bez umiejętności nie da się atakować */
export const saddleDamage = (rank: number) => (rank <= 0 ? 0 : K.dmg[Math.min(rank, K.dmg.length) - 1]);
