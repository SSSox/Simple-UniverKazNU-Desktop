const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'Univer.Desktop', 'Assets', name), 'utf8');

// Бакалавр's "today" panel on Monday, 9 November 2026 at 20:00 (every class is over), in Russian.
function panel() {
  const dom = new JSDOM('<body><div id="today"></div></body>', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, RealDate = w.Date;
  w.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [2026, 10, 9, 20, 0])); } static now() { return new RealDate(2026, 10, 9, 20, 0).getTime(); } };
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  return {w, body: w.document.getElementById('today'), close: () => w.close()};
}
// A class with its period as the site writes it ("Период: 01.09.2026 - 20.12.2026").
const lesson = (start, end, name, period) => ({start: start * 60, end: end * 60, parts: {name, type: 'Лекция', kind: 'lecture', room: '305', faculty: '', teacher: '', rest: [], period: period || ''}});
const exam = (day, subject, place) => ({at: new Date(2026, 10, day, 10, 0), subject, place});
const text = body => body.textContent.replace(/\s+/g, ' ');

test('a class whose period ended before today is not shown, even when it is today\'s', () => {
  const p = panel();
  try {
    p.w.__univerOverviewV1.renderToday(p.body, [lesson(9, 10, 'Политология', 'Период: 01.09.2026 - 20.10.2026')], null, []);
    assert.doesNotMatch(text(p.body), /Политология/);
    assert.match(text(p.body), /Пар нет до следующего семестра/);
  } finally { p.close(); }
});

test('a class in a period that has not ended yet is still shown', () => {
  const p = panel();
  try {
    p.w.__univerOverviewV1.renderToday(p.body, [lesson(21, 22, 'Политология', 'Период: 01.09.2026 - 20.12.2026')], null, []);
    assert.match(text(p.body), /Политология/);
  } finally { p.close(); }
});

test('once the classes are over, the exams and consultations still to come are shown instead of the classes', () => {
  const p = panel();
  try {
    p.w.__univerOverviewV1.renderToday(p.body, [lesson(9, 10, 'Политология', 'Период: 01.09.2026 - 20.10.2026')], null, [exam(12, 'Экзамен по истории', 'ауд. 210'), exam(14, 'Консультация по социологии', '')]);
    const t = text(p.body);
    assert.match(t, /Экзамены и консультации/);
    assert.match(t, /Экзамен по истории/);
    assert.match(t, /Консультация по социологии/);
    assert.doesNotMatch(t, /Пар нет до следующего семестра/);
    assert.doesNotMatch(t, /Политология/);
  } finally { p.close(); }
});

test('with no classes, exams or consultations left the panel says there are no classes until the next semester', () => {
  const p = panel();
  try {
    p.w.__univerOverviewV1.renderToday(p.body, [], null, []);
    assert.match(text(p.body), /Пар нет до следующего семестра/);
    assert.equal(p.body.querySelectorAll('ol').length, 0);
  } finally { p.close(); }
});

// The schedule page of the week: a table with one class at 09:00–10:00 whose period has ended.
function schedulePage(period) {
  const dom = new JSDOM('<body><div id="wrap"><table class="schedule"><tr><th></th><th>Пн</th></tr>' +
    '<tr><td>09:00 10:00</td><td><div class="groups"><div><p>Политология (Лекция)</p><p>' + period + '</p><p>ауд. 305</p></div></div></td></tr></table></div></body>',
  {url: 'https://univer.kaznu.kz/student/myschedule/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, RealDate = w.Date;
  w.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [2026, 10, 9, 8, 0])); } static now() { return new RealDate(2026, 10, 9, 8, 0).getTime(); } };
  w.fetch = () => Promise.reject(new Error('offline'));
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  w.__univerOverviewV1.apply('ru');
  return w;
}
const settle = w => new Promise(r => w.setTimeout(r, 30));

test('the schedule page of a week whose periods have ended says so above its table, and leaves the table alone', async () => {
  const w = schedulePage('Период: 01.09.2026 - 20.10.2026');
  try {
    await settle(w);
    const note = w.document.querySelector('.univer-app-schedule-ended');
    assert.ok(note, 'a note is shown');
    assert.match(note.textContent, /Пар нет до следующего семестра/);
    assert.equal(note.nextElementSibling.className, 'schedule', 'the note stands right above the site\'s table');
    assert.equal(w.document.querySelectorAll('table.schedule .groups > div').length, 1, 'the table keeps its class');
  } finally { w.close(); }
});

test('a schedule week with a period still running gets no note', async () => {
  const w = schedulePage('Период: 01.09.2026 - 20.12.2026');
  try {
    await settle(w);
    assert.equal(w.document.querySelector('.univer-app-schedule-ended'), null);
  } finally { w.close(); }
});

// The live site writes the period without a year («Период с 01.09 по 12.12», seen on 22 Dec 2026).
test('a period without a year is the one nearest to today', () => {
  const p = panel(), at = (y, m, d) => new p.w.Date(y, m - 1, d), day = ms => { const d = new Date(ms); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };
  const period = (text, now) => { const found = p.w.__univerCommonV1.period(text, now); return found && day(found.start) + ' ' + day(found.end); };
  try {
    assert.equal(period('Период с 01.09 по 12.12', at(2026, 12, 22)), '2026-9-1 2026-12-12');
    assert.equal(period('Период с 01.09 по 12.12', at(2027, 1, 15)), '2026-9-1 2026-12-12');
    assert.equal(period('Период с 01.09 по 12.12', at(2026, 8, 25)), '2026-9-1 2026-12-12');
    assert.equal(period('Период с 20.01 по 10.05', at(2026, 12, 22)), '2027-1-20 2027-5-10');
    assert.equal(period('Период с 01.12 по 15.01', at(2027, 1, 3)), '2026-12-1 2027-1-15');
    assert.equal(period('Период с 01.12 по 15.01', at(2026, 12, 3)), '2026-12-1 2027-1-15');
    assert.equal(period('Период: 01.09.2026 - 20.12.2026', at(2030, 1, 1)), '2026-9-1 2026-12-20');
    assert.equal(period('', at(2026, 12, 22)), null);
    assert.equal(period('Период с 01.09', at(2026, 12, 22)), null);
  } finally { p.close(); }
});

test('a class whose period ended is not shown when the site leaves the year out', () => {
  const p = panel();
  try {
    p.w.__univerOverviewV1.renderToday(p.body, [lesson(21, 22, 'Политология', 'Период с 01.09 по 20.10')], null, []);
    assert.doesNotMatch(text(p.body), /Политология/);
    assert.match(text(p.body), /Пар нет до следующего семестра/);
  } finally { p.close(); }
});

// Бакалавр after the term: the site answers with week 1 («Неделя 01»), whose Monday is not today's Monday.
async function home(now, period, {selected = 0} = {}) {
  const weeks = [['31.08.2026', '06.09.2026', '01'], ['07.09.2026', '13.09.2026', '02'], ['07.12.2026', '13.12.2026', '15']];
  const table = '<table class="schedule"><tr><th></th><th>Пн</th><th>Вт</th><th>Ср</th><th>Чт</th><th>Пт</th><th>Сб</th></tr>' +
    '<tr><td>09:00 10:00</td>' + ('<td><div class="groups"><div><p>Политология(лекция)</p><p>' + period + '</p></div></div></td>').repeat(6) + '</tr></table>';
  const schedule = '<body><select id="weekSelect">' + weeks.map((w, i) => `<option value="/student/myschedule/2026/1/${w[0]}/${w[1]}"${i === selected ? ' selected' : ''}>Неделя ${w[2]}. ${w[0]} - ${w[1]}</option>`).join('') + '</select>' + table + '</body>';
  const dom = new JSDOM('<body><table><tr id="l4"><td class="center"><table class="mt"><tr class="mid"><td class="ct"><img src="x"><b>Студент Тестовый</b></td></tr></table></td></tr></table></body>',
    {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, RealDate = w.Date, asked = [];
  w.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : now)); } static now() { return new RealDate(...now).getTime(); } };
  w.matchMedia = () => ({matches: false, addEventListener() {}});
  w.fetch = async url => { asked.push(String(url)); const at = 'https://univer.kaznu.kz' + String(url).replace('https://univer.kaznu.kz', ''); return {ok: true, status: 200, url: at, text: async () => /myschedule/.test(at) ? schedule : '<body></body>'}; };
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  w.__univerOverviewV1.apply('ru');
  await new Promise(r => w.setTimeout(r, 120));
  return {w, asked, close: () => w.close()};
}

test('after the term the home page counts no classes, though the site still lists week 1', async () => {
  const p = await home([2026, 11, 22, 7, 30], 'Период с 01.09 по 12.12');
  try {
    const card = p.w.document.querySelector('.univer-app-overview-card-count'), today = p.w.document.querySelector('.univer-app-overview-today');
    assert.equal(card.textContent, '', 'a zero says nothing');
    assert.match(text(today), /Пар нет до следующего семестра/);
    assert.doesNotMatch(text(today), /Политология|Следующая пара/);
    assert.deepEqual(p.asked.filter(u => /myschedule\/\d/.test(u)), [], 'no past week is read');
  } finally { p.close(); }
});

test('before the term the home page names the first classes with their own day', async () => {
  const p = await home([2026, 7, 26, 7, 30], 'Период с 01.09 по 12.12');
  try {
    const today = text(p.w.document.querySelector('.univer-app-overview-today'));
    assert.equal(p.w.document.querySelector('.univer-app-overview-card-count').textContent, '');
    // 31 August is a Monday outside the period: the first class is on Tuesday, 1 September.
    assert.match(today, /Ближайшие пары · Вторник, 1 сентября/);
  } finally { p.close(); }
});
