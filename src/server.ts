import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { config } from './config.js';
import type { ClientMessage, ServerMessage } from './types.js';
import { ping } from './geo.js';
import { enqueue, cancel, runWorker } from './matchmaker.js';
import { applyGuess, resumeState, type Transport } from './rooms.js';
import { redis } from './redis.js';

// userId -> live socket. Single-process MVP: the matchmaker, the game rooms and
// the socket registry all share this one process. Scale-out (multiple nodes)
// would move this to a Redis pub/sub fan-out; not needed yet.
const sockets = new Map<string, WebSocket>();

const transport: Transport = {
  send(userId, msg) {
    const ws = sockets.get(userId);
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      // socket closed (phone asleep in traffic) -> push notification fallback
      void sendPush(userId, msg);
    }
  },
};

async function sendPush(_userId: string, _msg: ServerMessage): Promise<void> {
  // TODO: FCM. The client reconnects and calls `resume` to get full state, so
  // the push only needs to say "your turn", not carry game data.
}

// Serve the browser test client at GET / so it shares the WebSocket origin.
const clientFile = join(dirname(fileURLToPath(import.meta.url)), '..', 'client', 'index.html');
const http = createServer(async (req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    try {
      const html = await readFile(clientFile);
      res.writeHead(200, { 'content-type': 'text/html' }).end(html);
    } catch {
      res.writeHead(500).end('client not found');
    }
  } else {
    res.writeHead(404).end();
  }
});

const wss = new WebSocketServer({ server: http });

wss.on('connection', (ws) => {
  let boundUser: string | null = null;

  ws.on('message', async (data) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(data.toString()) as ClientMessage;
    } catch {
      return transport.send(boundUser ?? '', { type: 'error', message: 'bad json' });
    }

    boundUser = msg.userId;
    sockets.set(msg.userId, ws);

    switch (msg.type) {
      case 'enqueue':
        await ping(msg.userId, msg.lng, msg.lat);
        await enqueue(msg.userId);
        transport.send(msg.userId, { type: 'searching' });
        break;
      case 'ping':
        await ping(msg.userId, msg.lng, msg.lat);
        break;
      case 'cancel':
        await cancel(msg.userId);
        break;
      case 'guess': {
        const roomId = await redis.get(`user:${msg.userId}:room`);
        if (!roomId) {
          transport.send(msg.userId, { type: 'error', message: 'not in a room' });
        } else {
          await applyGuess(roomId, msg.userId, msg.word, transport);
        }
        break;
      }
      case 'resume':
        await resumeState(msg.roomId, msg.userId, transport);
        break;
    }
  });

  ws.on('close', () => {
    if (boundUser && sockets.get(boundUser) === ws) sockets.delete(boundUser);
  });
});

// Run a couple of matchmaker workers in-process.
const workerAbort = new AbortController();
void runWorker(transport, workerAbort.signal);
void runWorker(transport, workerAbort.signal);

// Bind on 0.0.0.0 so IPv4 clients (Android emulator via 10.0.2.2, containers)
// reach it — not just the IPv6 loopback that a bare listen(port) settles on.
http.listen(config.port, '0.0.0.0', () => {
  console.log(`jamduel server + test client on http://0.0.0.0:${config.port}`);
});

process.on('SIGINT', () => {
  workerAbort.abort();
  wss.close();
  http.close();
  process.exit(0);
});
