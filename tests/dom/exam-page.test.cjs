const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'study-pages.js', 'overview.js', 'page-polish.js', 'exam-page.js', 'univer-layout.js', 'desktop.js'].map(read);

// Pages as the site lays them out (seen live on 22 Dec 2026), with synthetic courses and teachers. Now is 22.12.2026, 12:00.
const panel = rows => `<table class="mt">${rows}</table>`;
const top = title => `<tr class="top"><td class="lt"></td><td class="ct">${title}</td><td class="rt"></td></tr>`;
const mid = cell => `<tr class="mid"><td class="lt"></td>${cell}<td class="rt"></td></tr>`;
const shell = inner => `<table class="wrappertable"><tr id="l1"><td class="header">КазНУ</td></tr><tr id="l4"><td><table class="inner"><tr><td class="left"></td><td class="center">${inner}</td><td class="right"></td></tr></table></td></tr></table>`;
const guide = panel(top('Инструкция') + mid('<td class="ct"><div><a href="/Content/a.pdf"><img src="/p.png">Письменный экзамен.pdf</a><br><a href="/Content/b.pdf"><img src="/p.png">Устный экзамен.pdf</a><center>Начните экзамен через <a href="https://chromewebstore.google.com/detail/x">ссылка для установки</a></center></div></td>'));
const HEAD = '<table class="inner" id="head"><tr><th>Название дисциплины</th><th>Преподаватель</th><th>Тип</th><th>Аудитория факультета</th><th>Тип группы</th><th>Ссылки</th><th>&nbsp;</th></tr></table>';
const slot = (when, name, kind, place = 'Корп: ФИТ | Ауд.: 304', extra = {}) => `<tr><th colspan="7" class="last">${when}</th></tr><tr class="link" id="${when}:00"><td>${name} </td><td>${extra.teacher || 'Тестов А. А.'}</td><td>${kind}</td><td>${place}</td><td>лек</td><td>${extra.link || ''}</td><td>${extra.take || '&nbsp;'}</td></tr>`;
const EXAM = 'Экзамен <i>(Стандартный [Устно (офлайн)] , ИС Univer)</i>';
const LIST = slot('14.12.2026 13:30', 'Язык', EXAM) + slot('18.12.2026 11:00', 'Химия', 'Консультация') +
  slot('22.12.2026 09:00', 'Физика', EXAM, 'Корп: ФИТ | Ауд.: Желтый зал') + slot('23.12.2026 11:00', 'Алгебра', 'Консультация', 'Корп: ФИТ | Ауд.: Онлайн', { link: '<a href="https://zoom.example/j/1" target="_blank">Ссылка</a>' }) +
  slot('24.12.2026 11:00', 'Алгебра', EXAM, undefined, { take: '<a href="#" class="take-exam unactiveExam">Начать экзамен</a>' }) + slot('30.12.2026 17:00', 'История', EXAM);
const schedule = rows => guide + panel(top('Расписание экзаменов') + mid('<td class="ts"><a href="/student/myexam/schedule/2026/2" class="rt">Весенний семестр</a></td>') + mid(`<td class="tt">${HEAD}<div class="inner"><table class="inner" id="scheduleList">${rows}</table></div></td>`));

function page(t, content, path = '/student/myexam/schedule/', now = [2026, 11, 22, 12, 0]) {
  const dom = new JSDOM(shell(content), { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only' }), w = dom.window, Real = w.Date;
  t.after(() => w.close());
  w.clock = now;
  w.Date = class extends Real { constructor(...a) { super(...(a.length ? a : w.clock)); } static now() { return new Real(...w.clock).getTime(); } };
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.HTMLElement.prototype.getClientRects = () => [{ width: 100, height: 30 }];
  w.jQuery = () => ({ bind() {} }); w.__univerNative = () => {};
  scripts.forEach(s => w.eval(s));
  const apply = (on = true, language = 'ru') => w.__univerDesktop.apply(on, false, language);
  return { w, d: w.document, apply, text: s => w.document.querySelector(s)?.textContent, all: s => Array.from(w.document.querySelectorAll(s), n => n.textContent) };
}
const hero = p => p.all('.univer-app-exam-next p,.univer-app-exam-next h2');

test('the nearest exam leads the page with its day, place, form, own consultation and how long is left', t => {
  const p = page(t, schedule(LIST)); p.apply();
  assert.deepEqual(hero(p), ['Ближайший экзамен', 'Алгебра', 'Четверг, 24 декабря, 11:00', 'ФИТ, ауд. 304 · Устно (офлайн) · Тестов А. А.', 'Консультация: 23 декабря в 11:00, Онлайн', 'Через 2 дня']);
});

test('days from today on stand open in order, passed ones wait behind a button, the site tables stay but step aside', t => {
  const p = page(t, schedule(LIST)); p.apply();
  assert.deepEqual(p.all('.univer-app-exams>.univer-app-exam-days .univer-app-exam-date'), ['Вторник, 22 декабря', 'Среда, 23 декабря', 'Четверг, 24 декабря', 'Среда, 30 декабря']);
  assert.deepEqual(p.all('.univer-app-exams>.univer-app-exam-days .univer-app-exam-ahead'), ['сегодня', 'завтра', 'через 2 дня', 'через 8 дней']);
  assert.deepEqual(p.all('.univer-app-exams>.univer-app-exam-days .univer-app-exam-place'), ['ФИТ, Желтый зал', 'Онлайн', 'ФИТ, ауд. 304', 'ФИТ, ауд. 304']);
  const past = p.d.querySelector('.univer-app-exam-past'), toggle = past.querySelector('button');
  assert.equal(toggle.textContent, 'Прошедшие (2)'); assert.equal(toggle.getAttribute('aria-expanded'), 'false'); assert.equal(past.querySelector('ol').hidden, true);
  toggle.click(); assert.equal(toggle.getAttribute('aria-expanded'), 'true'); assert.equal(past.querySelector('ol').hidden, false);
  assert.deepEqual(Array.from(past.querySelectorAll('.univer-app-exam-name'), n => n.textContent), ['Химия', 'Язык'], 'the latest passed day first');
  assert.equal(p.d.querySelectorAll('.univer-app-exams-source').length, 2); assert.equal(p.d.querySelectorAll('#scheduleList tr.link').length, 6);
  const node = p.d.querySelector('.univer-app-exams'); p.apply(); assert.equal(p.d.querySelector('.univer-app-exams'), node, 'a second pass draws nothing again');
  p.apply(false);
  assert.equal(p.d.querySelector('.univer-app-exams,.univer-app-guide-toggle,#univer-exams-style,.univer-app-exams-source,.univer-app-guide'), null);
});

test('a consultation link opens the teacher\'s address and is not named «Ссылка»', t => {
  const p = page(t, schedule(LIST)); p.apply();
  const link = p.d.querySelector('.univer-app-exam-days a.univer-app-exam-link');
  assert.equal(link.textContent, 'Открыть ссылку'); assert.equal(link.href, 'https://zoom.example/j/1'); assert.equal(link.target, '_blank'); assert.equal(link.title, 'zoom.example');
});

test('the start button appears when the site opens the exam and passes only the student\'s own press on to the site\'s link', async t => {
  const p = page(t, schedule(LIST)); p.apply();
  assert.equal(p.d.querySelector('.univer-app-exam-start'), null);
  let started = 0; const link = p.d.querySelector('#scheduleList a.take-exam'); link.addEventListener('click', e => { e.preventDefault(); started++; });
  link.classList.remove('unactiveExam'); await new Promise(r => setTimeout(r, 0));
  const button = p.d.querySelector('.univer-app-exam-start'); assert.equal(button.textContent, 'Начать экзамен');
  button.click(); assert.equal(started, 0, 'a scripted click starts nothing');
});

test('on the exam\'s own day the count is in hours; once everything has passed the page says so and shows the list', t => {
  const today = page(t, schedule(LIST), undefined, [2026, 11, 24, 8, 45]); today.apply();
  assert.equal(today.text('.univer-app-exam-count'), 'Через 2 ч 15 мин');
  const over = page(t, schedule(LIST), undefined, [2027, 0, 5, 9, 0]); over.apply();
  assert.equal(over.d.querySelector('.univer-app-exam-next'), null); assert.equal(over.text('.univer-app-exam-none'), 'В этом расписании всё уже прошло.');
  assert.equal(over.d.querySelector('.univer-app-exam-past ol').hidden, false); assert.equal(over.text('.univer-app-exam-past .univer-app-exam-date'), 'Среда, 30 декабря 2026');
});

test('an empty schedule and a row of an unknown shape leave the site\'s own table in sight', t => {
  for (const rows of ['<tr class="empty"><td colspan="7">Не заполнено расписание Midterm</td></tr>', LIST + '<tr><td>Перенос</td><td>без даты</td></tr>']) {
    const p = page(t, schedule(rows), '/student/mymidterm/schedule/'); p.apply();
    assert.equal(p.d.querySelector('.univer-app-exams'), null); assert.equal(p.d.querySelector('.univer-app-exams-source'), null);
  }
});

test('the instructions fold to one line that names what is inside, and open on a press', t => {
  const p = page(t, schedule(LIST)); p.apply();
  const button = p.d.querySelector('.univer-app-guide-toggle'), box = button.closest('table');
  assert.equal(button.textContent, '2 файла, Chrome и расширение для онлайн-экзаменаПоказать'); assert.ok(box.classList.contains('univer-app-guide-folded'));
  button.click(); assert.ok(!box.classList.contains('univer-app-guide-folded')); assert.equal(button.getAttribute('aria-expanded'), 'true');
  p.apply(); assert.ok(!box.classList.contains('univer-app-guide-folded'), 'a later pass keeps it open');
  button.click(); assert.ok(box.classList.contains('univer-app-guide-folded'));
});

test('exams, midterm and tests share one switch, a term\'s own page included', t => {
  for (const [path, current] of [['/student/myexam/schedule/', 'Экзамены'], ['/student/myexam/schedule/2026/2', 'Экзамены'], ['/student/mymidterm/schedule/', 'Midterm'], ['/student/TestList', 'Тесты']]) {
    const p = page(t, schedule(LIST), path); p.apply();
    assert.equal(p.text('nav.univer-app-debt-nav [aria-current=page]'), current, path);
    assert.deepEqual(p.all('nav.univer-app-debt-nav a'), ['Экзамены', 'Midterm', 'Тесты']);
  }
});

test('Kazakh and English say the same', t => {
  const kz = page(t, schedule(LIST)); kz.apply(true, 'kz');
  assert.deepEqual(hero(kz), ['Ең жақын емтихан', 'Алгебра', 'Бейсенбі, 24 желтоқсан, 11:00', 'ФИТ, 304-дәрісхана · Устно (офлайн) · Тестов А. А.', 'Кеңес: 23 желтоқсан, 11:00, Онлайн', '2 күннен кейін']);
  const en = page(t, schedule(LIST)); en.apply(true, 'en');
  assert.deepEqual(hero(en), ['Next exam', 'Алгебра', 'Thursday, 24 December, 11:00', 'ФИТ, room 304 · Устно (офлайн) · Тестов А. А.', 'Consultation: 23 December at 11:00, Онлайн', 'In 2 days']);
});

test('the tests page says when a test opens in words and marks its state', t => {
  const line = (name, from, to, state) => `<tr class="link" id="1"><td><div class="full-width"><div>${name}</div><div>Пробный</div><div>-</div><div>Тестов А. А.</div><div> ${from} -<br> ${to} </div><div><span>${state}</span></div><div><a href="/student/AttemptList?testId=1">Открыть</a></div></div></td></tr>`;
  const p = page(t, guide + panel(top('Тесты') + mid('<td class="tt"><table class="inner"><thead><tr><th><div class="full-width">' + '<div>Поле</div>'.repeat(7) + '</div></th></tr></thead><tbody>' +
    line('Алгебра', '30.12.2026 17:00', '30.12.2026 20:00', 'Активный') + line('Химия', '12.12.2026 09:00', '13.12.2026 23:59', 'Завершен') + '</tbody></table></td>')), '/student/testlist/');
  p.apply();
  assert.deepEqual(Array.from(p.d.querySelectorAll('[data-univer-when]'), n => n.dataset.univerWhen), ['30 декабря, 17:00–20:00 · через 8 дней', '12 декабря, 09:00 – 13 декабря, 23:59']);
  assert.deepEqual(Array.from(p.d.querySelectorAll('.univer-app-test-state'), n => n.dataset.univerState), ['open', 'done']);
  p.apply(false); assert.equal(p.d.querySelector('[data-univer-when],[data-univer-state],.univer-app-tests'), null);
});

test('a date names its year only when that is not this year', t => {
  const p = page(t, schedule(LIST)), say = (y, m, d, lang) => p.w.__univerCommonV1.dayMonth(new p.w.Date(y, m, d), lang);
  assert.equal(say(2026, 11, 22, 'ru'), '22 декабря'); assert.equal(say(2027, 0, 5, 'ru'), '5 января 2027');
  assert.notEqual(say(2027, 0, 5, 'kz'), say(2027, 0, 5, 'ru')); assert.match(say(2027, 0, 5, 'en'), /January 2027$/);
});
