const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync('src/Univer.Desktop/Assets/assistant.js', 'utf8');
// The document script passes the app language as a closure variable; the late bootstrap passes none.
const run = (w, lang, dark) => w.eval('(function(){' + (lang ? 'var __univerLang=' + JSON.stringify(lang) + ';' : '') + (dark !== undefined ? 'var __univerDark=' + dark + ';' : '') + script + '})()');

function chat(lang, body, dark) {
  const dom = new JSDOM('<!doctype html><html class="embed"><head></head><body>' + body + '</body></html>', { url: 'https://aichatbot.kaznu.kz/student?embed=1', runScripts: 'outside-only', pretendToBeVisual: true });
  // In a test the window is its own parent: the «ready» note is recorded instead of posted to itself.
  dom.window.sent = []; dom.window.postMessage = (data, origin) => dom.window.sent.push([data, origin]);
  // Observers are let go before the window closes (jsdom reports a callback during close against a gone document).
  const Real = dom.window.MutationObserver, made = [];
  dom.window.MutationObserver = class extends Real { constructor(cb) { super(cb); made.push(this); } };
  dom.window.release = () => made.forEach((o) => o.disconnect());
  run(dom.window, lang, dark);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom.window;
}
const frameBody = '<div class="hero"><div class="brand"><span class="brand-subtitle">UNIVER бойынша студент көмекшісі · Помощник студента</span>' +
  '<button class="reset">Жаңа диалог / Новый диалог</button></div></div><div class="chat"><div class="message bot"><div class="bubble welcome">Сәлеметсіз бе!<br><br>Здравствуйте!</div></div>' +
  '<div class="message user"><div class="bubble">Жіберу</div></div></div><div class="composer"><textarea id="q" placeholder="Сұрағыңызды жазыңыз / Напишите вопрос..."></textarea><button class="send">Жіберу</button></div>';

test('in the assistant window every fixed label is in the app language; what the student wrote stays as written', async () => {
  for (const [lang, expect] of [['ru', ['Помощник студента', 'Новый диалог', 'Отправить', 'Напишите вопрос…', 'Здравствуйте!']], ['kz', ['UNIVER бойынша студент көмекшісі', 'Жаңа диалог', 'Жіберу', 'Сұрағыңызды жазыңыз…', 'Сәлеметсіз бе!']],
    ['en', ['Student assistant', 'New chat', 'Send', 'Ask a question…', 'Hello! I can help with UNIVER']]]) {
    const w = chat(lang, frameBody), d = w.document;
    assert.equal(d.querySelector('.brand-subtitle').textContent, expect[0]);
    assert.equal(d.querySelector('.reset').textContent, expect[1]);
    assert.equal(d.querySelector('.send').textContent, expect[2]);
    assert.equal(d.getElementById('q').getAttribute('placeholder'), expect[3]);
    assert.ok(d.querySelector('.welcome').textContent.startsWith(expect[4]), lang + ' welcome');
    assert.equal(d.querySelector('.message.user .bubble').textContent, 'Жіберу', 'the student\'s own words');
    assert.equal(JSON.stringify(w.sent), JSON.stringify([[{ univerAssistant: 'ready' }, 'https://univer.kaznu.kz']]), 'only «ready», only to Univer');
    assert.ok(d.querySelector('style[data-univer-assistant]'), 'the app\'s type and spacing');
    await new Promise((r) => w.setTimeout(r, 40)); w.release(); w.close();
  }
});

test('the script does nothing on another host or on the assistant\'s full page', async () => {
  for (const url of ['https://aichatbot.kaznu.kz/student', 'https://example.org/student?embed=1']) {
    const dom = new JSDOM('<!doctype html><html><head></head><body><button class="send">Жіберу</button></body></html>', { url, runScripts: 'outside-only' });
    run(dom.window, 'ru'); dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    assert.equal(dom.window.document.querySelector('.send').textContent, 'Жіберу');
    assert.equal(dom.window.document.querySelector('style'), null);
    await new Promise((r) => dom.window.setTimeout(r, 20)); dom.window.close();
  }
});

function site() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="l4"></div></body></html>', { url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; const timers = [];
  w.setTimeout = (fn) => { timers.push(fn); return timers.length; }; w.clearTimeout = () => {};
  run(w, 'ru');
  return { w, d: w.document, timers, state: () => w.document.querySelector('.univer-app-assistant-state') };
}
function openChat(p) {
  const frame = p.d.createElement('iframe'); frame.src = 'https://aichatbot.kaznu.kz/student?embed=1';
  frame.getBoundingClientRect = () => ({ left: 600, top: 200, width: 380, height: 520, right: 980, bottom: 720 });
  p.d.body.appendChild(frame); return frame;
}
const settle = (p) => new Promise((r) => setImmediate(r));

test('in the Univer page the assistant frame shows «loading», then «could not open» with a retry, never a blank sheet', async () => {
  const p = site();
  p.w.__univerAssistantV1.apply('ru');
  const frame = openChat(p); await settle(p);
  assert.equal(p.state().hidden, false); assert.match(p.state().textContent, /Помощник загружается/);
  assert.equal(p.state().style.left, '600px'); assert.equal(p.state().style.height, '520px');
  p.timers.forEach((fn) => fn());
  assert.match(p.state().textContent, /Не удалось открыть помощника/);
  assert.equal(p.state().querySelector('button').textContent, 'Повторить');
  // The language follows the app.
  p.w.__univerAssistantV1.apply('en'); assert.match(p.state().textContent, /Could not open the assistant/);
  frame.remove(); await settle(p); assert.equal(p.state(), null);
  p.w.__univerAssistantV1.release(); p.w.close();
});

test('the frame\'s «ready» from the assistant\'s own origin ends the state; a message from elsewhere does not', async () => {
  const p = site();
  p.w.__univerAssistantV1.apply('ru');
  const frame = openChat(p); await settle(p);
  p.w.dispatchEvent(new p.w.MessageEvent('message', { origin: 'https://evil.example', source: frame.contentWindow, data: { univerAssistant: 'ready' } }));
  assert.equal(p.state().hidden, false);
  p.w.dispatchEvent(new p.w.MessageEvent('message', { origin: 'https://aichatbot.kaznu.kz', source: frame.contentWindow, data: { univerAssistant: 'ready' } }));
  assert.equal(p.state().hidden, true);
  p.timers.forEach((fn) => fn()); assert.equal(p.state().hidden, true, 'no failure after the frame is up');
  p.w.__univerAssistantV1.release(); assert.equal(p.d.querySelector('.univer-app-assistant-state,style[data-univer-assistant]'), null);
  p.w.close();
});

test('the assistant window takes the app\'s dark palette when the app is dark, and a later run only switches it', async () => {
  const light = chat('ru', frameBody);
  assert.ok(!light.document.documentElement.classList.contains('univer-dark'), 'light by default (the extension passes no theme)');
  await new Promise((r) => light.setTimeout(r, 40)); light.release(); light.close();
  const w = chat('ru', frameBody, true), root = w.document.documentElement;
  assert.ok(root.classList.contains('univer-dark'));
  assert.match(w.document.querySelector('style[data-univer-assistant]').textContent, /html\.embed\.univer-dark \{[^}]*--a-bg:#15191e/);
  run(w, 'ru', false);
  assert.ok(!root.classList.contains('univer-dark'), 'the app turned light: the open window follows');
  assert.equal(w.document.querySelectorAll('style[data-univer-assistant]').length, 1, 'one style');
  assert.equal(w.sent.length, 1, 'no second «ready»');
  await new Promise((r) => w.setTimeout(r, 40)); w.release(); w.close();
});

// The site's window around the frame (#kc-root) with its own header and a plain × close control.
function shell(p) {
  const root = p.d.createElement('div'); root.id = 'kc-root';
  const header = p.d.createElement('div'); header.className = 'kc-head';
  const title = p.d.createElement('span'); title.textContent = 'KazNU AI Assistant';
  const close = p.d.createElement('button'); close.type = 'button'; close.className = 'kc-x'; close.textContent = '×';
  let closed = 0; close.addEventListener('click', () => { closed++; });
  header.append(title, close); root.appendChild(header); p.d.body.appendChild(root);
  return { root, header, close, closed: () => closed };
}
const pointer = (w, type, x, y) => { const e = new w.Event(type, { bubbles: true }); Object.assign(e, { clientX: x, clientY: y, pointerId: 1, button: 0 }); return e; };

test('the site\'s × becomes a plain round close control with its own icon and a localized name', async () => {
  const p = site();
  const s = shell(p);
  p.w.__univerAssistantV1.apply('ru');
  const frame = openChat(p); frame.remove(); s.root.appendChild(frame); await settle(p);
  assert.ok(s.close.classList.contains('univer-app-assistant-close'));
  assert.equal(s.close.textContent, '');
  assert.ok(s.close.querySelector('svg'), 'drawn with an icon, not a character');
  assert.equal(s.close.getAttribute('aria-label'), 'Закрыть');
  p.w.__univerAssistantV1.release();
  assert.equal(s.close.textContent, '×', 'the site\'s own control comes back on release');
  p.w.close();
});

test('a drag from the header closes the window through its own close control; a short drag springs back', async () => {
  const p = site();
  const s = shell(p);
  p.w.__univerAssistantV1.apply('ru');
  const frame = openChat(p); s.root.appendChild(frame); await settle(p);
  s.header.dispatchEvent(pointer(p.w, 'pointerdown', 100, 100));
  s.header.dispatchEvent(pointer(p.w, 'pointermove', 110, 120));
  s.header.dispatchEvent(pointer(p.w, 'pointerup', 110, 120));
  assert.equal(s.closed(), 0, 'a short drag does not close');
  assert.equal(s.root.style.transform, '', 'and the window is back in place');
  s.header.dispatchEvent(pointer(p.w, 'pointerdown', 100, 100));
  s.header.dispatchEvent(pointer(p.w, 'pointermove', 260, 110));
  s.header.dispatchEvent(pointer(p.w, 'pointerup', 260, 110));
  assert.equal(s.closed(), 1, 'a drag past 90 px sideways closes it');
  p.w.__univerAssistantV1.release(); p.w.close();
});

test('a press on the close control itself is not a drag', async () => {
  const p = site();
  const s = shell(p);
  p.w.__univerAssistantV1.apply('ru');
  const frame = openChat(p); s.root.appendChild(frame); await settle(p);
  s.close.dispatchEvent(pointer(p.w, 'pointerdown', 100, 100));
  s.close.dispatchEvent(pointer(p.w, 'pointermove', 100, 400));
  s.close.dispatchEvent(pointer(p.w, 'pointerup', 100, 400));
  assert.equal(s.root.style.transform, '');
  p.w.__univerAssistantV1.release(); p.w.close();
});
