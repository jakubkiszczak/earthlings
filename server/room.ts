// Pokój wspólnego świata: przyjmuje pozy i czat graczy, sprawdza je (src/logic/online.ts) i rozsyła widoczne postacie.
import { Room, ServerError, type Client } from '@colyseus/core';
import { BALANCE } from '../src/data/balance';
import { cleanChat, cleanGear, cleanJoin, cleanLevel, cleanPose, Presence, type OnlineMap } from '../src/logic/online';

const O = BALANCE.online;
const now = () => performance.now() / 1000;
/** kod zamknięcia: ta sama postać weszła z innej karty (gra nie łączy się wtedy ponownie) */
export const CLOSE_REPLACED = 4100;

export class WorldRoom extends Room {
  private world!: Presence;

  onCreate(opts: { map: OnlineMap }) {
    this.maxClients = O.maxPlayers;
    this.autoDispose = false;                       // jeden stały świat, także bez graczy
    this.patchRate = null;                          // bez stanu schema – własne migawki tylko z widocznymi graczami
    this.maxMessagesPerSecond = O.tick * 3;
    this.world = new Presence(opts.map);

    this.onMessage('pose', (c, raw) => {
      const pose = cleanPose(raw, this.world.map.size);
      if (!pose) return;
      const r = this.world.move(c.sessionId, pose, now());
      if (typeof r === 'object') c.send('fix', r);
    });
    this.onMessage('info', (c, raw: { gear?: unknown; level?: unknown } | null) => {
      this.world.update(c.sessionId, cleanGear(raw?.gear), cleanLevel(raw?.level));
    });
    this.onMessage('chat', (c, raw) => {
      const text = cleanChat(raw), me = this.world.info(c.sessionId);
      if (!text || !me) return;
      if (!this.world.mayChat(c.sessionId, now())) { c.send('sys', 'You are writing too fast. Wait a moment.'); return; }
      this.broadcast('chat', { id: me.id, name: me.name, text }, { except: c });
    });
    this.setSimulationInterval(() => {
      for (const c of this.clients) {
        const s = this.world.snapshot(c.sessionId);
        if (s.enter.length || s.leave.length || s.poses.length) c.send('snap', s);
      }
    }, 1000 / O.tick);
  }

  onJoin(client: Client, raw: unknown) {
    const j = cleanJoin(raw, this.world.map.size);
    if ('error' in j) throw new ServerError(4001, j.error);
    if (!this.world.exists(j.ok.pose)) throw new ServerError(4001, 'This place does not exist in the shared world.');
    const clash = this.world.conflict(j.ok);
    if (clash === 'taken') throw new ServerError(4002, 'A character with this name is already in the world.');
    if (clash) {
      this.world.leave(clash.replace);
      this.clients.find((c) => c.sessionId === clash.replace)?.leave(CLOSE_REPLACED);
    }
    this.world.join(client.sessionId, j.ok, now());
    client.send('hello', { online: this.world.count });
    if (!clash) this.broadcast('sys', `${j.ok.name} enters the world.`, { except: client });
  }

  onLeave(client: Client) {
    const me = this.world.info(client.sessionId);
    if (!me) return;                                // zastąpione połączenie – postać nadal jest w świecie
    this.world.leave(client.sessionId);
    this.broadcast('sys', `${me.name} leaves the world.`);
  }
}
