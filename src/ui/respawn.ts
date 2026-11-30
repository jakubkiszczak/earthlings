// Okienko po śmierci: „You died” i przycisk „Respawn” – odrodzenie dopiero po kliknięciu (albo Enter).
import './shop.css';

export class RespawnWindow {
  private readonly root = document.createElement('div');
  open = false;

  constructor(host: HTMLElement, private readonly onRespawn: () => void) {
    this.root.className = 'respawn panel9';
    this.root.style.display = 'none';
    this.root.innerHTML = '<div class="rtitle">You died</div><div class="rtext">You will respawn at the cathedral door.</div>'
      + '<button class="mbtn rbtn" type="button">Respawn</button>';
    host.append(this.root);
    this.root.querySelector('button')!.addEventListener('click', () => this.onRespawn());
    addEventListener('keydown', (e) => { if (this.open && e.key === 'Enter') { e.preventDefault(); this.onRespawn(); } });
  }

  show() { this.open = true; this.root.style.display = ''; }
  hide() { this.open = false; this.root.style.display = 'none'; }
}
