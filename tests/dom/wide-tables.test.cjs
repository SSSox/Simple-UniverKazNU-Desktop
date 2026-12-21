const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Wide tables (tables.js): fitted to the column, zoomed in place by Ctrl+wheel, an "Expand" icon over the corner of a clearly
// shrunk one and a full-window view of the same node. jsdom has no layout: a table's width is its data-w, the column 400; each of the 4 borders
// (3 cells + 1) keeps 1 px at any zoom, so a fit is (400 − 4) / (width − 4).
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['univer-automation.js', 'page-common.js', 'tables.js', 'univer-layout.js', 'desktop.js'].map(read);
const shell = '<table class="wrappertable"><tr id="l1"><td class="header">Univer</td></tr>' +
  '<tr id="l4"><td>CONTENT</td></tr></table>';
const table = (id, width, extra = '') => `<table id="${id}" data-w="${width}"><tr><th>Место</th><th>Номинация</th><th>Критерий</th></tr>` +
  `<tr><td>I</td><td>Лидер</td><td>Сертификаты${extra}</td></tr></table>`;

function page(content, before = () => {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + shell.replace('CONTENT', content) + '</body></html>',
    { url: 'https://univer.kaznu.kz/student/nominations/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  // jsdom keeps no zoom: Chromium's style.zoom is mapped onto the declaration.
  Object.defineProperty(w.CSSStyleDeclaration.prototype, 'zoom', { configurable: true, get() { return this.getPropertyValue('--test-zoom'); }, set(v) { if (v === '' || v == null) this.removeProperty('--test-zoom'); else this.setProperty('--test-zoom', String(v)); } });
  w.HTMLElement.prototype.getClientRects = function () { return this.closest('[hidden]') ? [] : [{ width: 100, height: 30 }]; };
  const natural = node => +(node.querySelector('table[data-w]')?.dataset.w || 0);
  Object.defineProperty(w.HTMLElement.prototype, 'scrollWidth', { configurable: true, get() {
    const t = this.firstElementChild;
    return this.matches('.univer-app-table-scroll') && t ? natural(this) * (parseFloat(t.style.zoom) || 1) : 0;
  } });
  Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.matches('.univer-app-table-viewer-scroll') ? 1032 : 400; } });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return natural(this); } });
  w.scrollBy = () => {};
  w.jQuery = () => ({ bind() {} });
  before(w);
  scripts.forEach(script => w.eval(script));
  const apply = (on = true) => w.__univerDesktop.apply(on, false, 'ru');
  return { w, d, apply, box: id => d.getElementById(id).closest('.univer-app-table-scroll'), zoom: id => d.getElementById(id).style.zoom };
}
const wheel = (p, target, deltaY, ctrlKey = true) => {
  const event = new p.w.WheelEvent('wheel', { deltaY, ctrlKey, bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
  target.dispatchEvent(event); return event;
};

test('a wide table is drawn smaller to fit the column; only a clearly shrunk one gets the corner icon, only a far too wide one still scrolls', () => {
  const p = page(table('slight', 480) + table('wide', 800) + table('huge', 2000) + table('narrow', 300) + table('form', 800, '<input name="x">'));
  p.apply();
  assert.equal(p.zoom('slight'), '0.831'); assert.equal(p.zoom('wide'), '0.497'); assert.equal(p.zoom('huge'), '0.4');
  assert.equal(p.zoom('narrow'), ''); assert.equal(p.zoom('form'), '', 'a table with a field is never zoomed');
  const icon = id => p.box(id).previousElementSibling?.classList.contains('univer-app-table-tools') ? p.box(id).previousElementSibling.firstElementChild : null;
  assert.equal(icon('slight'), null); assert.equal(icon('narrow'), null); assert.equal(icon('form'), null);
  assert.equal(icon('wide').getAttribute('aria-label'), 'Развернуть таблицу');
  assert.equal(icon('wide').textContent, '', 'an icon, no words');
  assert.ok(icon('huge'));
  const hint = id => p.box(id).parentElement.querySelector(`.univer-app-scroll-hint + #${'x'}`) || [...p.d.querySelectorAll('.univer-app-scroll-hint')].find(h => h.nextElementSibling === p.box(id) || h.nextElementSibling?.nextElementSibling === p.box(id));
  assert.ok(!hint('wide') || hint('wide').hidden, 'a fitted table needs no swipe caption');
  assert.ok(hint('huge') && !hint('huge').hidden, 'past the smallest fit the table scrolls and says so');
  assert.ok(hint('form') && !hint('form').hidden);
  const button = icon('huge');
  p.apply(); p.w.__univerMobileV1.measure(); p.w.__univerMobileV1.measure();
  assert.equal(p.d.querySelectorAll('.univer-app-table-tools').length, 2, 'later passes keep one icon per table');
  assert.equal(icon('huge'), button, 'the same button: a click that a pass interrupts still lands');
  assert.ok(hint('huge') && !hint('huge').hidden, 'the swipe caption stays beside the icon row');
  assert.equal(p.zoom('wide'), '0.497');
  p.w.close();
});

test('Ctrl+wheel (a touchpad pinch) zooms a fitted table in place between its fit and 3×, and the chosen zoom outlives later passes', () => {
  const p = page(table('wide', 800) + table('narrow', 300));
  p.apply();
  const box = p.box('wide');
  assert.equal(wheel(p, box, 100, false).defaultPrevented, false, 'a plain wheel scrolls the page');
  assert.equal(wheel(p, p.box('narrow'), -100).defaultPrevented, false, 'a table that fits leaves Ctrl+wheel to the page zoom');
  assert.equal(wheel(p, box, 50).defaultPrevented, true);
  assert.equal(p.zoom('wide'), '0.497', 'never below the fit');
  for (let i = 0; i < 6; i++) wheel(p, box, -50);
  const zoomed = parseFloat(p.zoom('wide'));
  assert.ok(zoomed > 0.497, String(zoomed));
  p.w.__univerMobileV1.measure();
  assert.equal(parseFloat(p.zoom('wide')), zoomed, 'a pass keeps the zoom the student chose');
  for (let i = 0; i < 40; i++) wheel(p, box, -50);
  assert.equal(p.zoom('wide'), '3');
  p.w.close();
});

test('Expand moves the same table into a full-window view; Close and Escape bring it back fitted, focus on the icon', () => {
  const p = page(table('wide', 800));
  p.apply();
  const node = p.d.getElementById('wide'), box = p.box('wide');
  box.previousElementSibling.firstElementChild.click();
  const viewer = p.d.querySelector('.univer-app-table-viewer');
  assert.ok(viewer); assert.equal(viewer.getAttribute('role'), 'dialog');
  assert.ok(viewer.contains(node), 'the node itself moved, handlers and links kept');
  assert.equal(viewer.querySelector('.univer-app-table-viewer-level').textContent, '100%', '800 px fit into the window at full size');
  assert.ok(p.d.documentElement.classList.contains('univer-app-table-viewing'));
  viewer.querySelector('.univer-app-table-viewer-bigger').click();
  assert.equal(viewer.querySelector('.univer-app-table-viewer-level').textContent, '125%');
  viewer.querySelector('.univer-app-table-viewer-close').click();
  assert.equal(p.d.querySelector('.univer-app-table-viewer'), null);
  assert.equal(node.parentElement, box); assert.equal(p.zoom('wide'), '0.497');
  assert.equal(p.d.activeElement, box.previousElementSibling.firstElementChild);
  box.previousElementSibling.firstElementChild.click();
  p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(p.d.querySelector('.univer-app-table-viewer'), null);
  assert.equal(node.parentElement, box);
  p.w.close();
});

test('Original layout gives every table its own zoom back and removes the icons; an open view closes first', () => {
  const p = page(table('wide', 800).replace('data-w', 'style="--test-zoom: 1.1" data-w'));
  p.apply();
  assert.equal(p.zoom('wide'), '0.497', 'measured at the site\'s own zoom: 880 px fit into 400');
  p.box('wide').previousElementSibling.firstElementChild.click();
  p.apply(false);
  assert.equal(p.d.querySelector('.univer-app-table-viewer,.univer-app-table-tools,.univer-app-table-scroll'), null);
  const node = p.d.getElementById('wide');
  assert.equal(node.style.zoom, '1.1');
  assert.equal(node.parentElement.tagName, 'TD');
  p.w.close();
});

test('a double click on a fitted table opens the view (never on a link); the app hears when the pointer holds a table', () => {
  const sent = [];
  const p = page(table('wide', 800, ' <a href="/x">ссылка</a>') + table('narrow', 300), w => { w.__univerNative = m => sent.push(m); });
  p.apply();
  const box = p.box('wide'), over = target => target.dispatchEvent(new p.w.MouseEvent('pointerover', { bubbles: true }));
  over(p.box('narrow').querySelector('td'));
  assert.deepEqual(sent, [], 'a table that fits keeps the app zoom');
  over(box.querySelector('td'));
  assert.deepEqual(sent, ['univer-table-wheel:1']);
  box.dispatchEvent(new p.w.MouseEvent('pointerleave'));
  assert.deepEqual(sent, ['univer-table-wheel:1', 'univer-table-wheel:0']);
  // A Ctrl+wheel no table takes while the page holds the wheel: no page zoom, and the app gets the wheel back.
  over(box.querySelector('td'));
  assert.equal(wheel(p, p.d.body, -50).defaultPrevented, true);
  assert.equal(sent.at(-1), 'univer-table-wheel:0');
  box.querySelector('a').dispatchEvent(new p.w.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(p.d.querySelector('.univer-app-table-viewer'), null, 'a double click on a link is the link\'s');
  box.querySelector('td').dispatchEvent(new p.w.MouseEvent('dblclick', { bubbles: true }));
  assert.ok(p.d.querySelector('.univer-app-table-viewer'));
  assert.equal(sent.at(-1), 'univer-table-wheel:1', 'the whole view zooms the table');
  p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(sent.at(-1), 'univer-table-wheel:0');
  p.w.close();
});

test('the table flies into the view and back; its place keeps the page still, and it goes home when the flight ends', () => {
  const flights = [];
  const p = page(table('wide', 800), w => {
    w.Element.prototype.animate = function (frames, timing) { const a = { node: this, frames, timing, cancel() { this.cancelled = true; }, onfinish: null }; flights.push(a); return a; };
    w.matchMedia = () => ({ matches: false });
    w.HTMLElement.prototype.getBoundingClientRect = function () {
      return this.closest('.univer-app-table-viewer') ? { left: 16, top: 60, width: 800, height: 120, right: 816, bottom: 180 } : { left: 20, top: 300, width: 398, height: 60, right: 418, bottom: 360 };
    };
  });
  p.apply();
  const node = p.d.getElementById('wide'), box = p.box('wide');
  box.previousElementSibling.firstElementChild.click();
  const viewer = p.d.querySelector('.univer-app-table-viewer');
  assert.equal(flights.length, 3, 'table, backdrop and bar');
  assert.ok(flights[0].node.classList.contains('univer-app-table-viewer-stage'));
  assert.match(flights[0].frames[0].transform, /scale\(/, 'from the table\'s place on the page');
  assert.equal(flights[1].frames[0].backgroundColor, 'rgba(0,0,0,0)', 'the backdrop fades in');
  const home = box.querySelector('.univer-app-table-home');
  assert.ok(home, 'the place keeps its size while the table is away');
  flights[0].onfinish();
  assert.equal(viewer.querySelector('.univer-app-table-viewer-scroll').style.overflow, '', 'the view scrolls again after the flight');
  viewer.querySelector('.univer-app-table-viewer-close').click();
  assert.equal(flights.length, 6);
  assert.ok(viewer.isConnected, 'the view stays for the flight back');
  assert.equal(viewer.style.pointerEvents, 'none', 'and lets the page be clicked meanwhile');
  assert.equal(flights[3].frames[1].transform, flights[0].frames[0].transform, 'back to the table\'s place');
  flights[3].onfinish();
  assert.equal(viewer.isConnected, false);
  assert.equal(node.parentElement, box); assert.equal(box.querySelector('.univer-app-table-home'), null);
  // Without motion the view opens and closes at once.
  p.w.__univerMotion = false;
  box.previousElementSibling.firstElementChild.click();
  assert.equal(flights.length, 6);
  p.d.querySelector('.univer-app-table-viewer-close').click();
  assert.equal(p.d.querySelector('.univer-app-table-viewer'), null);
  p.w.close();
});
