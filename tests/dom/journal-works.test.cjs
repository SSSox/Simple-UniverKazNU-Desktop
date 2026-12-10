const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
// A row as it reads: its parts in order, one space between them.
const says = li => Array.from(li.querySelectorAll('*')).filter(node => !node.children.length).map(node => node.textContent.trim()).filter(Boolean).join(' ');

// The journal as seen live on 10 December 2026: a graded cell's only label is its title, "семинар 2" or "СРО/СРОП 8",
// the date is the header above it, and the student's printed syllabus names the same classes. Everything here is synthetic.
const MINE = '6B01234';
const site = html => '<table class="wrappertable"><tr id="l4"><td class="center">' + html + '</td></tr></table>';
const home = () => site('<table class="inner"><tr><td><li>Отделение: </li></td><td>русское</td><td><li>Специальность: </li></td><td>' + MINE + ' Синтетическая безопасность</td></tr></table>');
const courseList = () => site('<table class="mt"><tr><td class="tt"><div class="inner"><table class="inner"><tr><th></th><th>Дисциплина</th><th>Тип</th></tr>' +
  '<tr class="link" id="7001"><td></td><td>История</td><td>Обязательная</td></tr></table></div></td></tr></table>');
const coursePage = () => site('<div><h4>Силлабус</h4><a href="/student/interactive/syllabus/print/9001/2">История</a></div>');
const entry = (type, name, topic, score) => `<tr><td><div><div><div>${type}:</div><div><div>${name}</div></div></div><div><div><div><div>${topic}</div></div></div></div><div><div>${score}</div></div></div></td></tr>`;
const week = (n, rows) => `<tr><td class="it">${n}</td><td colspan="3"><table class="full-width"><tbody>${rows.join('')}</tbody></table></td></tr>`;
const syllabus = () => '<div id="content"><table class="students"><tbody><tr><td class="label">Академический год</td><td class="text">2026</td></tr>' +
  `<tr><td class="label">Образовательная программа</td><td class="text">Группа №: 1 (Образовательная программа: ${MINE} Синтетическая программа, Языковое отделение: русское);</td></tr></tbody></table>` +
  '<table class="students"><tbody>' + [
    week(2, [entry('лекция', 'лекция 2', 'Тема второй лекции', 0), entry('семинар', 'семинар 2', 'Источники по истории степи', 25)]),
    week(8, [entry('семинар', 'семинар 8', 'Разбор восьмой недели', 10), entry('СРО/СРОП', 'СРО/СРОП 8', 'Эссе о городах Великого шёлкового пути', 20),
      entry('СРО/СРОП', 'СРОП 4', 'Консультация по выполнению СРО', 0)])].join('') + '</tbody></table></div>';
const SITE = {'/student/bachelor/': home(), '/student/umkd/0/2026/1': courseList(), '/student/umkd/7001/2026/1': coursePage(), '/student/interactive/syllabus/print/9001/2': syllabus()};

const matrix = (id, period, columns) => `<div class="inner"><table class="inner" id="${id}"><tr><th rowspan="2" title="${period}">${period}</th>` +
  columns.map(c => `<th>${c[0]}</th>`).join('') + '<th></th><th>Сумма</th></tr><tr>' + columns.map(c => `<td title="${c[1]}">${c[2]}</td>`).join('') + '<td title=""></td><td>0</td></tr></table></div>';
const lesson = (id, name, tables) => `<tr><td class="lt"></td><td class="ts"><a class="lt" href="/student/attendance/show/1/2026/1">${name} - Преподаватель (Русский)</a></td><td class="rt"></td></tr><tr><td colspan="3">${tables}</td></tr>`;
const journal = '<table><tr id="l4"><td><table class="mt"><tr><td class="ct">Журнал посещений и успеваемости</td></tr>' +
  '<tr><td class="ct" id="course">История ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>' +
  lesson('lecture', 'лекция', matrix('lectures', 'РК1 (100)', [['15.09', '', '']])) +
  lesson('seminar', 'семинар', matrix('seminars', 'РК1 (100)', [['19.10', 'семинар 2', '20'], ['23.10', 'семинар 9', '7'], ['30.10', 'семинар 3', 'н']])) +
  lesson('sro', 'СРО/СРОП', matrix('sro', 'РК2 (100)', [['05.11', 'СРО/СРОП 8', '19']])) +
  '<tr><td class="ct"><b>РК1 (100): </b>27 <b>РК2 (100): </b>19</td></tr></table></td></tr></table>';

function page(options) {
  const o = Object.assign({mark: 'a1', fail: false, scripts: ['page-common.js', 'study-links.js', 'syllabus-tasks.js', 'attendance.js']}, options);
  const dom = new JSDOM(journal, {url: 'https://univer.kaznu.kz/student/attendance/full/2026/1', runScripts: 'outside-only'});
  const w = dom.window, requests = [];
  Object.defineProperty(w.document, 'readyState', {value: 'complete', configurable: true});
  if (o.mark) w.localStorage.setItem('univer.app.account.v1', o.mark);
  w.fetch = async address => {
    requests.push(address);
    const body = o.fail ? undefined : SITE[address];
    return body === undefined ? {ok: false, status: 404, url: 'https://univer.kaznu.kz' + address, text: async () => ''} : {ok: true, status: 200, url: 'https://univer.kaznu.kz' + address, text: async () => body};
  };
  o.scripts.forEach(name => w.eval(read(name)));
  const apply = () => { w.__univerStudyV1?.apply('ru'); w.__univerAttendanceV1.apply('ru'); };
  const settle = async () => { for (let i = 0; i < 200 && w.document.querySelector('.univer-app-work-note[data-state=pending]'); i++) await new Promise(resolve => setTimeout(resolve, 5)); };
  const rows = id => Array.from(w.document.getElementById(id).closest('td').querySelectorAll('li.univer-app-work')).map(says);
  const note = () => w.document.querySelector('.univer-app-work-note');
  return {w, d: w.document, requests, apply, settle, rows, note, close: () => w.close()};
}

test('a syllabus row matches the journal label by its name, a combined СРО/СРОП label by its week, and a consultation never', () => {
  const dom = new JSDOM('', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only'});
  dom.window.eval(read('page-common.js')); dom.window.eval(read('syllabus-tasks.js'));
  const {matchWork} = dom.window.__univerSyllabusV1;
  const rows = [{week: 2, kind: 'seminar', name: 'семинар 2', topic: 'Тема 2', score: 25}, {week: 4, kind: 'sro', name: 'СРО1', topic: 'Эссе', score: 10},
    {week: 8, kind: 'sro', name: '', topic: 'Проект', score: 20}, {week: 8, kind: 'srop', name: 'СРОП 4', topic: 'Консультация', score: 0}];
  assert.equal(matchWork(rows, 'Семинар  2').topic, 'Тема 2');
  assert.equal(matchWork(rows, 'СРО 1.').topic, 'Эссе', 'spaces and dots aside');
  assert.equal(matchWork(rows, 'СРО/СРОП 8').topic, 'Проект', 'the independent work of week 8');
  assert.equal(matchWork(rows, 'СРОП 4'), null, 'a consultation is not graded work');
  assert.equal(matchWork(rows, 'семинар 12'), null);
  assert.equal(matchWork(rows, 'семинар 20'), null);
  dom.window.close();
});

test('an open course lists each grade under its class type with the syllabus topic and maximum, and says where topics come from', async () => {
  const p = page(), original = p.d.querySelector('#l4').innerHTML;
  p.apply();
  assert.equal(p.note().textContent, 'Ищу темы в вашем силлабусе…');
  assert.deepEqual(p.rows('seminars'), ['19.10 семинар 2 20', '23.10 семинар 9 7'], 'the label stands alone until the syllabus is read; an absence is not a grade');
  await p.settle(); p.apply();
  assert.equal(p.note().dataset.state, 'ready');
  assert.equal(p.note().textContent, 'Темы взяты из вашего силлабуса по номеру занятия. В журнале их нет.');
  assert.deepEqual(p.rows('seminars'), ['19.10 семинар 2 Источники по истории степи 20 из 25', '23.10 семинар 9 в силлабусе нет такого занятия 7']);
  assert.deepEqual(p.rows('sro'), ['05.11 СРО/СРОП 8 Эссе о городах Великого шёлкового пути 19 из 20']);
  assert.deepEqual(p.rows('lectures'), [], 'a table without graded cells gets no list');
  assert.ok(p.requests.includes('/student/interactive/syllabus/print/9001/2'), 'the printed syllabus is read with GET');
  // The class-type filter hides the other types' lists with their tables.
  p.d.querySelector('[data-kind=seminar]').click();
  const shown = id => !p.d.getElementById(id).closest('td').querySelector('ul.univer-app-works')?.closest('[hidden]');
  assert.equal(shown('seminars'), true); assert.equal(shown('sro'), false);
  p.w.__univerAttendanceV1.release(); p.w.__univerStudyV1.release();
  assert.equal(p.d.querySelector('.univer-app-works'), null);
  assert.equal(p.d.querySelector('#l4').innerHTML, original, 'Original keeps the site\'s journal as it was');
  p.close();
});

test('in English the score reads "of", and without a syllabus the grades keep their labels with an honest note', async () => {
  const p = page({fail: true});
  p.w.__univerStudyV1.apply('en'); p.w.__univerAttendanceV1.apply('en');
  await p.settle(); p.w.__univerAttendanceV1.apply('en');
  assert.equal(p.note().textContent, 'No topics: your syllabus was not found.');
  assert.deepEqual(p.rows('seminars'), ['19.10 семинар 2 20', '23.10 семинар 9 7']);
  p.close();
  const q = page();
  q.w.__univerStudyV1.apply('en'); q.w.__univerAttendanceV1.apply('en');
  await q.settle(); q.w.__univerAttendanceV1.apply('en');
  assert.deepEqual(q.rows('sro'), ['05.11 СРО/СРОП 8 Эссе о городах Великого шёлкового пути 19 of 20']);
  q.close();
});

test('a page without the study links module (or the syllabus module) shows the grades and never waits', () => {
  const p = page({scripts: ['page-common.js', 'attendance.js']});
  p.w.__univerAttendanceV1.apply('ru');
  assert.equal(p.note().dataset.state, 'none');
  assert.deepEqual(p.rows('seminars'), ['19.10 семинар 2 20', '23.10 семинар 9 7']);
  assert.equal(p.requests.length, 0);
  p.close();
});

test('the home page lists the newest grades of the journal, newest first, with topics from the syllabus the journal found', async () => {
  // The journal page finds the syllabus and keeps it under the account mark; Бакалавр reads only what is kept.
  const j = page(); j.apply(); await j.settle(); j.apply();
  const kept = Object.fromEntries(Object.keys(j.w.localStorage).map(key => [key, j.w.localStorage.getItem(key)])); j.close();
  const dom = new JSDOM('<body><div id="l4"><table class="mt"><tr><td>x</td></tr></table></div></body>', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window;
  Object.entries(kept).forEach(([key, value]) => w.localStorage.setItem(key, value));
  w.fetch = async url => ({status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => url === '/student/attendance/full/' ? journal : '<html><body></body></html>'});
  ['page-common.js', 'syllabus-tasks.js', 'overview.js'].forEach(name => w.eval(read(name)));
  w.__univerOverviewV1.apply('ru');
  for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve));
  const items = Array.from(w.document.querySelectorAll('.univer-app-overview-recent-list>li')).map(says);
  assert.deepEqual(items, ['05.11 История СРО/СРОП 8 Эссе о городах Великого шёлкового пути 19 из 20', '23.10 История семинар 9 7', '19.10 История семинар 2 Источники по истории степи 20 из 25']);
  assert.equal(w.document.querySelector('.univer-app-overview-recent h2').textContent, 'Последние оценки');
  assert.match(w.document.querySelector('.univer-app-overview-recent').textContent, /Темы взяты из вашего силлабуса по номеру занятия\./);
  // What is kept for the next visit: labels and scores only, never a topic.
  const record = JSON.parse(w.localStorage.getItem('univer.desktop.overview.v1'));
  assert.deepEqual(record.recent.list.map(item => Object.keys(item).sort().join(',')), Array(3).fill('course,date,label,sort,token,value'));
  assert.equal(record.recent.list[0].sort, '20261105');
  w.close();
});
