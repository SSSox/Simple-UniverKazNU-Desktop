const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// The study plan and the academic calendar, shaped like the live pages of 22 Dec 2026; courses and dates are made up.
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'page-polish.js', 'plan-pages.js', 'univer-layout.js', 'desktop.js'].map(read);
const panel = (title, body) => `<table class="mt"><tbody><tr class="top"><td class="lt"></td><td class="ct">${title}</td><td class="rt"></td></tr>${body.map(b => `<tr class="mid"><td class="lt"></td><td class="${b[0]}">${b[1]}</td><td class="rt"></td></tr>`).join('')}</tbody></table>`;
const pairs = list => '<table class="xp"><tbody>' + list.map(row => '<tr>' + row.map(([a, b]) => `<td><li>${a}:</li></td><td>${b}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
const HEAD = ['РУП', 'Дисциплины', 'Цикл', 'Крд.', 'лек.', 'сем.', 'лаб.', 'Спец.', 'Тип контроля', 'Язык. гр.'];
const courses = rows => '<div class="inner"><table class="inner"><tbody><tr>' + HEAD.map(h => `<th>${h}</th>`).join('') + '</tr>' +
  rows.map(r => typeof r === 'string' ? `<tr><td colspan="10">${r}</td></tr>` : '<tr class="link">' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>';
const EXAM = '[РК1 + РК2 + Экз] (100)';
const PLAN = (stats = [['Базовые дисциплины', '0'], ['Вузовский компонент', '0'], ['Количество семестров', '8']]) =>
  panel('Учебный план', [['ct', pairs([[['Форма обучения', 'очная'], ['Количество семестров', '8']]])], ['ct', pairs([stats])]]) +
  panel(' 1 Семестр ', [['tt', courses(['ООД.Обязательный компонентМ-1:Модуль развития', [' - ', 'Социология', ' О', '2', '1,50', '0,50', '0,00', '-', EXAM, '-'],
    ['-', 'История Казахстана', 'О', '5', '1,70', '3,30', '0,00', '-', '[РК1+РК2+ ГЭК] (100)', '-']])]]) +
  panel(' 2 Семестр ', [['tt', courses(['Практика', ['<a href="/student/practik/1/">[П]</a>', 'Учебная практика', 'Б', '2', '0,00', '0,00', '2,00', '-', 'Отчёт', '-']])]]);
const term = (n, dates) => `<a name="sem_${n}"></a>` + panel(`<a href="#sem_${n}">${n} Семестр</a>&nbsp;<a href="#acalendar_top">К описанию учебного плана</a>`,
  [['tt', '<div class="inner"><table class="inner"><tbody><tr><th>Период</th><th>Недель</th><th>От</th><th>до</th><th>&nbsp;</th></tr>' + dates.map(d => '<tr>' + d.map(c => `<td>${c}</td>`).join('') + '<td></td></tr>').join('') + '</tbody></table></div>']]);
const DATES = [['Теоретическое обучение', '15', '01.09.2026', '12.12.2026'], ['Каникулы', '2', '01.01.2027', '10.01.2027']];
const CALENDAR = (filled = [1, 2]) => '<a name="acalendar_top"></a>' + panel('Академический календарь', [['ct', '<table class="xp"><tbody><tr><td><li>Форма обучения:</li></td><td>очная</td><td><ul>' +
  [1, 2, 3, 4, 5].map(n => `<li><a href="#sem_${n}"># Семестр ${n}</a></li>`).join('') + '</ul></td></tr></tbody></table>']]) + [1, 2, 3, 4, 5].map(n => term(n, filled.includes(n) ? DATES : [])).join('');

function page(body, path, today) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><table class="wrappertable"><tr id="l1"><td></td></tr><tr id="l2"><td></td></tr><tr id="l3"><td></td></tr><tr id="l4"><td><table class="inner"><tr><td class="left"></td><td class="center">' +
    body + '</td></tr></table></td></tr><tr id="l5"><td></td></tr></table></body></html>', { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window, d = w.document;
  if (today) { const Real = w.Date; w.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(today); } }; }
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.jQuery = () => ({ bind() {} }); w.__univerNative = () => {};
  w.CSS = { supports: () => true };
  const source = d.querySelector('#l4').textContent;
  scripts.forEach(script => w.eval(script));
  return { w, d, source, all: s => Array.from(d.querySelectorAll(s)), apply: (on = true, lang = 'ru') => w.__univerDesktop.apply(on, false, lang) };
}
const said = (cells) => Array.from(cells).filter(c => c.getAttribute('data-univer-plan') !== 'off').map(c => c.getAttribute('data-univer-plan-text') || c.textContent.trim());

test('the plan says its columns, cycles, hours and exams in words and drops the columns nobody fills', () => {
  const p = page(PLAN(), '/student/educplan/'); p.apply();
  const [first, second] = p.all('table.inner').filter(t => t.rows[0].cells.length === 10);
  assert.deepEqual(said(first.rows[0].cells), ['Дисциплина', 'Цикл', 'Кредиты', 'Лекции', 'Семинары', 'Лаб.', 'Форма контроля']);
  assert.ok([first, second].every(t => t.getAttribute('data-univer-plan') === 'table'), 'a narrow window keeps the plan a table');
  assert.deepEqual(said(first.rows[1].cells), ['Общеобразовательные дисциплины. Обязательный компонент М-1: Модуль развития']);
  assert.deepEqual(said(first.rows[2].cells), ['Социология', 'Общий', '2', '1,5', '0,5', '–', 'Экзамен']);
  assert.deepEqual(said(first.rows[3].cells), ['История Казахстана', 'Общий', '5', '1,7', '3,3', '–', 'Гос. экзамен']);
  assert.deepEqual(said(second.rows[2].cells), ['[П]', 'Учебная практика', 'Базовый', '2', '–', '–', '2', 'Отчёт'], 'the practice link keeps its column; an unknown assessment stays as written');
  assert.equal(first.rows[2].cells[8].textContent, EXAM, 'the site text is not changed');
  p.w.close();
});

test('zero totals and figures already said above are left out; a filled total stays', () => {
  const p = page(PLAN(), '/student/educplan/'); p.apply();
  const stats = p.d.querySelector('.up-stats'); assert.ok(stats, 'the polish draws the totals');
  assert.equal(stats.closest('tr').getAttribute('data-univer-plan'), 'off');
  p.w.close();
  const some = page(PLAN([['Базовые дисциплины', '12'], ['Вузовский компонент', '0'], ['Количество семестров', '8']]), '/student/educplan/'); some.apply();
  const box = some.d.querySelector('.up-stats');
  assert.equal(box.closest('tr').hasAttribute('data-univer-plan'), false);
  assert.deepEqual(Array.from(box.children).filter(f => !f.hasAttribute('data-univer-plan')).map(f => f.querySelector('.up-fact-label').textContent), ['Базовые дисциплины']);
  some.w.close();
});

test('links lead to each semester; a second pass writes nothing; the language changes the words; Original takes all back', () => {
  const p = page(PLAN(), '/student/educplan/'); p.apply();
  const links = p.all('.univer-app-plan-nav a');
  assert.deepEqual(links.map(a => a.textContent), ['1 семестр', '2 семестр']);
  links.forEach(a => assert.match(p.d.querySelector(a.getAttribute('href')).nextElementSibling.textContent, new RegExp('^\\s*' + a.textContent[0] + ' Семестр')));
  p.apply(); const before = p.d.querySelector('#l4').innerHTML; p.apply();
  assert.equal(p.d.querySelector('#l4').innerHTML, before);
  p.apply(true, 'kz');
  assert.equal(p.d.querySelector('.univer-app-plan-nav').getAttribute('aria-label'), 'Семестрлер');
  assert.ok(p.all('[data-univer-plan-text="Емтихан"]').length);
  p.apply(true, 'en');
  assert.deepEqual(p.all('.univer-app-plan-nav a').map(a => a.textContent), ['Semester 1', 'Semester 2']);
  assert.ok(p.all('[data-univer-plan-text="State exam"]').length && p.all('[data-univer-plan-text="1.5"]').length);
  p.apply(false);
  assert.equal(p.all('[data-univer-plan],[data-univer-plan-text],[data-univer-plan-field],.univer-app-plan-nav,.univer-app-plan-anchor,#univer-plan-style').length, 0);
  p.w.close();
});

test('a plan table of another width is left as the site drew it', () => {
  const p = page(PLAN().replaceAll('<th>РУП</th>', '').replaceAll('<td>-</td></tr>', '</tr>'), '/student/educplan/'); p.apply();
  assert.equal(p.all('[data-univer-plan-text],.univer-app-plan-nav').length, 0);
  p.w.close();
});

test('the calendar shows the semesters with dates and names the ones without', () => {
  const p = page(CALENDAR(), '/student/academcalendar/'); p.apply();
  const off = p.all('[data-univer-plan=off]');
  assert.equal(off.filter(n => n.matches('table.mt')).length, 3);
  assert.deepEqual(off.filter(n => n.matches('a') && n.closest('.univer-app-semester-nav')).map(a => a.getAttribute('href')), ['#sem_3', '#sem_4', '#sem_5']);
  const note = p.d.querySelector('.univer-app-plan-note');
  assert.equal(note.textContent, 'Семестры 3–5: дат пока нет');
  assert.match(note.previousElementSibling.textContent, /2 Семестр/);
  p.apply(true, 'en'); assert.equal(p.d.querySelector('.univer-app-plan-note').textContent, 'Semesters 3–5: no dates yet');
  p.apply(true, 'kz'); assert.equal(p.d.querySelector('.univer-app-plan-note').textContent, '3–5-семестр: күндері әлі белгіленбеген');
  p.apply(false);
  assert.equal(p.all('[data-univer-plan],.univer-app-plan-note').length, 0);
  p.w.close();
  // The English site prints dates with slashes elsewhere: the calendar reads them too.
  const words = html => { const q = page(html, '/student/academcalendar/'); q.apply(); const out = q.all('table.inner td[data-univer-plan-text]').map(c => c.getAttribute('data-univer-plan-text')); q.w.close(); return out; };
  assert.deepEqual(words(CALENDAR().replace(/(\d\d)\.(\d\d)\.(\d{4})/g, '$1/$2/$3')), words(CALENDAR())); assert.ok(words(CALENDAR()).length > 3);
});

// What a calendar with nothing to hide keeps: every semester and its tab (the jump back to the tabs is always out).
const HIDDEN = 'table.mt[data-univer-plan],.univer-app-semester-nav a[data-univer-plan],.univer-app-plan-note';
const YEAR = [['Период', '18', '01.09.2026', '31.12.2026'], ['Теоретическое обучение', '15', '01.09.2026', '12.12.2026'], ['Экзаменационная сессия (100)', '3', '14.12.2026', '31.12.2026'],
  ['Государственные экзамены', '3', '14.12.2026', '31.12.2026'], ['Каникулы', '2', '01.01.2027', '10.01.2027']];
const year = today => page(CALENDAR([1, 2, 3, 4, 5]).replace(/<tr><td>Теоретическое обучение.*?<\/table>/, YEAR.map(d => '<tr>' + d.map(c => `<td>${c}</td>`).join('') + '<td></td></tr>').join('') + '</tbody></table>'), '/student/academcalendar/', today);

test('the calendar starts with today: what is on, until when, and what comes next', () => {
  const p = year(new Date(2026, 11, 22, 9)); p.apply();
  const lines = () => Array.from(p.d.querySelectorAll('.univer-app-plan-now p')).map(n => n.textContent);
  assert.deepEqual(lines(), ['Сейчас: Экзаменационная сессия до 31 декабря', 'Дальше: Каникулы с 1 января 2027'], 'the state exams of the same days give way to the session, «(100)» is not a name');
  assert.equal(p.d.querySelector('.univer-app-plan-now').compareDocumentPosition(p.d.querySelector('table.mt')) & 4, 4, 'before the first panel');
  const first = p.all('table.mt').find(t => /^\s*1 Семестр/.test(t.textContent)).querySelector('table.inner').rows;
  assert.equal(first[1].cells[0].getAttribute('data-univer-plan-name'), 'Весь семестр');
  assert.deepEqual([first[1].cells[2], first[1].cells[3]].map(c => c.getAttribute('data-univer-plan-text')), ['1 сентября', '31 декабря']);
  p.apply(true, 'kz'); assert.equal(lines().length, 2); assert.ok(!lines().some(l => /Сейчас|Дальше|декабря/.test(l)));
  p.apply(true, 'en'); assert.ok(!lines().some(l => /Сейчас|Дальше|декабря/.test(l)));
  p.apply(false); assert.equal(p.all('.univer-app-plan-now').length, 0); p.w.close();
  const late = year(new Date(2030, 0, 1)); late.apply(); assert.equal(late.all('.univer-app-plan-now').length, 0, 'nothing on and nothing ahead: no panel'); late.w.close();
});

test('a semester is headed as its tab says and drops the jump back to the tabs; Original keeps both', () => {
  const p = page(CALENDAR(), '/student/academcalendar/'); p.apply();
  const head = p.all('table.mt').find(t => /^\s*1 Семестр/.test(t.textContent)).querySelector('tr.top td.ct');
  const [own, back] = head.querySelectorAll('a');
  assert.equal(own.getAttribute('data-univer-plan-text'), '1 семестр'); assert.equal(own.textContent, '1 Семестр'); assert.equal(back.getAttribute('data-univer-plan'), 'off');
  p.apply(false); assert.equal(back.hasAttribute('data-univer-plan'), false); assert.equal(own.hasAttribute('data-univer-plan-text'), false); p.w.close();
});

test('a calendar with every date, with none or with a gap in the middle hides nothing that has dates', () => {
  const full = page(CALENDAR([1, 2, 3, 4, 5]), '/student/academcalendar/'); full.apply();
  assert.equal(full.all(HIDDEN).length, 0); full.w.close();
  const none = page(CALENDAR([]), '/student/academcalendar/'); none.apply();
  assert.equal(none.all(HIDDEN).length, 0, 'nothing to keep in view: the page stays whole'); none.w.close();
  const gap = page(CALENDAR([1, 4]), '/student/academcalendar/'); gap.apply();
  assert.equal(gap.d.querySelector('.univer-app-plan-note').textContent, 'Семестр 5: дат пока нет');
  assert.equal(gap.all('table.mt[data-univer-plan=off]').length, 1); gap.w.close();
});
