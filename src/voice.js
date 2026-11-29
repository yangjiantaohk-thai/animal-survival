// Voice chat between friends in the same room: peer-to-peer audio (WebRTC).
// The room's relay is only used to introduce the players to each other ("signalling");
// the sound itself goes directly between phones. Hold-to-talk keeps it quiet otherwise.
import { net, sendEvent } from './net.js';

const ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },     // reachable in mainland China
  { urls: 'stun:stun.qq.com:3478' },
];

export const voice = { on: false, stream: null, pcs: new Map(), talking: false, onChange: () => {} };

function audioFor(id) {
  let a = document.getElementById(`voice-${id}`);
  if (!a) {
    a = document.createElement('audio');
    a.id = `voice-${id}`;
    a.autoplay = true;
    a.playsInline = true;
    document.body.appendChild(a);
  }
  return a;
}

function closePeer(id) {
  const pc = voice.pcs.get(id);
  if (pc) pc.close();
  voice.pcs.delete(id);
  document.getElementById(`voice-${id}`)?.remove();
}

function peerConn(id) {
  let pc = voice.pcs.get(id);
  if (pc) return pc;
  pc = new RTCPeerConnection({ iceServers: ICE });
  voice.pcs.set(id, pc);
  for (const tr of voice.stream.getTracks()) pc.addTrack(tr, voice.stream);
  pc.onicecandidate = (e) => { if (e.candidate) sendEvent({ t: 'rtc', to: id, k: 'ice', d: e.candidate.toJSON() }); };
  pc.ontrack = (e) => { const a = audioFor(id); a.srcObject = e.streams[0]; a.play().catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (['failed', 'closed'].includes(pc.connectionState)) closePeer(id);
    voice.onChange();
  };
  return pc;
}

async function call(id) {
  const pc = peerConn(id);
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  sendEvent({ t: 'rtc', to: id, k: 'offer', d: pc.localDescription.toJSON() });
}

// messages from the room relay
export async function onVoiceEvent(m) {
  if (m.t === 'voice') {
    if (!voice.on) return;
    if (!m.on) { closePeer(m.id); voice.onChange(); return; }
    // the player with the smaller id starts the call so it only happens once
    if (net.id < m.id && !voice.pcs.has(m.id)) call(m.id);
    if (m.hello) sendEvent({ t: 'voice', on: true }); // answer so newcomers know about us
    return;
  }
  if (m.t !== 'rtc' || m.to !== net.id || !voice.on) return;
  const pc = peerConn(m.id);
  try {
    if (m.k === 'offer') {
      await pc.setRemoteDescription(m.d);
      const ans = await pc.createAnswer();
      await pc.setLocalDescription(ans);
      sendEvent({ t: 'rtc', to: m.id, k: 'answer', d: pc.localDescription.toJSON() });
    } else if (m.k === 'answer') await pc.setRemoteDescription(m.d);
    else if (m.k === 'ice') await pc.addIceCandidate(m.d);
  } catch { /* ignore stray signalling */ }
}

export async function startVoice() {
  if (voice.on) return true;
  try {
    voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch {
    return false;
  }
  setTalking(false);
  voice.on = true;
  sendEvent({ t: 'voice', on: true, hello: true });
  voice.onChange();
  return true;
}

export function stopVoice() {
  if (!voice.on) return;
  sendEvent({ t: 'voice', on: false });
  for (const id of [...voice.pcs.keys()]) closePeer(id);
  voice.stream?.getTracks().forEach((t) => t.stop());
  voice.stream = null;
  voice.on = false;
  voice.onChange();
}

// hold-to-talk: the microphone only sends sound while the button is held
export function setTalking(on) {
  voice.talking = on;
  voice.stream?.getAudioTracks().forEach((t) => { t.enabled = on; });
  if (on) sendEvent({ t: 'talk', on: true });
  voice.onChange();
}

export function connectedCount() {
  return [...voice.pcs.values()].filter((pc) => pc.connectionState === 'connected').length;
}
