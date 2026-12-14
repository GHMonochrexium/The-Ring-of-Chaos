import crypto from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { audioEngine } from './src/game/audio.ts';
import { CombatEngine } from './src/game/combatEngine.ts';
import type {
  FighterClass,
  FighterInput,
  MultiplayerStateFrame,
  SfxEventItem,
} from './src/game/types.ts';

const VALID_CLASSES = new Set<FighterClass>([
  'boxer',
  'karate',
  'wrestler',
  'bone_breaker',
  'sky_assassin',
  'momentumist',
]);

const HTTP_CLIENT_TTL_MS = 12_000;

interface InputEdges {
  normalAttack: boolean;
  ability1: boolean;
  ability2: boolean;
  ability3: boolean;
  special: boolean;
  dodge: boolean;
}

interface InputHeld {
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  block: boolean;
}

interface LocalClient {
  id: string;
  transport: 'ws' | 'http';
  ws: WebSocket | null;
  wsAlive: boolean;
  lastSeenAt: number;
  inbox: unknown[];
  latestFrame: MultiplayerStateFrame | null;
  state: 'IDLE' | 'SEARCHING' | 'IN_MATCH';
  fighterClass: FighterClass;
  playerName: string;
  roomId: string | null;
  slot: 'p1' | 'p2' | null;
}

interface LocalMatchRoom {
  id: string;
  p1: LocalClient;
  p2: LocalClient;
  engine: CombatEngine;
  held: { p1: InputHeld; p2: InputHeld };
  edges: { p1: InputEdges; p2: InputEdges };
  rematchVotes: { p1: boolean; p2: boolean };
  interval: ReturnType<typeof setInterval>;
  lastTickMs: number;
}

function emptyHeld(): InputHeld {
  return { left: false, right: false, jump: false, crouch: false, block: false };
}

function emptyEdges(): InputEdges {
  return {
    normalAttack: false,
    ability1: false,
    ability2: false,
    ability3: false,
    special: false,
    dodge: false,
  };
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Fighter';
  const cleaned = raw.trim().replace(/[^\w\s-]/g, '').slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Fighter';
}

function isClientAlive(client: LocalClient, now = Date.now()): boolean {
  if (client.transport === 'ws') {
    return client.ws !== null && client.ws.readyState === WebSocket.OPEN;
  }
  return now - client.lastSeenAt < HTTP_CLIENT_TTL_MS;
}

function sendToClient(client: LocalClient, payload: unknown): void {
  if (client.transport === 'ws') {
    if (!client.ws || client.ws.readyState !== WebSocket.OPEN) return;
    try {
      client.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore transient send failures
    }
    return;
  }
  client.inbox.push(payload);
  if (client.inbox.length > 40) {
    client.inbox.shift();
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const httpServer = createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 16 * 1024,
  });

  const clients = new Map<string, LocalClient>();
  const searchingQueue: LocalClient[] = [];
  const rooms = new Map<string, LocalMatchRoom>();

  function pruneSearchingQueue(): void {
    const now = Date.now();
    for (let i = searchingQueue.length - 1; i >= 0; i--) {
      const c = searchingQueue[i];
      if (!clients.has(c.id) || !isClientAlive(c, now) || c.state !== 'SEARCHING') {
        searchingQueue.splice(i, 1);
      }
    }
  }

  function removeFromQueue(clientId: string): void {
    for (let i = searchingQueue.length - 1; i >= 0; i--) {
      if (searchingQueue[i].id === clientId) {
        searchingQueue.splice(i, 1);
      }
    }
  }

  function broadcastLobbyStatus(): void {
    pruneSearchingQueue();
    const payload = {
      type: 'lobby_status',
      searchingCount: searchingQueue.length,
      activeMatches: rooms.size,
      onlineCount: clients.size,
    };
    for (const c of clients.values()) {
      if (c.state !== 'IN_MATCH' && c.transport === 'ws') {
        sendToClient(c, payload);
      }
    }
  }

  function teardownRoom(roomId: string, leaverId: string | null, notifyReason?: string): void {
    const room = rooms.get(roomId);
    if (!room) return;
    clearInterval(room.interval);
    rooms.delete(roomId);

    for (const participant of [room.p1, room.p2]) {
      participant.roomId = null;
      participant.slot = null;
      participant.latestFrame = null;
      participant.state = 'IDLE';
      if (leaverId && participant.id !== leaverId && notifyReason) {
        sendToClient(participant, {
          type: 'opponent_left',
          reason: notifyReason,
        });
      }
    }
    broadcastLobbyStatus();
  }

  function createRoom(p1: LocalClient, p2: LocalClient): LocalMatchRoom {
    const roomId = crypto.randomUUID();
    const engine = new CombatEngine();
    engine.startLocalMatch(p1.fighterClass, p2.fighterClass, 'p1');

    p1.state = 'IN_MATCH';
    p1.roomId = roomId;
    p1.slot = 'p1';
    p1.latestFrame = null;

    p2.state = 'IN_MATCH';
    p2.roomId = roomId;
    p2.slot = 'p2';
    p2.latestFrame = null;

    const room: LocalMatchRoom = {
      id: roomId,
      p1,
      p2,
      engine,
      held: { p1: emptyHeld(), p2: emptyHeld() },
      edges: { p1: emptyEdges(), p2: emptyEdges() },
      rematchVotes: { p1: false, p2: false },
      lastTickMs: Date.now(),
      interval: setInterval(() => {
        const now = Date.now();
        const dt = Math.min(0.05, Math.max(0.004, (now - room.lastTickMs) / 1000));
        room.lastTickMs = now;

        const p1Input: FighterInput = {
          ...room.held.p1,
          ...room.edges.p1,
        };
        const p2Input: FighterInput = {
          ...room.held.p2,
          ...room.edges.p2,
        };
        room.edges.p1 = emptyEdges();
        room.edges.p2 = emptyEdges();

        const sfxEvents: SfxEventItem[] = [];
        audioEngine.beginCapture(sfxEvents);
        try {
          room.engine.stepMultiplayer(dt, p1Input, p2Input);
        } finally {
          audioEngine.endCapture();
        }

        const frame = room.engine.exportMultiplayerState(sfxEvents);
        const msgStr = JSON.stringify({ type: 'state', frame });
        for (const player of [room.p1, room.p2]) {
          if (player.transport === 'ws') {
            if (
              player.ws &&
              player.ws.readyState === WebSocket.OPEN &&
              player.ws.bufferedAmount < 128 * 1024
            ) {
              try {
                player.ws.send(msgStr);
              } catch {
                // Ignore transient send errors
              }
            }
          } else {
            player.latestFrame = frame;
          }
        }
      }, 1000 / 60),
    };

    rooms.set(roomId, room);
    return room;
  }

  function handleClientSearch(
    client: LocalClient,
    requestedClass: unknown,
    playerName: unknown
  ): { ok: boolean; status: 'matched' | 'searching' | 'invalid' } {
    if (typeof requestedClass !== 'string' || !VALID_CLASSES.has(requestedClass as FighterClass)) {
      return { ok: false, status: 'invalid' };
    }
    client.fighterClass = requestedClass as FighterClass;
    client.playerName = sanitizeName(playerName);
    client.lastSeenAt = Date.now();

    if (client.roomId) {
      teardownRoom(client.roomId, client.id, 'Opponent left the match.');
    }
    removeFromQueue(client.id);
    pruneSearchingQueue();

    const now = Date.now();
    const oppIndex = searchingQueue.findIndex(
      (other) =>
        other.id !== client.id &&
        clients.has(other.id) &&
        isClientAlive(other, now) &&
        other.state === 'SEARCHING'
    );

    if (oppIndex !== -1) {
      const opponent = searchingQueue.splice(oppIndex, 1)[0];
      const room = createRoom(opponent, client);

      const matchBase = {
        type: 'match_found',
        roomId: room.id,
        p1Class: opponent.fighterClass,
        p2Class: client.fighterClass,
        p1Name: opponent.playerName,
        p2Name: client.playerName,
      };

      sendToClient(opponent, { ...matchBase, slot: 'p1' });
      sendToClient(client, { ...matchBase, slot: 'p2' });
      broadcastLobbyStatus();
      return { ok: true, status: 'matched' };
    }

    client.state = 'SEARCHING';
    searchingQueue.push(client);
    sendToClient(client, {
      type: 'searching',
      searchingCount: searchingQueue.length,
    });
    broadcastLobbyStatus();
    return { ok: true, status: 'searching' };
  }

  function handleClientCancelSearch(client: LocalClient): void {
    removeFromQueue(client.id);
    if (client.state === 'SEARCHING') {
      client.state = 'IDLE';
    }
    sendToClient(client, { type: 'search_cancelled' });
    broadcastLobbyStatus();
  }

  function handleClientInput(
    client: LocalClient,
    heldRaw: unknown,
    edgesRaw: unknown
  ): void {
    if (client.state !== 'IN_MATCH' || !client.roomId || !client.slot) return;
    const room = rooms.get(client.roomId);
    if (!room) return;

    const held = heldRaw as Record<string, unknown> | undefined;
    const edges = edgesRaw as Record<string, unknown> | undefined;
    const slot = client.slot;

    if (held && typeof held === 'object') {
      room.held[slot] = {
        left: Boolean(held.left),
        right: Boolean(held.right),
        jump: Boolean(held.jump),
        crouch: Boolean(held.crouch),
        block: Boolean(held.block),
      };
    }
    if (edges && typeof edges === 'object') {
      if (edges.normalAttack) room.edges[slot].normalAttack = true;
      if (edges.ability1) room.edges[slot].ability1 = true;
      if (edges.ability2) room.edges[slot].ability2 = true;
      if (edges.ability3) room.edges[slot].ability3 = true;
      if (edges.special) room.edges[slot].special = true;
      if (edges.dodge) room.edges[slot].dodge = true;
    }
  }

  function handleClientSkipReplay(client: LocalClient): void {
    if (client.state !== 'IN_MATCH' || !client.roomId) return;
    const room = rooms.get(client.roomId);
    if (!room || room.engine.phase !== 'KO_REPLAY') return;
    room.engine.skipKoReplay();
    const frame = room.engine.exportMultiplayerState([]);
    for (const player of [room.p1, room.p2]) {
      if (player.transport === 'ws') {
        sendToClient(player, { type: 'state', frame });
      } else {
        player.latestFrame = frame;
      }
    }
  }

  function handleClientRematch(client: LocalClient): void {
    if (client.state !== 'IN_MATCH' || !client.roomId || !client.slot) return;
    const room = rooms.get(client.roomId);
    if (!room || room.engine.phase !== 'FINISHED') return;

    room.rematchVotes[client.slot] = true;
    const other = client.slot === 'p1' ? room.p2 : room.p1;
    sendToClient(other, { type: 'opponent_rematch' });

    if (room.rematchVotes.p1 && room.rematchVotes.p2) {
      room.rematchVotes = { p1: false, p2: false };
      room.held = { p1: emptyHeld(), p2: emptyHeld() };
      room.edges = { p1: emptyEdges(), p2: emptyEdges() };
      room.engine.startLocalMatch(room.p1.fighterClass, room.p2.fighterClass, 'p1');
      const payload = {
        type: 'rematch_started',
        p1Class: room.p1.fighterClass,
        p2Class: room.p2.fighterClass,
        p1Name: room.p1.playerName,
        p2Name: room.p2.playerName,
      };
      sendToClient(room.p1, { ...payload, slot: 'p1' });
      sendToClient(room.p2, { ...payload, slot: 'p2' });
    }
  }

  function handleClientDisconnect(client: LocalClient, reason: string): void {
    clients.delete(client.id);
    removeFromQueue(client.id);
    if (client.roomId) {
      teardownRoom(client.roomId, client.id, reason);
    } else {
      broadcastLobbyStatus();
    }
  }

  // Heartbeat loop to keep Cloud Run / nginx WS connections alive & prune stale HTTP clients
  const heartbeatInterval = setInterval(() => {
    const now = Date.now();
    for (const client of Array.from(clients.values())) {
      if (client.transport === 'ws') {
        if (!client.ws || client.ws.readyState !== WebSocket.OPEN) {
          handleClientDisconnect(client, 'Your opponent disconnected from the local match.');
          continue;
        }
        if (!client.wsAlive) {
          try {
            client.ws.terminate();
          } catch {
            // Ignore terminate errors
          }
          handleClientDisconnect(client, 'Your opponent disconnected from the local match.');
          continue;
        }
        client.wsAlive = false;
        try {
          client.ws.ping();
        } catch {
          // Ignore ping errors
        }
      } else if (now - client.lastSeenAt >= HTTP_CLIENT_TTL_MS) {
        handleClientDisconnect(client, 'Your opponent disconnected from the local match.');
      }
    }
  }, 15_000);
  heartbeatInterval.unref?.();

  app.get('/api/local/status', (_req, res) => {
    pruneSearchingQueue();
    res.json({
      searchingCount: searchingQueue.length,
      activeMatches: rooms.size,
      onlineCount: clients.size,
    });
  });

  // HTTP fallback endpoints for environments where WebSocket upgrades are blocked or dropped
  app.post('/api/local/session', (req, res) => {
    const requestedId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
    let client = requestedId ? clients.get(requestedId) : undefined;
    if (!client || client.transport !== 'http') {
      client = {
        id: crypto.randomUUID(),
        transport: 'http',
        ws: null,
        wsAlive: true,
        lastSeenAt: Date.now(),
        inbox: [],
        latestFrame: null,
        state: 'IDLE',
        fighterClass: 'boxer',
        playerName: 'Fighter',
        roomId: null,
        slot: null,
      };
      clients.set(client.id, client);
      broadcastLobbyStatus();
    } else {
      client.lastSeenAt = Date.now();
    }
    pruneSearchingQueue();
    res.json({
      clientId: client.id,
      searchingCount: searchingQueue.length,
      activeMatches: rooms.size,
      onlineCount: clients.size,
    });
  });

  app.post('/api/local/search', (req, res) => {
    const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
    let client = clients.get(clientId);
    if (!client || client.transport !== 'http') {
      client = {
        id: crypto.randomUUID(),
        transport: 'http',
        ws: null,
        wsAlive: true,
        lastSeenAt: Date.now(),
        inbox: [],
        latestFrame: null,
        state: 'IDLE',
        fighterClass: 'boxer',
        playerName: 'Fighter',
        roomId: null,
        slot: null,
      };
      clients.set(client.id, client);
    }
    const result = handleClientSearch(client, req.body?.fighterClass, req.body?.playerName);
    if (!result.ok) {
      res.status(400).json({ error: 'Invalid fighter class' });
      return;
    }
    const events = client.inbox.splice(0, client.inbox.length);
    res.json({
      clientId: client.id,
      events,
      searchingCount: searchingQueue.length,
      onlineCount: clients.size,
    });
  });

  app.post('/api/local/cancel', (req, res) => {
    const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
    const client = clients.get(clientId);
    if (client) {
      client.lastSeenAt = Date.now();
      handleClientCancelSearch(client);
    }
    res.json({ ok: true });
  });

  app.post('/api/local/input', (req, res) => {
    const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
    const client = clients.get(clientId);
    if (client) {
      client.lastSeenAt = Date.now();
      handleClientInput(client, req.body?.held, req.body?.edges);
    }
    res.json({ ok: true });
  });

  app.post('/api/local/action', (req, res) => {
    const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
    const action = req.body?.action;
    const client = clients.get(clientId);
    if (client) {
      client.lastSeenAt = Date.now();
      if (action === 'skip_replay') {
        handleClientSkipReplay(client);
      } else if (action === 'rematch') {
        handleClientRematch(client);
      } else if (action === 'leave_match') {
        removeFromQueue(client.id);
        if (client.roomId) {
          teardownRoom(client.roomId, client.id, 'Your opponent left the local match.');
        } else {
          client.state = 'IDLE';
          broadcastLobbyStatus();
        }
      } else if (action === 'disconnect') {
        handleClientDisconnect(client, 'Your opponent left the local match.');
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/local/poll', (req, res) => {
    const clientId = typeof req.query?.clientId === 'string' ? req.query.clientId : '';
    const client = clients.get(clientId);
    if (!client) {
      res.status(404).json({ error: 'Unknown session' });
      return;
    }
    client.lastSeenAt = Date.now();
    pruneSearchingQueue();
    const events = client.inbox.splice(0, client.inbox.length);
    const frame = client.latestFrame;
    client.latestFrame = null;
    res.json({
      events,
      frame,
      searchingCount: searchingQueue.length,
      activeMatches: rooms.size,
      onlineCount: clients.size,
    });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? '/', 'http://localhost');
      if (reqUrl.pathname === '/ws/local') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const client: LocalClient = {
      id: crypto.randomUUID(),
      transport: 'ws',
      ws,
      wsAlive: true,
      lastSeenAt: Date.now(),
      inbox: [],
      latestFrame: null,
      state: 'IDLE',
      fighterClass: 'boxer',
      playerName: 'Fighter',
      roomId: null,
      slot: null,
    };
    clients.set(client.id, client);

    ws.on('pong', () => {
      client.wsAlive = true;
      client.lastSeenAt = Date.now();
    });

    pruneSearchingQueue();
    sendToClient(client, {
      type: 'connected',
      clientId: client.id,
      searchingCount: searchingQueue.length,
      activeMatches: rooms.size,
      onlineCount: clients.size,
    });
    broadcastLobbyStatus();

    ws.on('message', (raw) => {
      client.wsAlive = true;
      client.lastSeenAt = Date.now();

      let msg: Record<string, unknown>;
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'ping') {
        sendToClient(client, { type: 'pong' });
      } else if (type === 'search') {
        handleClientSearch(client, msg.fighterClass, msg.playerName);
      } else if (type === 'cancel_search') {
        handleClientCancelSearch(client);
      } else if (type === 'input') {
        handleClientInput(client, msg.held, msg.edges);
      } else if (type === 'skip_replay') {
        handleClientSkipReplay(client);
      } else if (type === 'rematch') {
        handleClientRematch(client);
      } else if (type === 'leave_match') {
        removeFromQueue(client.id);
        if (client.roomId) {
          teardownRoom(client.roomId, client.id, 'Your opponent left the local match.');
        } else {
          client.state = 'IDLE';
          broadcastLobbyStatus();
        }
      }
    });

    ws.on('close', () => {
      handleClientDisconnect(client, 'Your opponent disconnected from the local match.');
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
