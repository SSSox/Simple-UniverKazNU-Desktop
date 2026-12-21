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
