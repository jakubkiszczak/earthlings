// Skala HUD v2: zawsze całkowita, round(min(w/820, h/460)) – 2 przy 1280×720 i 1920×1080 (także okno przeglądarki ~1920×950),
// 3 przy 2560×1440. Dawniej floor(min(w/640, h/300)) dawało 3 już przy 1080p – HUD był za duży.
import { assetUrl } from '../assets';

export const NATIVE_W = 640;
export const NATIVE_H = 300;
export const hudScale = (): number => Math.max(1, Math.round(Math.min(innerWidth / 820, innerHeight / 460)));

/** adres grafiki HUD (assets/art/ui/hud/…) */
export const hudArt = (name: string): string => assetUrl(`art/ui/hud/${name}.png`);

export const COLORS = {
  text: '#f4eedc', dim: '#bab2a0', gold: '#ffde78', outline: '#060505',
  hp: '#c8242a', hpGhost: '#dcc8a0', sp: '#2e6ede', exp: '#e8b840', barBack: '#221a18', debuffText: '#ff9682',
  chat: { party: '#78beff', trade: '#f0b446', general: '#e6e6e6', guild: '#82dc78', whisper: '#d296ff', system: '#96e696', placeholder: '#8c8476' },
  tabActive: '#78281e',
};
