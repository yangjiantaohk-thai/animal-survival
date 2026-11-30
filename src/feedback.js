// Feedback form: the player writes ideas and sends them to the developer (Dad).
// If FEEDBACK_URL is set (e.g. a Formspree form "https://formspree.io/f/xxxx"), feedback is
// sent there automatically and arrives by email. Otherwise it opens the phone's share sheet
// (WeChat etc.) or copies the text so it can be pasted into a chat.
import { t } from './i18n.js';

// Keep children's writing on their device until they deliberately share it
// with a parent. Set this only when a consent-aware first-party service exists.
export const FEEDBACK_URL = '';
const VERSION = '4.2';

const $ = (id) => document.getElementById(id);
let rating = '';
const tags = new Set();
let getContext = () => ({});
let onClose = () => {};

const TAGS = ['fbTooHard', 'fbTooEasy', 'fbBug', 'fbAnimal', 'fbWorld', 'fbLooks', 'fbSound', 'fbOther'];
const FACES = ['😍', '🙂', '😐', '🙁'];

export function setupFeedback(contextFn, closeFn) {
  getContext = contextFn;
  onClose = closeFn;
  $('fbSend').addEventListener('click', send);
  $('fbBack').addEventListener('click', () => onClose());
}

export function renderFeedback() {
  const faces = $('fbFaces');
  faces.innerHTML = '';
  for (const f of FACES) {
    const b = document.createElement('button');
    b.textContent = f;
    b.className = rating === f ? 'on' : '';
    b.addEventListener('click', () => { rating = f; renderFeedback(); });
    faces.appendChild(b);
  }
  const box = $('fbTags');
  box.innerHTML = '';
  for (const k of TAGS) {
    const b = document.createElement('button');
    b.textContent = t(k);
    b.className = tags.has(k) ? 'on' : '';
    b.addEventListener('click', () => { tags.has(k) ? tags.delete(k) : tags.add(k); renderFeedback(); });
    box.appendChild(b);
  }
  $('fbText').placeholder = t('fbPlaceholder');
  $('fbStatus').textContent = '';
}

function buildMessage() {
  const c = getContext();
  const text = $('fbText').value.trim();
  const lines = [
    `🐾 Animal for Survival – feedback (v${VERSION})`,
    rating ? `How fun: ${rating}` : '',
    tags.size ? `About: ${[...tags].map((k) => t(k)).join(', ')}` : '',
    '',
    text,
    '',
    `[${c.animal || '-'} · Lv ${c.level ?? '-'} · ${c.world || '-'} · coins ${c.coins ?? '-'} · ${c.device}]`,
  ];
  return { text, message: lines.filter((l, i) => l !== '' || i === 3 || i === 5).join('\n'), c };
}

async function send() {
  const { text, message, c } = buildMessage();
  if (!text && !rating && !tags.size) { $('fbStatus').textContent = t('fbEmpty'); return; }
  // keep a copy on the device
  const hist = JSON.parse(localStorage.getItem('as_feedback') || '[]');
  hist.push({ at: new Date().toISOString(), message });
  localStorage.setItem('as_feedback', JSON.stringify(hist.slice(-50)));

  if (FEEDBACK_URL) {
    try {
      const r = await fetch(FEEDBACK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ _subject: 'Animal for Survival feedback', message, rating, tags: [...tags].join(','), ...c }),
      });
      if (r.ok) return done(t('fbSent'));
    } catch { /* fall through to sharing */ }
  }
  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return done(t('fbShared'));
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(message);
    $('fbStatus').textContent = t('fbCopied');
  } catch {
    $('fbText').value = message;
    $('fbText').select();
    $('fbStatus').textContent = t('fbCopyManual');
  }
}

function done(msg) {
  $('fbText').value = '';
  rating = '';
  tags.clear();
  renderFeedback();
  $('fbStatus').textContent = msg;
}
