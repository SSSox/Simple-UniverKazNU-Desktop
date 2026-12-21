const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'Univer.Desktop', 'Assets', name), 'utf8');

// The «Успеваемость» card: one course heading with its totals cell. `totals` is the bold cell after the heading.
function card(totals) {
  const dom = new JSDOM('<body><div id="l4"><div class="ct">Социология (лекция) 01.09.2026-20.12.2026</div><div class="ct"><b>' + totals + '</b></div></div><ul id="out"></ul></body>',
    {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window;
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  const courses = w.__univerOverviewV1.courseScores(w.document);
  const body = w.document.createElement('div');
  w.__univerOverviewV1.renderGrades(body, courses);
  return {w, body, courses, chips: () => Array.from(body.querySelectorAll('.univer-app-overview-score')), close: () => w.close()};
}
const labels = p => p.chips().map(c => c.querySelector('.univer-app-overview-score-label').textContent);
const values = p => p.chips().map(c => c.querySelector('.univer-app-overview-score-value').textContent);

test('before the exam has a mark the card shows only РК1 and РК2', () => {
  const p = card('РК1 (100): 87 РК2 (100): 50 Экзамен (100): ');
  try {
    assert.deepEqual(labels(p), ['РК1', 'РК2']);
    assert.equal(p.body.querySelectorAll('.univer-app-overview-score-final').length, 0);
  } finally { p.close(); }
});

test('once the course has a final mark, one chip says it and the midterms and the exam stand under the name', () => {
  const p = card('РК1 (100): 87 РК2 (100): 50 Экзамен (100): 65 Итог (100): 72');
  try {
    assert.deepEqual(labels(p), ['Итог']);
    assert.deepEqual(values(p), ['72']);
    assert.equal(p.body.querySelector('.univer-app-overview-course-parts').textContent, 'РК1 87 · РК2 50 · Экзамен 65');
  } finally { p.close(); }
});

test('an exam mark in a cell of its own joins the course once, and a final mark without a value is not shown', () => {
  const dom = new JSDOM('<body><div id="l4"><div class="ct">Психология 01.09.2026-20.12.2026</div><div class="ct"><b>РК1 (100): 90 РК2 (100): 90</b></div><div class="ct"><b>Экзамен (100): 80</b></div><div class="ct"><b>Итог (100):</b></div></div></body>',
    {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only'});
  const w = dom.window;
  try {
    w.eval(read('page-common.js')); w.eval(read('overview.js'));
    const courses = w.__univerOverviewV1.courseScores(w.document);
    assert.deepEqual(Array.from(courses[0].scores, s => s.label), ['РК1', 'РК2', 'Экзамен', 'Итог']);
    const body = w.document.createElement('div');
    w.__univerOverviewV1.renderGrades(body, courses);
    assert.deepEqual(Array.from(body.querySelectorAll('.univer-app-overview-score-label')).map(n => n.textContent), ['РК1', 'РК2', 'Экзамен']);
  } finally { w.close(); }
});

test('the attestation page gives the exam, the site total and its letter, read by column headings', () => {
  const dom = new JSDOM('<body><div id="l4"><table><tr><th>№</th><th>Дисциплина</th><th>РК1</th><th>РК2</th><th>Экз.</th><th>Сумма</th><th>Букв.</th></tr>' +
    '<tr><td>1</td><td>Социология</td><td>87</td><td>50</td><td>65</td><td>67</td><td>C+</td></tr>' +
    '<tr><td>2</td><td>Психология</td><td>90</td><td>90</td><td>0</td><td>54</td><td>F</td></tr></table></div></body>',
    {url: 'https://univer.kaznu.kz/student/attestation/', runScripts: 'outside-only'});
  const w = dom.window;
  try {
    w.eval(read('page-common.js')); w.eval(read('overview.js'));
    const rows = w.__univerOverviewV1.attestationRows(w.document);
    assert.equal(rows.length, 2);
    assert.deepEqual([rows[0].exam, rows[0].total, rows[0].letter, rows[0].first, rows[0].second], [65, 67, 'C+', 87, 50]);
    assert.equal(rows[1].exam, 0);
  } finally { w.close(); }
});

test('a course graded in the attestation shows «Итог» with the letter; a course without an exam keeps its РК1 and РК2 chips', () => {
  const p = card('РК1 (100): 87 РК2 (100): 50');
  try {
    const courses = p.courses.concat([{name: 'Психология', token: 'психология', scores: [{label: 'РК1', max: '100', value: '90'}, {label: 'РК2', max: '100', value: '90'}]}]);
    courses[0].final = {exam: '65', total: '67', letter: 'C+'};
    p.w.__univerOverviewV1.renderGrades(p.body, courses);
    assert.equal(p.body.querySelector('.univer-app-overview-courses-head'), null);
    const rows = Array.from(p.body.querySelectorAll('.univer-app-overview-courses>li'));
    const texts = row => Array.from(row.querySelectorAll('.univer-app-overview-score'), n => n.querySelector('.univer-app-overview-score-label').textContent + ' ' + n.querySelector('.univer-app-overview-score-value').textContent);
    assert.deepEqual(texts(rows[0]), ['Итог 67']);
    assert.equal(rows[0].querySelector('.univer-app-overview-score-total .univer-app-overview-score-letter').textContent, 'C+');
    assert.match(rows[0].querySelector('.univer-app-overview-score-total').getAttribute('aria-label'), /C\+/);
    assert.equal(rows[0].querySelector('.univer-app-overview-course-parts').textContent, 'РК1 87 · РК2 50 · Экзамен 65');
    assert.deepEqual(texts(rows[1]), ['РК1 90', 'РК2 90']);
    assert.equal(rows[1].querySelector('.univer-app-overview-course-parts'), null);
  } finally { p.close(); }
});
