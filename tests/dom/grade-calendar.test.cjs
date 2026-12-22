const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');

// Grades by date over every course of the journal: a graded cell's date is the header above it (seen live on 10 Dec 2026),
// the year comes from the course heading's teaching range. Everything here is synthetic.
const matrix = (period, columns) => `<div class="inner"><table class="inner"><tr><th rowspan="2">${period}</th>` +
  columns.map(c => `<th>${c[0]}</th>`).join('') + '<th>Сумма</th></tr><tr>' + columns.map(c => `<td title="${c[1]}">${c[2]}</td>`).join('') + '<td>0</td></tr></table></div>';
const lesson = (name, tables) => `<tr><td class="lt"></td><td class="ts"><a class="lt" href="/student/attendance/show/1/2026/1">${name} - Преподаватель (Русский)</a></td><td class="rt"></td></tr><tr><td colspan="3">${tables}</td></tr>`;
const course = (name, range, lessons, totals) => `<tr><td class="ct">${name} ([РК1 + РК2 + Экз] (100)) ${range}</td></tr>` + lessons + `<tr><td class="ct"><b>РК1 (100): </b>${totals}</td></tr>`;
const journal = (courses) => '<table><tr id="l4"><td><table class="mt"><tr><td class="ct">Журнал посещений и успеваемости</td></tr>' + courses + '</table></td></tr></table>';
const AUTUMN = journal(
  course('История', '01.09.2026 - 12.12.2026',
    lesson('лекция', matrix('РК1 (100)', [['15.09', '', '']])) +
    lesson('семинар', matrix('РК1 (100)', [['19.10', 'семинар 2', '20'], ['23.10', 'семинар 9', '7'], ['30.10', 'семинар 3', 'н']])) +
    lesson('СРО/СРОП', matrix('РК2 (100)', [['05.11', 'СРО/СРОП 8', '19']])), '27') +
  course('Алгоритмы', '01.09.2026 - 12.12.2026',
    lesson('семинар', matrix('РК1 (100)', [['23.10', 'семинар 4', '9'], ['10.11', 'семинар 6', 'нб']])), '9'));

function page(html = AUTUMN, language = 'ru') {
  const dom = new JSDOM(html, {url: 'https://univer.kaznu.kz/student/attendance/full/2026/1', runScripts: 'outside-only'});
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', {value: 'complete', configurable: true});
  ['page-common.js', 'overview.js', 'attendance.js'].forEach(name => w.eval(read(name)));
  const apply = () => w.__univerAttendanceV1.apply(language);
  const $ = s => w.document.querySelector(s), all = s => Array.from(w.document.querySelectorAll(s));
  const open = () => $('.univer-app-calendar-toggle').click();
  return {w, d: w.document, apply, $, all, open};
}
const works = p => p.all('.univer-app-calendar-work').map(li => Array.from(li.querySelectorAll('b,span>span,.univer-app-calendar-score')).map(n => n.textContent).join(' '));

test('the calendar is folded with the term count, opens on the latest month and day with a list of that day across courses', () => {
  const p = page(); p.apply();
  const box = p.$('.univer-app-calendar');
  assert.equal(box.hidden, false);
  assert.equal(p.$('.univer-app-calendar-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(p.$('.univer-app-calendar-count').textContent, '4 оценки · 2 пропуска');
  assert.equal(p.$('.univer-app-calendar-body'), null);
  p.open();
  assert.equal(p.$('.univer-app-calendar-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(p.$('.univer-app-calendar-month').textContent, 'Ноябрь 2026');
  assert.deepEqual(p.all('button.univer-app-calendar-day').map(b => b.dataset.day), ['2026-11-05', '2026-11-10']);
  assert.equal(p.$('button[data-day="2026-11-10"]').getAttribute('aria-pressed'), 'true');
  assert.equal(p.$('.univer-app-calendar-date').textContent, '10 ноября');
  assert.deepEqual(works(p), ['Алгоритмы Семинар 6 Пропуск по уважительной причине']);
  // 1 November 2026 is a Sunday: six blank cells before it under Monday's header.
  assert.equal(p.all('.univer-app-calendar-gap').length, 6);
  p.w.close();
});

test('months step back and forward; a day in October lists both courses of that day', () => {
  const p = page(); p.apply(); p.open();
  assert.equal(p.$('button[data-move=next]').disabled, true, 'no later month with grades');
  p.$('button[data-move=prev]').click();
  assert.equal(p.$('.univer-app-calendar-month').textContent, 'Октябрь 2026');
  assert.equal(p.$('button[data-move=prev]').disabled, true, 'September has no grade: no earlier month');
  p.$('button[data-day="2026-10-23"]').focus(); p.$('button[data-day="2026-10-23"]').click();
  assert.deepEqual(works(p), ['Алгоритмы Семинар 4 9', 'История Семинар 9 7']);
  assert.equal(p.$('button[data-day="2026-10-23"]').getAttribute('aria-label'), '23 октября: 2 оценки');
  assert.equal(p.$('button[data-day="2026-10-30"]').getAttribute('aria-label'), '30 октября: 1 пропуск');
  assert.equal(p.d.activeElement, p.$('button[data-day="2026-10-23"]'), 'the pressed day keeps the focus after the redraw');
  // Arrow keys walk the days that have entries.
  p.$('button[data-day="2026-10-23"]').dispatchEvent(new p.w.KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
  assert.equal(p.$('button[data-day="2026-10-30"]').getAttribute('aria-pressed'), 'true');
  p.w.close();
});

test('a course that runs across New Year puts January dates into the next year; English and Kazakh read their words', () => {
  const spring = journal(course('Физика', '01.12.2026 - 20.01.2027', lesson('семинар', matrix('РК1 (100)', [['20.12', 'семинар 1', '8'], ['15.01', 'семинар 2', '10']])), '18'));
  const p = page(spring, 'en'); p.apply(); p.open();
  assert.equal(p.$('.univer-app-calendar-month').textContent, 'January 2027');
  assert.equal(p.$('.univer-app-calendar-count').textContent, '2 grades');
  assert.equal(p.$('.univer-app-calendar-date').textContent, '15 January');
  p.w.close();
  const kz = page(AUTUMN, 'kz'); kz.apply();
  assert.equal(kz.$('.univer-app-calendar-count').textContent, '4 баға · 2 рет қатыспады');
  kz.open(); assert.equal(kz.$('.univer-app-calendar-month').textContent, 'Қараша 2026');
  kz.w.close();
});

test('a journal without graded or absent cells shows no calendar; release removes it and forgets the opened state', () => {
  const empty = page(journal(course('История', '01.09.2026 - 12.12.2026', lesson('лекция', matrix('РК1 (100)', [['15.09', '', '']])), '0'))); empty.apply();
  assert.equal(empty.$('.univer-app-calendar').hidden, true);
  empty.w.close();
  const p = page(); p.apply(); p.open();
  p.w.__univerAttendanceV1.release();
  assert.equal(p.$('.univer-app-calendar'), null);
  p.apply();
  assert.equal(p.$('.univer-app-calendar-toggle').getAttribute('aria-expanded'), 'false');
  p.w.close();
});
