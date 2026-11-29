// Skala HUD v2: zawsze całkowita, floor(min(w/640, h/300)) – 2 przy 1280×720, 3 przy 1920×1080, 4 przy 2560×1440.
import { assetUrl } from '../assets';

export const NATIVE_W = 640;
export const NATIVE_H = 300;
export const hudScale = (): number => Math.max(1, Math.floor(Math.min(innerWidth / NATIVE_W, innerHeight / NATIVE_H)));

/** adres grafiki HUD (assets/art/ui/hud/…) */
export const hudArt = (name: string): string => assetUrl(`art/ui/hud/${name}.png`);

export const COLORS = {
  text: '#f4eedc', dim: '#bab2a0', gold: '#ffde78', outline: '#060505',
  hp: '#c8242a', hpGhost: '#dcc8a0', sp: '#2e6ede', exp: '#e8b840', barBack: '#221a18', debuffText: '#ff9682',
  chat: { party: '#78beff', trade: '#f0b446', general: '#e6e6e6', guild: '#82dc78', whisper: '#d296ff', system: '#96e696', placeholder: '#8c8476' },
  tabActive: '#78281e',
};
