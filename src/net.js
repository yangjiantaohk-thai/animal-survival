// Online play: players in the same room share their position through a free public
// MQTT relay (no account, no server of our own). Each room is a private topic named by
// its room code. Only nicknames, animal type, position and simple actions are sent.
import mqtt from 'mqtt';

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081',
];
const BASE = 'animal-survival-game/v3/';
const WORDS = ['TIGER', 'PANDA', 'EAGLE', 'SHARK', 'OTTER', 'MOOSE', 'LLAMA', 'KOALA', 'ZEBRA', 'BISON', 'RAVEN', 'GECKO', 'HIPPO', 'LEMUR', 'WHALE', 'CAMEL'];
const ROOM_DIGITS = 6;
const MAX_MESSAGE_BYTES = 8192;

export function makeRoomCode() {
  const min = 10 ** (ROOM_DIGITS - 1);
  return `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${String(Math.floor(min + Math.random() * min * 9))}`;
}
export function cleanCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
}
export const isRoomCode = (s) => /^[A-Z]+-\d{6}$/.test(cleanCode(s));
export function cleanNickname(s) {
  return String(s || '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
}

export const net = {
  client: null,
  code: null,
  id: Math.random().toString(36).slice(2, 10),
  status: 'off', // off | connecting | on | failed
  room: null,    // { world, pvp, host }
  peers: new Map(),
  handlers: { state: () => {}, event: () => {}, room: () => {}, status: () => {}, npc: () => {} },
};

const T = (k) => `${BASE}${net.code}/${k}`;
let joinAttempt = 0;
let pendingClient = null;

function setStatus(s) {
  net.status = s;
  net.handlers.status(s);
}

function tryBroker(i, onDone, attempt) {
  if (attempt !== joinAttempt) return;
  if (i >= BROKERS.length) { setStatus('failed'); onDone(false); return; }
  const prefix = `${BASE}${net.code}/`;
  const c = mqtt.connect(BROKERS[i], {
    clientId: `as_${net.id}_${Math.random().toString(16).slice(2, 6)}`,
    connectTimeout: 7000, reconnectPeriod: 3000, clean: true, keepalive: 30,
    will: { topic: `${prefix}event`, payload: JSON.stringify({ t: 'leave', id: net.id }), qos: 0, retain: false },
  });
  pendingClient = c;
  let ok = false;
  const fail = setTimeout(() => {
    if (ok || attempt !== joinAttempt) return;
    pendingClient = null;
    c.end(true);
    tryBroker(i + 1, onDone, attempt);
  }, 8000);
  c.on('connect', () => {
    if (attempt !== joinAttempt || (!ok && pendingClient !== c)) return;
    if (ok) { setStatus('on'); return; } // reconnected
    ok = true;
    clearTimeout(fail);
    pendingClient = null;
    net.client = c;
    c.subscribe(['state', 'event', 'room', 'npc'].map((k) => prefix + k));
    setStatus('on');
    onDone(true);
  });
  c.on('close', () => { if (ok && net.client === c) setStatus('connecting'); });
  c.on('message', (topic, buf) => {
    if (net.client !== c || !topic.startsWith(prefix) || buf.length > MAX_MESSAGE_BYTES) return;
    let m;
    try { m = JSON.parse(buf.toString()); } catch { return; }
    if (!m || m.id === net.id) return;
    if (topic.endsWith('/state')) net.handlers.state(m);
    else if (topic.endsWith('/event')) net.handlers.event(m);
    else if (topic.endsWith('/room')) { net.room = m; net.handlers.room(m); }
    else if (topic.endsWith('/npc')) net.handlers.npc(m);
  });
}

export function joinRoom(code, onDone = () => {}) {
  leaveRoom();
  net.code = cleanCode(code);
  setStatus('connecting');
  tryBroker(0, onDone, joinAttempt);
}

export function leaveRoom() {
  joinAttempt++;
  if (pendingClient) { pendingClient.end(true); pendingClient = null; }
  if (net.client) {
    try { net.client.publish(T('event'), JSON.stringify({ t: 'leave', id: net.id })); } catch { /* ignore */ }
    net.client.end(true);
  }
  net.client = null;
  net.code = null;
  net.room = null;
  net.peers.clear();
  setStatus('off');
}

// The room settings are "retained" so friends who join later receive them straight away.
export function setRoom(room) {
  net.room = { ...room, host: net.id };
  if (net.client) net.client.publish(T('room'), JSON.stringify({ ...net.room, id: net.id }), { retain: true, qos: 1 });
}

export function sendState(s) {
  if (net.status !== 'on') return;
  net.client.publish(T('state'), JSON.stringify({ ...s, id: net.id }));
}

export function sendEvent(e) {
  if (net.status !== 'on') return;
  net.client.publish(T('event'), JSON.stringify({ ...e, id: net.id }), { qos: 1 });
}

// wild animals: the player who runs them sends a snapshot a few times a second
export function sendNpc(snap) {
  if (net.status !== 'on') return;
  net.client.publish(T('npc'), JSON.stringify({ ...snap, id: net.id }));
}
