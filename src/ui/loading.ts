// Ekran wczytywania: grafika, nazwa gry, opis miejsca, pasek postępu i podpowiedź.
// Pokazywany przy starcie gry, przejściu do innej komórki mapy i wejściu do budynku / wyjściu z niego.
import { assetUrl } from '../assets';
import './loading.css';

const TIPS = [
  'Click the mouse wheel to dodge – once every 10 seconds you take no damage for a moment. Space jumps.',
  'Sit down (X) to regain health faster – but a monster will get you back on your feet.',
  'The guards at the town gates will deal with any monster that comes too close.',
  'The chest by the fountain is shared by all your characters.',
  'Every 10 points of Dexterity above 30 makes you walk 3% faster.',
  'The more Dexterity a hunter has, the farther they shoot.',
  'Agility makes you attack faster and dodge more often; Dexterity makes your blows and arrows hit.',
  'Do not swim in the sea for long without a boat – sharks will find you.',
  'Mailo the Merchant buys anything you bring back from the wilds – for a quarter of its value.',
  'Luck from the Ring of Fortune increases the gold you find and your chance of finding items.',
];

const MIN_TIME = 700;   // ms – żeby ekran nie mignął
const FADE = 250;

export class LoadingScreen {
  private readonly root = document.createElement('div');
  private readonly bar: HTMLElement;
  private readonly place: HTMLElement;
  private readonly tip: HTMLElement;
  private shownAt = 0;
  private tipI = Math.floor(Math.random() * TIPS.length);
  private fake = 0;
  private raf = 0;
  visible = false;

  constructor() {
    this.root.className = 'loading-screen';
    this.root.innerHTML =
      `<div class="ls-art" style="background-image:url(${assetUrl('art/loading/loading_dragon_2560x1440.webp')})"></div>` +
      `<div class="ls-panel"><h1 class="ls-logo">Glastemia</h1><div class="ls-place"></div>` +
      `<div class="ls-barbox"><i class="ls-bar"></i></div><div class="ls-tip"></div></div>`;
    this.bar = this.root.querySelector('.ls-bar')!;
    this.place = this.root.querySelector('.ls-place')!;
    this.tip = this.root.querySelector('.ls-tip')!;
    document.body.append(this.root);
  }

  /** pokaż ekran; text – dokąd się wczytujemy */
  show(text: string) {
    this.place.textContent = text;
    this.tip.textContent = TIPS[this.tipI++ % TIPS.length];
    this.fake = 0;
    this.setProgress(0);
    this.shownAt = performance.now();
    this.visible = true;
    this.root.classList.add('on');
    // pasek rośnie sam (logarytmicznie), dopóki nie przyjdzie koniec
    cancelAnimationFrame(this.raf);
    const tick = () => {
      this.fake += (0.92 - this.fake) * 0.04;
      this.setProgress(this.fake);
      if (this.visible) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  setProgress(p: number) { this.bar.style.width = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`; }

  /** schowaj (najwcześniej po MIN_TIME od pokazania), z wygaszeniem */
  async hide(): Promise<void> {
    if (!this.visible) return;
    const wait = MIN_TIME - (performance.now() - this.shownAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.setProgress(1);
    await new Promise((r) => setTimeout(r, 120));
    this.visible = false;
    this.root.classList.remove('on');
    cancelAnimationFrame(this.raf);
    await new Promise((r) => setTimeout(r, FADE));
  }
}
