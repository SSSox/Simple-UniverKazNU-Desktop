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

// The whole Бакалавр page as the site serves it on 22 Dec 2026: the GPA list, the journal's totals and the attestation, where
// a course whose exam has no mark yet stands with 0 and F.
const JOURNAL = '<body><div id="l4">' + [['Социология', '87', '50'], ['Психология', '90', '90'], ['Философия', '70', '60']].map(c =>
  '<div class="ct">' + c[0] + ' (лекция) 01.09.2026-20.12.2026</div><div class="ct"><b>РК1 (100): ' + c[1] + ' РК2 (100): ' + c[2] + '</b></div>').join('') + '</div></body>';
const sheet = rows => '<body><div id="l4"><table><tr><th>№</th><th>Дисциплина</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>Букв.</th></tr>' +
  rows.map((r, i) => '<tr><td>' + (i + 1) + '</td>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</table></div></body>';
const WAITING = sheet([['Социология', '87', '50', '65', '67', 'C+'], ['Психология', '90', '90', '0', '54', 'F'], ['Философия', '70', '60', '20', '47', 'F']]);
const GPA = '<table class="mt"><tr><td class="ct message"><ul><li>Переводной GPA = 1,46</li><li>Общий GPA = 1,46</li></ul></td></tr></table>';
const NOTE = '<table class="mt"><tr><td class="ct" id="hello"><img src="/i.png">Здравствуйте<br><b>Синтетический Иван</b>. Вы находитесь на главной странице вкладки "Бакалавр"<ul><li><a href="/files/manual.pdf">Руководство пользователя</a></li></ul></td></tr></table>';
async function home(attestation, lang = 'ru', head = GPA + NOTE) {
  const dom = new JSDOM('<body><table><tr id="l4"><td class="center">' + head + '</td></tr></table></body>', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, d = w.document;
  w.fetch = async url => ({ok: true, status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => /attestation/.test(url) ? attestation : /attendance/.test(url) ? JOURNAL : '<body></body>'});
  const gpa = d.createElement('div'); gpa.className = 'univer-app-gpa'; d.querySelector('table.mt').before(gpa);
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  w.__univerOverviewV1.apply(lang);
  await new Promise(r => w.setTimeout(r, 120));
  return {w, d, gpa, note: () => d.querySelector('.univer-app-overview-gpa-note'), close: () => w.close()};
}

test('under the GPA the page says how many exams have no mark yet, a failed exam is not one of them', async () => {
  const p = await home(WAITING);
  try {
    assert.equal(p.note().previousElementSibling, p.gpa);
    assert.match(p.note().textContent, /^У 1 предмета пока нет оценки за экзамен\..* GPA сейчас занижен\.$/);
    p.w.__univerOverviewV1.release();
    assert.equal(p.note(), null);
  } finally { p.close(); }
  const done = await home(WAITING.replace('<td>0</td><td>54</td><td>F</td>', '<td>80</td><td>86</td><td>A-</td>'));
  try { assert.equal(done.note(), null, 'every exam marked: nothing to explain'); } finally { done.close(); }
  const en = await home(WAITING, 'en');
  try { assert.match(en.note().textContent, /^1 course has no exam mark yet\./); } finally { en.close(); }
});

test('the note about the GPA comes back with the kept grades before the site answers', async () => {
  const p = await home(WAITING);
  try {
    p.w.__univerOverviewV1.release();
    p.w.localStorage.setItem('univer.app.account.v1', 'abc');
    p.w.__univerOverviewV1.apply('ru'); await new Promise(r => p.w.setTimeout(r, 120));
    assert.equal(JSON.parse(p.w.localStorage.getItem('univer.desktop.overview.v1')).grades.list.filter(c => c.waits).length, 1);
    p.w.__univerOverviewV1.release();
    p.w.fetch = () => new Promise(() => {});
    p.w.__univerOverviewV1.apply('ru');
    assert.ok(p.note(), 'drawn at once from the last visit');
  } finally { p.w.__univerOverviewV1.release(); await settle(p); p.close(); }
});

test('with the card in place the second greeting keeps only its manual link; Original gives the cell back', async () => {
  const p = await home(WAITING);
  try {
    const cell = p.d.querySelector('#hello');
    assert.equal(p.d.querySelector('.univer-app-overview-card-name').textContent, 'Синтетический Иван');
    assert.equal(cell.style.getPropertyValue('font-size'), '0px');
    assert.equal(cell.querySelector('b').style.display, 'none');
    assert.equal(cell.querySelector('ul').style.getPropertyValue('font-size'), '14px');
    p.w.__univerOverviewV1.release();
    assert.equal(p.d.querySelectorAll('#hello[style],#hello [style]').length, 0);
  } finally { p.close(); }
  const plain = await home(WAITING, 'ru', GPA + '<table class="mt"><tr><td class="ct" id="hello"><img src="/i.png"><b>Синтетический Иван</b></td></tr></table>');
  try { assert.equal(plain.d.querySelector('#hello').getAttribute('style'), null, 'no link in the cell: it is left as it is'); } finally { plain.close(); }
});
