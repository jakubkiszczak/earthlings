// Wiedza Dagastusa, jasnowidza z katedry: wskazówki, które wolno mu zdradzić. Serwer podaje je modelowi (server/oracle.ts),
// a bez serwera albo bez klucza gra wybiera wskazówkę po słowach z pytania (localHint). Pełnych rozwiązań tu nie wpisujemy –
// model zna tylko ten plik, więc nie ma czego wygadać. Po zmianach w grze dopisuj tematy tutaj.
export interface Topic { keys: string[]; hints: string[] }

export const TOPICS: Topic[] = [
  { keys: ['liwia', 'magic book', 'ring'], hints: ['A young sorceress circles the fountain of Stilden, missing something she used to read. The restless dead of the graveyard may know where it went.'] },
  { keys: ['stone face', 'face', 'stoneface', 'coachman', 'transport'], hints: ['Rumours start with Liwia once she trusts you. Then listen to the market, the wall and the rooms above the tavern.', 'I see a narrow pass in the far north, and eyes of stone that never close.'] },
  { keys: ['tyson', 'locked room', 'guard upstairs'], hints: ['A hungry guard is a stubborn guard. Bread, fish and a good smoke have opened many doors.'] },
  { keys: ['ellie', 'bard', 'lute', 'tobacco', 'flowers'], hints: ['The bard does not give favours for coin alone. Ask Hanka what makes a singer smile.'] },
  { keys: ['draught', 'potion for', 'berries', 'toadstool', 'calm'], hints: ['Red fruit of the woods, a purple cap from among the graves, an empty bottle – and a merchant who knows how to stir.'] },
  { keys: ['meremor', 'scroll of', 'cathedral'], hints: ['You already walked the path that opened these doors. Meremor wrote that sealed chests keep secrets better than people do.'] },
  { keys: ['vampire', 'catacomb', 'crypt', 'sunken', 'graveyard', 'cemetery'], hints: ['Under the graveyard the halls sink twice. Those who sleep in the lower ones do not like company. Do not go there before your fiftieth level, or go with friends.'] },
  { keys: ['cave', 'goblin', 'ironroot', 'chasm', 'diggings', 'golem'], hints: ['In Stormhorn, where the mountain opens its mouth, small greedy hands dig deeper and deeper. Each level below is far crueller than the last.'] },
  { keys: ['bandit', 'camp', 'canvas', 'wicker'], hints: ['Smoke from a lonely campfire is rarely a kind sign. Those men keep cloth, wicker and oil that a craftsman would envy.'] },
  { keys: ['spider', 'hollow', 'web'], hints: ['North of the Meadows the ravine darkens with every step. Where webs hang, something patient is waiting.'] },
  { keys: ['shadow pass', 'north', 'ravine'], hints: ['Past the spiders lies a pass where even the light walks carefully. Come there seasoned, and not alone.'] },
  { keys: ['desert', 'sand', 'scorpion', 'worm', 'dune', 'sunscar'], hints: ['Beyond the fog and the whole width of the Open Sea the sand begins. Watch for a stinger in a small heap, and when a worm rears its head – simply step aside.'] },
  { keys: ['ghost', 'fog', 'captain', 'spyglass', 'map'], hints: ['South, beyond a wall of fog, lies the Open Sea, and on its eastern side an island and a ship that never reached its harbour. You will need a boat, and courage for the cold below its deck.'] },
  { keys: ['sea', 'swim', 'shark', 'drown', 'island'], hints: ['The sea tires every swimmer, and fins follow the slow ones. Planks beneath your feet are worth more than strong arms.'] },
  { keys: ['boat', 'ship', 'shipyard', 'borro', 'harbour', 'port'], hints: ['On the southern shore Captain Borro teaches how wood learns to float. Timber, nails, rope and tar – gather them before you ask.'] },
  { keys: ['catapult', 'siege', 'onager', 'workshop', 'stones'], hints: ['The workshop in Stilden builds what one back can carry folded and one hero can fire. Set it up outside the walls – and a friend at the wheel makes it load faster.'] },
  { keys: ['fish', 'rod', 'stephen'], hints: ['Watch for rings on the water, in the stream and by the pier. Strike when the green shows itself. Stephen at the harbour knows the rest.'] },
  { keys: ['wood', 'chop', 'axe', 'tree', 'timber'], hints: ['An axe in the bag is enough; trees inside the town are not for you. Patience and good timing make the trunk fall sooner.'] },
  { keys: ['mine', 'mining', 'ore', 'pickaxe', 'iron', 'golin'], hints: ['Ore likes the company of cliffs and hates roads. Golin the smith will teach you how to listen to the stone.'] },
  { keys: ['smith', 'forge', 'craft', 'nails', 'anvil', 'trainer'], hints: ['The anvil forgives little: strike when the ring glows brightest. When experience is not enough, a trainer and some gold will be.'] },
  { keys: ['tornemia', 'palace', 'capital city'], hints: ['Behind a ring of fog stands Tornemia, the capital, and no road leads there. Only a scroll that knows its name will carry you.'] },
  { keys: ['soul', 'souls', 'loftus', 'slot'], hints: ['Some beasts leave their soul behind, though very rarely. Steel can hold it and grow stronger. In Tornemia the elf Loftus can call it out again, for a heavy purse.'] },
  { keys: ['town scroll', 'return', 'teleport', 'travel'], hints: ['Mailo sells scrolls that remember the way to Stilden. Do not read them while something is biting you.'] },
  { keys: ['flying powder', 'powder'], hints: ['A pinch of flying powder throws you somewhere on the same land, never where you planned. Mailo and Amara both sell it.'] },
  { keys: ['shop', 'buy', 'sell', 'mailo', 'merchant', 'amara', 'market', 'gold', 'money'], hints: ['Mailo weighs weapons and potions, Amara feeds the hungry from her stall. Gold hides in ore, fish and timber as surely as in the pockets of monsters.'] },
  { keys: ['party', 'group', 'friends', 'share', 'loot'], hints: ['Press P and you need not walk alone. Agree on how to share before the first blow. Healers are counted too – I see every wound they close.'] },
  { keys: ['level', 'experience', 'exp', 'stronger', 'where should i'], hints: ['The fields around the town are gentle. Forests ask a little more, the graveyard and the dark woods much more. Look at the level above a monster before you look for trouble.'] },
  { keys: ['strength', 'dexterity', 'agility', 'vitality', 'energy', 'attribute', 'stat', 'points'], hints: ['Strength feeds the blade, dexterity the arrow and the aim. Agility quickens your hand and lets blows pass by; vitality keeps you standing; energy keeps spells burning. No attribute grows past ninety-nine by training alone.'] },
  { keys: ['dodge', 'hit', 'miss', 'parry', 'shield', 'defence', 'armor'], hints: ['If your blows find only air, your dexterity is too low for their agility. It works both ways.'] },
  { keys: ['skill', 'spell', 'tree', 'class', 'mage', 'wizard', 'warrior', 'hunter', 'healer', 'dark knight'], hints: ['The tree of skills opens with N. A narrow path mastered is worth more than many begun.'] },
  { keys: ['race', 'elf', 'dwarf', 'orc', 'undead', 'halfling', 'minotaur', 'human'], hints: ['Every race carries a gift. Orcs burn when wounded, halflings pass unseen, and we, the undead, do not fear deep water.'] },
  { keys: ['tavern', 'card', 'strider', 'knives', 'game', 'inn', 'tankard'], hints: ['In the Golden Tankard a ranger with a pipe waits for someone to beat at cards or knives. Build first, gloat later.'] },
  { keys: ['mitrandus', 'heal', 'health'], hints: ['Mitrandus walks between the fountain and these doors. A word with him closes every wound.'] },
  { keys: ['dead', 'die', 'death', 'respawn'], hints: ['Death is a short walk that ends before this cathedral. It costs gold, so leave yours in the chest by the square.'] },
  { keys: ['chest', 'stash', 'storage', 'backpack'], hints: ['The chest in the town square keeps what your back cannot carry. Other chests, deep below, open only once.'] },
  { keys: ['sit', 'bench', 'rest', 'regenerate'], hints: ['Even heroes should sit down sometimes. Wounds close faster on a bench.'] },
  { keys: ['dagastus', 'who are you', 'your name', 'seer', 'clairvoyant'], hints: ['I am Dagastus. I died once and stayed for the view. I see many things, though never all of them.'] },
  { keys: ['stilden', 'town', 'glastemia', 'world'], hints: ['Stilden is the safe heart of Glastemia. Every road that leaves it grows darker the further it goes.'] },
];
export const DAGASTUS_RESPEC = 'I can lead you back to where your road began. You will forget your skills and every attribute will fall to 1 – all the points return to you, to be spent anew. Anything you are no longer strong enough to wear goes to your backpack.';
export const DAGASTUS_INTRO = 'I see many things, traveller. Ask me a question, and I will try to find the answer.';
export const LOST = ['The mist hides that from me. Ask about the lands of Glastemia, its monsters, crafts or people.', 'My sight does not reach there. Ask me about this world, its quests or its dangers.'];

/** wskazówka bez modelu: temat z największą liczbą pasujących słów (dłuższe ważą więcej); turn – kolejne pytanie o to samo */
export function localHint(q: string, turn = 0): string {
  const t = ` ${q.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ')} `;
  let best: Topic | null = null, top = 0;
  for (const p of TOPICS) {
    const s = p.keys.reduce((n, k) => n + (t.includes(` ${k}`) ? k.length : 0), 0);
    if (s > top) { top = s; best = p; }
  }
  const list = best?.hints ?? LOST;
  return list[turn % list.length];
}

/** odpowiedź do dymka i czatu: jeden akapit bez znaczników, najwyżej max znaków (cięcie na końcu zdania) */
export function tidyAnswer(raw: string, max = 360): string {
  const t = raw.replace(/[*_#`<>]/g, '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}
