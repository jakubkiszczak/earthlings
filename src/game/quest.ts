// Zadanie Liwii „Liwia's Magic Book” (teksty po angielsku): rozmowa otwiera okno dialogu, gracz przyjmuje zadanie
// albo odmawia. Księga wypada z 10. zombie zabitego na cmentarzysku (komórka z cmentarzem); po oddaniu księgi:
// 100 złota, Liwia's Ring (+3 Luck), 300 doświadczenia. Stan w zapisie postaci (char.quests.liwia).
import './quest.css';

export const QUEST_KILLS = 10;
export const QUEST_REWARD = { gold: 100, item: 'ring2', exp: 300 } as const;
export const QUEST_TITLE = "Liwia's Magic Book";

export type QuestStage = 'none' | 'active' | 'book' | 'done';
export interface QuestState { stage: QuestStage; kills: number }

/** stan z zapisu (nieznane / uszkodzone → nowy) */
export function questFromSave(q: unknown): QuestState {
  const o = (q && typeof q === 'object' ? (q as Record<string, unknown>).liwia : null) as Record<string, unknown> | null;
  const stage = o && ['none', 'active', 'book', 'done'].includes(o.stage as string) ? (o.stage as QuestStage) : 'none';
  const kills = o && typeof o.kills === 'number' && Number.isFinite(o.kills) ? Math.max(0, Math.floor(o.kills)) : 0;
  return { stage, kills };
}

/** zabity zombie na cmentarzysku: true, gdy z tego zombie wypada księga */
export function questKill(q: QuestState): boolean {
  if (q.stage !== 'active') return false;
  q.kills++;
  return q.kills >= QUEST_KILLS;
}

interface DialogDeps {
  host: HTMLElement;
  state: QuestState;
  /** przyjęcie zadania, odmowa, oddanie księgi (zwraca false, gdy się nie udało – np. pełny plecak) */
  onAccept(): void;
  onHandIn(): boolean;
  onChange(): void;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export class QuestUi {
  private readonly box = document.createElement('div');
  private readonly tracker = document.createElement('div');
  constructor(private readonly d: DialogDeps) {
    this.box.className = 'qdialog panel9';
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-label', 'Liwia');
    this.tracker.className = 'qtracker';
    d.host.append(this.box, this.tracker);
    this.box.addEventListener('pointerdown', (e) => e.stopPropagation());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) { e.stopImmediatePropagation(); this.close(); } }, { capture: true });
    this.renderTracker();
  }

  get open() { return this.box.classList.contains('on'); }
  close() { this.box.classList.remove('on'); }

  /** rozmowa z Liwią */
  talk() {
    const q = this.d.state;
    if (q.stage === 'none') {
      this.show(
        'Hey, you! You have to help me! I lost my magic book at the graveyard – can you get it back for me? '
        + "I'm sure one of the zombies took it! I'll make it worth your while!",
        `Reward: <b>${QUEST_REWARD.gold} gold</b>, <b class="qring">Liwia's Ring</b> (+3 Luck) and <b>${QUEST_REWARD.exp} experience</b>.`,
        [['Accept', () => { q.stage = 'active'; q.kills = 0; this.d.onAccept(); this.changed(); this.close(); }],
          ["I don't have time for this now", () => this.show('Fine... Come back if you change your mind.', '', [['Goodbye', () => this.close()]])]],
      );
    } else if (q.stage === 'active') {
      this.show(
        "Did you find my book? I'm sure the zombies at the graveyard have it!",
        `Zombies slain at the graveyard: <b>${Math.min(q.kills, QUEST_KILLS)} / ${QUEST_KILLS}</b>`,
        [["I'm on it", () => this.close()]],
      );
    } else if (q.stage === 'book') {
      this.show(
        'My book! You found it! Thank you so much – here is your reward, just as I promised.',
        `You receive <b>${QUEST_REWARD.gold} gold</b>, <b class="qring">Liwia's Ring</b> (+3 Luck) and <b>${QUEST_REWARD.exp} experience</b>.`,
        [['Hand over the book', () => {
          if (!this.d.onHandIn()) { this.show('Your backpack is full – make some room for my ring first.', '', [['OK', () => this.close()]]); return; }
          q.stage = 'done';
          this.changed();
          this.close();
        }]],
      );
    } else {
      this.show('Thank you again! My book is safe now – I owe you one.', '', [['Goodbye', () => this.close()]]);
    }
  }

  private changed() { this.renderTracker(); this.d.onChange(); }

  /** licznik zadania pod ramką postaci */
  renderTracker() {
    const q = this.d.state;
    this.tracker.hidden = q.stage !== 'active' && q.stage !== 'book';
    this.tracker.innerHTML = `<b>${QUEST_TITLE}</b><br>` + (q.stage === 'book'
      ? 'Bring the book back to Liwia.'
      : `Slay zombies at the graveyard: ${Math.min(q.kills, QUEST_KILLS)}/${QUEST_KILLS}`);
  }

  private show(text: string, note: string, buttons: [string, () => void][]) {
    this.box.innerHTML = `<div class="qwho">Liwia</div><div class="qtext">${esc(text)}</div>` + (note ? `<div class="qnote">${note}</div>` : '');
    const row = document.createElement('div');
    row.className = 'qbtns';
    for (const [label, fn] of buttons) {
      const b = document.createElement('button');
      b.className = 'qbtn';
      b.textContent = label;
      b.addEventListener('click', fn);
      row.append(b);
    }
    this.box.append(row);
    this.box.classList.add('on');
    (row.firstChild as HTMLElement | null)?.focus();
  }
}
