const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'Univer.Desktop', 'Assets', name), 'utf8');

// Бакалавр as the live page is built (seen 11 Dec 2026, synthetic student): the greeting row names the student, the
// four-cell rows pair a label with a value. #l4 is the page's row, its only cell is the content; overview.js draws the
// card at the top of that cell.
const greeting = name => '<tr><td></td><td><li>Здравствуйте ' + name + '. Вы находитесь на странице студента.</li></td><td></td></tr>';
const speciality = value => '<tr><td>Факультет:</td><td>Синтетический факультет</td><td>Специальность:</td><td>' + value + '</td></tr>';
const schedulePage = '<body><select id="weekSelect"><option value="/student/myschedule/2026/1/09.11.2026/15.11.2026/" selected>Неделя 15. 09.11.2026 - 15.11.2026</option></select>' +
  '<table class="schedule"><tr><th>Время</th><th>Пн</th></tr><tr><td>09:00 - 09:50</td><td><p>Политология(Лекция)</p></td></tr></table></body>';

function bachelor(rows, page, head) {
  const html = '<body><table><tr id="l4"><td class="center">' +
    (head || '<table class="mt"><tr><td>Группа</td></tr></table>') +
    '<table>' + rows + '</table></td></tr></table></body>';
  const dom = new JSDOM(html, {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, Real = w.Date;
  w.Date = class extends Real { constructor(...args) { super(...(args.length ? args : [2026, 10, 9, 8, 0])); } static now() { return new Real(2026, 10, 9, 8, 0).getTime(); } };
  w.fetch = async () => ({ok: true, status: 200, url: 'https://univer.kaznu.kz/student/myschedule/', text: async () => page || '<html><body></body></html>'});
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  w.__univerOverviewV1.apply('ru');
  return {w, card: w.document.querySelector('.univer-app-overview-card'), close: () => w.close()};
}
// The schedule read finishes after the test body; let it settle before the window closes.
const settle = p => new Promise(r => p.w.setTimeout(r, 80));

test('the student card takes the name from the greeting and the programme from the speciality row, above the day and grades', async () => {
  const p = bachelor(greeting('Синтетический Иван Иванович') + speciality('Синтетическая специальность 000'));
  try {
    assert.ok(p.card, 'card drawn');
    assert.equal(p.card.querySelector('.univer-app-overview-card-name').textContent, 'Синтетический Иван Иванович');
    assert.equal(p.card.querySelector('.univer-app-overview-card-programme').textContent, 'Синтетическая специальность 000');
    assert.equal(p.card.parentElement.firstElementChild, p.card, 'card is the first block of the page content');
    assert.ok(p.card.querySelector('.univer-app-overview-card-count'), 'classes-today line is present');
  } finally { await settle(p); p.close(); }
});

test('the card shows the site\'s week number once the schedule is read, and the classes count', async () => {
  const p = bachelor(greeting('Синтетический Иван Иванович'), schedulePage);
  try {
    await settle(p);
    assert.equal(p.card.querySelector('.univer-app-overview-card-week').textContent, 'Учебная неделя 15');
    assert.match(p.card.querySelector('.univer-app-overview-card-count').textContent, /^Пар сегодня: \d+$/);
  } finally { p.close(); }
});

test('a week list option without a number, or another week than today\'s, gives no week line', async () => {
  const other = schedulePage.replace('09.11.2026/15.11.2026', '16.11.2026/22.11.2026').replace('09.11.2026 - 15.11.2026', '16.11.2026 - 22.11.2026');
  const plain = schedulePage.replace('Неделя 15. ', '');
  for (const page of [other, plain]) {
    const p = bachelor(greeting('Синтетический Иван Иванович'), page);
    try {
      await settle(p);
      assert.equal(p.card.querySelector('.univer-app-overview-card-week').textContent, '');
    } finally { p.close(); }
  }
});

test('no greeting and no speciality row means no card, and nothing is invented', async () => {
  const p = bachelor('<tr><td>Телефон:</td><td>+7 000 000 00 00</td></tr>');
  try {
    assert.equal(p.card, null);
  } finally { await settle(p); p.close(); }
});

test('an overlong value is not read as a programme', async () => {
  const p = bachelor(speciality('А'.repeat(200)));
  try {
    assert.equal(p.card, null);
  } finally { await settle(p); p.close(); }
});

// The photo block, the same in every language of the site: the name is the direct <b> beside the <img>.
const photo = name => '<table class="mt"><tr><td class="ct"><img src="/p.jpg"><b>' + name + '</b><br><span>Группа</span></td></tr></table>';

test('the name is read from the bold text beside the photo, and the programme label works in ru, kk and en', async () => {
  const labels = {ru: 'Специальность:', kk: 'Мамандығы:', en: 'Speciality:'};
  for (const lang of Object.keys(labels)) {
    const rows = '<tr><td>' + labels[lang] + '</td><td>Программа ' + lang + '</td></tr>';
    const p = bachelor(rows, null, photo('Синтетический ' + lang));
    try {
      assert.equal(p.card.querySelector('.univer-app-overview-card-name').textContent, 'Синтетический ' + lang);
      assert.equal(p.card.querySelector('.univer-app-overview-card-programme').textContent, 'Программа ' + lang);
    } finally { await settle(p); p.close(); }
  }
});

test('a bold text without a photo beside it is not a name', async () => {
  const p = bachelor('<tr><td>Телефон:</td><td>+7</td></tr>', null, '<table class="mt"><tr><td class="ct"><b>Не имя</b></td></tr></table>');
  try { assert.equal(p.card, null); } finally { await settle(p); p.close(); }
});

// The live page nests its content in #l4 > td.center > table.inner > … > td.center, where shortcuts.js puts the sections
// bar. Drawn before that module marks the cell, the card still goes into the inner cell, so the bar can stand above it.
test('on the nested page the card goes into the inner content cell, not above the inner table', async () => {
  const head = '<table class="inner"><tr><td class="left"></td><td class="center"><table class="mt"><tr><td>Группа</td></tr></table>' +
    '<table>' + greeting('Синтетический Иван Иванович') + speciality('Синтетическая специальность 000') + '</table></td><td class="right"></td></tr></table>';
  const p = bachelor('', '', head);
  try {
    assert.ok(p.card, 'card drawn');
    const inner = p.w.document.querySelector('#l4>td.center>table.inner td.center');
    assert.equal(p.card.parentElement, inner, 'card is inside the inner cell');
    assert.equal(inner.firstElementChild, p.card, 'and first there until the sections bar comes');
  } finally { await settle(p); p.close(); }
});
