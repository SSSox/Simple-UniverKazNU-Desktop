const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// The site's Kazakh and English pages word the same tables in their own way, with Latin letters inside Kazakh words, "/" in
// English dates and "RK" for the first midterm. The headings and phrases are the live ones of 22 Dec 2026; courses, people
// and marks are made up. Now is 22.12.2026, 12:00.
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'study-pages.js', 'overview.js', 'page-polish.js', 'exam-page.js', 'plan-pages.js', 'site-pages.js', 'univer-layout.js', 'shortcuts.js', 'desktop.js'].map(read);
const row = (kind, cls, html, extra = '') => `<tr class="${kind}"${extra}><td class="lt"></td><td class="${cls}">${html}</td><td class="rt"></td></tr>`;
const panel = (title, ...rows) => `<table class="mt"><tbody>${title ? row('top', 'ct', title) : ''}${rows.join('')}</tbody></table>`;
const grid = (rows, attrs = '') => `<table class="inner" ${attrs}><tbody>${rows.map(r => '<tr>' + r.map(c => /^<t[hd]/.test(c) ? c : `<td>${c}</td>`).join('') + '</tr>').join('')}</tbody></table>`;
const heads = list => list.map(h => `<th>${h}</th>`);

function page(t, body, path) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><table class="wrappertable"><tr id="l1"><td></td></tr><tr id="l2"><td></td></tr><tr id="l3"><td></td></tr><tr id="l4"><td><table class="cols"><tr><td class="left"></td><td class="center">${body}</td><td class="right"></td></tr></table></td></tr><tr id="l5"><td></td></tr></table></body></html>`,
    { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() }), w = dom.window, d = w.document, Real = w.Date;
  t.after(() => w.close());
  w.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [2026, 11, 22, 12, 0])); } static now() { return new Real(2026, 11, 22, 12, 0).getTime(); } };
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.HTMLElement.prototype.getClientRects = () => [{ width: 100, height: 30 }]; w.Element.prototype.scrollIntoView = () => {};
  w.jQuery = () => ({ bind() {} }); w.CSS = { supports: () => true }; w.__univerNative = () => {}; w.fetch = () => Promise.reject(new Error('offline'));
  scripts.forEach(s => w.eval(s));
  const all = (s, root) => Array.from((root || d).querySelectorAll(s));
  const said = node => (node.getAttribute('data-univer-site-text') ?? node.textContent).replace(/\s+/g, ' ').trim();
  return { w, d, all, said, one: s => d.querySelector(s), hidden: node => !!node.closest('[data-univer-site=off]'), texts: s => all(s).map(n => n.textContent), apply: lang => w.__univerDesktop.apply(true, false, lang) };
}

test('a word with look-alike letters of the other alphabet is read in one: Cyrillic, or Latin when a letter has no twin', t => {
  const p = page(t, '', '/student/umkd/'), c = p.w.__univerCommonV1;
  assert.equal(c.plain('Сiлтеме'), 'Сілтеме'); assert.equal(c.plain('01.09 - 12.12 дейiн кезеңi'), '01.09 - 12.12 дейін кезеңі');
  assert.equal(c.plain('Eскерту:'), 'Ескерту:'); assert.equal(c.plain('Нistory of Kazakhstan'), 'History of Kazakhstan'); assert.equal(c.plain('Сontract'), 'Contract');
  assert.equal(c.plain('GPA мен iROS'), 'GPA мен iROS', 'words of one alphabet stay');
  assert.equal(c.fold('Нistory'), 'history', 'a search for «history» finds the course');
  ['Нет данных', 'Мәлiметтер табылмады', 'Мәліметтер жоқ', 'Файлдар жүктелмеген', 'Өтініш табылмады', 'Жауап беруге мүмкін сауалнамалар жоқ', 'Midterm кестесі толтырылмаған',
    'No data', 'Data not found', 'No files uploaded', 'Appeal not found', 'No profiles available', 'The schedule of midterm is not filled out'].forEach(s => assert.ok(c.nothing(s), s));
  ['Мәліметтер', 'Data', 'No data yet for 2026'].forEach(s => assert.ok(!c.nothing(s), s));
  ['н', 'ж', 'n'].forEach(m => assert.ok(c.missed(m), m)); ['нб', 'жн', '5', ''].forEach(m => assert.ok(!c.missed(m), m));
});

test('the class line and its period are read on the Kazakh and English schedules', t => {
  const { lesson, period } = page(t, '', '/student/umkd/').w.__univerCommonV1, now = new Date(2026, 11, 22);
  const kz = lesson(['Саясаттану(дәріс)', 'Тестов А. А.', 'ФИТ / Дәрісхана: 309', '01.09 - 12.12 дейiн кезеңi']), en = lesson(['Political Science(lecture)', 'Тестов А. А.', 'ФИТ / Hall: 309', 'The period from 01.09 to 12.12']);
  for (const l of [kz, en]) {
    assert.deepEqual([l.kind, l.teacher, l.faculty, l.room, l.rest.length], ['lecture', 'Тестов А. А.', 'ФИТ', '309', 0]);
    const p = period(l.period, now); assert.deepEqual([p.start, p.end], [new Date(2026, 8, 1).getTime(), new Date(2026, 11, 12).getTime()]);
  }
  // A whole date in either form of the site is that day, whatever the hours beside it.
  for (const text of ['14.12.2026 00:00-20.12.2026 23:59', '14/12/2026 - 20/12/2026', '12/14/2026 12:00:00 AM - 12/20/2026 11:59:00 PM']) {
    const p = period(text, now); assert.deepEqual([p.start, p.end], [new Date(2026, 11, 14).getTime(), new Date(2026, 11, 20).getTime()], text);
  }
});

const EXAMS = {
  kz: { path: '/student/myexam/schedule/', head: ['Пән аты', 'Оқытушы', 'Түрі', 'Факультет дәрiсханасы', 'Топ түрі', 'Сілтеулер', ''], exam: 'Емтихан <i>(Стандартты [Жазбаша (офлайн)] , Univer АЖ)</i>', consult: 'Кеңес', place: (b, r) => `Ғимарат: ${b} | Дәрісхана: ${r}`, unknown: 'Белгісіз', when: d => d },
  en: { path: '/student/myexam/schedule/', head: ['Name of discipline', 'Faculty member', 'Type', 'Faculty Audience', 'Type of group', 'references', ''], exam: 'Exam <i>(Standard [Written (offline)] , LMS Univer)</i>', consult: 'Consultation', place: (b, r) => `Bld: ${b} | Hall: ${r}`, unknown: 'Unknown', when: d => d.replace(/\./g, '/') }
};
function exams(w) {
  const slot = (when, name, kind, place) => `<tr><th colspan="7">${w.when(when)}</th></tr><tr class="link" id="${w.when(when)}:00"><td>${name}</td><td>Тестов А. А.</td><td>${kind}</td><td>${place}</td><td>sem</td><td></td><td></td></tr>`;
  const list = slot('17.12.2026 10:00', 'История', w.exam, w.place(w.unknown, w.unknown)) + slot('23.12.2026 08:30', 'Психология', w.exam, w.place('ФИТ', '116 а')) + slot('24.12.2026 11:00', 'Алгебра', w.consult, w.place('ФИТ', '10Б-7')) + slot('30.12.2026 17:00', 'Химия', w.exam, w.place('ФИТ', 'Онлайн'));
  return panel('Exams', row('mid', 'tt', grid([heads(w.head)]) + `<div class="inner"><table class="inner" id="scheduleList">${list}</table></div>`));
}
test('one moment in the three forms the site prints it; a form that is no date is none', t => {
  const c = page(t, '', '/my/faq/').w.__univerCommonV1, at = (...a) => new Date(...a).getTime(), first = text => c.moment(text)?.getTime() ?? null;
  // dd.MM.yyyy on every page; the English exam page: dd/MM/yyyy on one visit, the American form on another.
  for (const text of ['14.12.2026 13:30', '14/12/2026 13:30', '12/14/2026 1:30:00 PM', '12/14/2026 1:30 PM', '12/14/2026 13:30', ' 14.12.2026 13:30:00 До начало экзамена 2 days']) assert.equal(first(text), at(2026, 11, 14, 13, 30), text);
  assert.equal(first('1/5/2027 9:00 AM'), at(2027, 0, 5, 9)); assert.equal(first('05/01/2027 09:00'), at(2027, 0, 5, 9), 'without AM or PM the day leads');
  assert.equal(first('12/22/2026 12:05:00 AM'), at(2026, 11, 22, 0, 5)); assert.equal(first('12/22/2026 12:05:00 PM'), at(2026, 11, 22, 12, 5));
  for (const text of ['', null, '14/14/2026 10:00', '31.02.2026', '1.12', '124.12.2026', '14.12.20261']) assert.equal(first(text), null, String(text));
  assert.deepEqual(Array.from(c.stamps('12/28/2026 5:00:00 PM - 12/28/2026 8:00:00 PM'), s => s.at.getHours()), [17, 20]);
  // Written out and read back, every hour of a day and every month is the same moment in each form.
  const two = n => String(n).padStart(2, '0');
  for (let m = 0; m < 12; m++) for (let h = 0; h < 24; h++) {
    const d = 1 + (m * 7 + h) % 28, want = at(2026, m, d, h, 7);
    for (const text of [`${two(d)}.${two(m + 1)}.2026 ${two(h)}:07`, `${two(d)}/${two(m + 1)}/2026 ${two(h)}:07`, `${m + 1}/${d}/2026 ${h % 12 || 12}:07:00 ${h < 12 ? 'AM' : 'PM'}`]) assert.equal(first(text), want, text);
  }
  assert.equal(c.when('9/18/2026 5:59:10 PM', 'en'), '18 September, 17:59'); assert.equal(c.when('18.09.2026', 'ru'), '18 сентября'); assert.equal(c.when('нет', 'ru'), '');
});
const american = when => { const [d, m, y, h, n] = when.match(/\d+/g).map(Number); return `${m}/${d}/${y} ${h % 12 || 12}:${String(n).padStart(2, '0')}:00 ${h < 12 ? 'AM' : 'PM'}`; };
test('the exam schedule keeps its days when the English page prints them the American way', t => {
  const p = page(t, exams({ ...EXAMS.en, when: american }), EXAMS.en.path); p.apply('en');
  assert.match(p.one('.univer-app-exam-next').textContent, /Wednesday, 23 December, 08:30/);
  const kept = JSON.parse(p.w.__univerOverviewV1.exams()); assert.deepEqual(kept.items.map(i => i.start), ['2026-12-23T08:30', '2026-12-30T17:00'], 'the app\'s reminders get the same days');
});

test('the exam schedule reads the same on the Kazakh and English pages', t => {
  const kz = page(t, exams(EXAMS.kz), EXAMS.kz.path); kz.apply('kz');
  assert.deepEqual(kz.texts('.univer-app-exam-next p,.univer-app-exam-next h2'), ['Ең жақын емтихан', 'Психология', 'Сәрсенбі, 23 желтоқсан, 08:30', 'ФИТ, 116а-дәрісхана · Жазбаша (офлайн) · Тестов А. А.', 'Ертең']);
  assert.deepEqual(kz.texts('.univer-app-exam-place'), ['ФИТ, 116а-дәрісхана', 'ФИТ, 10Б-7-дәрісхана', 'Онлайн', 'орны әлі көрсетілмеген']);
  const en = page(t, exams(EXAMS.en), EXAMS.en.path); en.apply('en');
  assert.deepEqual(en.texts('.univer-app-exam-next p,.univer-app-exam-next h2'), ['Next exam', 'Психология', 'Wednesday, 23 December, 08:30', 'ФИТ, room 116а · Written (offline) · Тестов А. А.', 'Tomorrow']);
  assert.deepEqual(en.texts('.univer-app-exam-place'), ['ФИТ, room 116а', 'ФИТ, room 10Б-7', 'Онлайн', 'place not given yet']);
  const items = JSON.parse(en.w.__univerOverviewV1.exams()).items;
  assert.deepEqual(items.map(i => [i.start, i.subject, i.place]), [['2026-12-23T08:30', 'Психология', 'ФИТ · 116 а'], ['2026-12-30T17:00', 'Химия', 'ФИТ · Онлайн']], 'the app is reminded of them too');
});

const ATTESTATION = {
  kz: { head: ['Пән', 'Кред.', 'АБ1', 'АБ2', 'АА*', 'Сумма', 'GPA', 'Әріп.', 'Мағынасы'], bad: 'қан-сыз.', said: ['Кредит', null, null, 'Емтихан*', 'Қорытынды', null, 'Әріп', 'Баға'], wait: 'баға күтілуде', note: '<b>Eскерту:</b> * - қорытынды бақылауды бағалау' },
  en: { head: ['Discipline', 'Cred.', 'RK', 'RK2', 'PA*', 'sum', 'Grade Point Average (GPA):', 'Letter', 'Value'], bad: 'unsatisf-y', said: ['Credits', 'RK1', null, 'Exam*', 'Total', 'GPA', null, 'Grade'], wait: 'awaiting mark', note: '<b>Additional Information::</b> * - the assessment of the final control' }
};
for (const lang of ['kz', 'en']) test(`the attestation names its columns and says which exam waits for its mark (${lang})`, t => {
  const a = ATTESTATION[lang], html = grid([heads(a.head), ['Алгоритмы', '5', '90', '86', '92', '89', '3.67', 'A-', 'ok'], ['Физика', '5', '80', '70', '0', '45', '0', 'F', a.bad]]);
  const p = page(t, panel('Title', row('mid', 'tt', html), row('mid', 'ct', a.note)), '/student/attestation/'); p.apply(lang);
  const table = p.one('table.univer-app-grades'), rows = Array.from(table.rows);
  assert.deepEqual(Array.from(rows[0].cells).slice(1).map(c => c.dataset.univerLabel || null), a.said);
  assert.equal(rows[2].cells[4].dataset.univerLabel, '–'); assert.equal(rows[2].cells[8].dataset.univerLabel, a.wait); assert.equal(rows[2].cells[7].querySelector('.univer-app-grade').dataset.band, 'wait');
  assert.equal(rows[1].cells[7].querySelector('.univer-app-grade').dataset.band, 'a'); assert.ok(p.one('.univer-app-exam-wait'));
  assert.ok(p.all('td.ct').some(c => c.classList.contains('univer-app-callout')), 'the note is a note');
  const read = p.w.__univerOverviewV1.attestationRows(new p.w.DOMParser().parseFromString(`<body>${html}</body>`, 'text/html'));
  assert.deepEqual(Array.from(read, r => [r.first, r.second, r.exam, r.total, r.letter]), [[90, 86, 92, 89, 'A-'], [80, 70, 0, 45, 'F']]);
});

const DEBT = {
  kz: { head: ['Өтiнiм', 'Пән', 'Кред.', 'АБ1', 'АБ2', 'АА', 'Сумма', 'GPA', 'Әріп.', 'дәстүрлі', 'курс (сем.)', 'Құны'], bad: 'қан-сыз.', cost: '150000 тг.', year: '1 жылға оқу бағасы __ құрайды : 1800000 теңге', gpa: 'GPA- 1,46', credits: 'Игерілген кредиттер(оқудың барлық кезеңінде )- 14, міндетті. - 240', none: 'Мәліметтер жоқ',
    said: ['Таңдау', 'Пән', 'Кредиттер', 'АБ1', 'АБ2', 'Емтихан', 'Қорытынды', 'GPA', 'Әріп', 'Баға', 'Курс (семестр саны)', 'Құны'], word: 'қанағаттанарлықсыз', yearSaid: '1 жылға оқу бағасы: 1 800 000 ₸', gpaSaid: 'GPA: 1,46', creditsSaid: 'Игерілген кредиттер (оқудың барлық кезеңінде): 14, міндетті: 240', noneSaid: 'Сіз әлі өтінім бермегенсіз' },
  en: { head: ['Request', 'Discipline', 'Cred.', 'RK', 'RK2', 'PA', 'sum', 'Grade Point Average (GPA):', 'Letter', 'trad.', 'year of study (sem.)', 'cost of'], bad: 'unsatisf.', cost: '150000 tg.', year: 'Annual tuition fee equals to: 1800000 KZT', gpa: 'Grade Point Average (GPA):- 1.46', credits: 'Credits completed(for the entire period of study)- 14, required. - 240', none: 'No data',
    said: ['Choose', 'Discipline', 'Credits', 'RK1', 'RK2', 'Exam', 'Total', 'GPA', 'Letter', 'Grade', 'Year (semester)', 'Cost'], word: 'unsatisfactory', yearSaid: 'Annual tuition fee: 1 800 000 ₸', gpaSaid: 'GPA: 1.46', creditsSaid: 'Credits completed (for the entire period of study): 14, required: 240', noneSaid: 'You have not sent any requests yet' }
};
for (const lang of ['kz', 'en']) test(`the debts page says its headings, money and empty list in words, and its long memo is folded (${lang})`, t => {
  const a = DEBT[lang], memo = '1. ' + 'Өтініш жіберу; Келісім-шарт рәсімдеу; '.repeat(25);
  const table = grid([heads(a.head), ['<input type="radio">', 'Физика', '5', '80', '70', '0', '45', '0,5', 'FX', a.bad, '1 (1)', a.cost], [`<td colspan="12">${a.year}</td>`]]);
  const p = page(t, panel('Info', row('mid', 'ct', memo)) + `<form id="order_add">${panel('Debts', row('mid', 'tt', table))}</form>` + grid([[`<td>${a.gpa}</td>`], [`<td>${a.credits}</td>`]]) + panel(null, row('mid', 'tt', grid([heads(['№', 'Күні', 'Статус']), [`<td colspan="3">${a.none}</td>`]]))), '/student/fail/');
  p.apply(lang);
  const rows = Array.from(p.one('#order_add table.inner').rows);
  assert.deepEqual(Array.from(rows[0].cells, p.said), a.said);
  assert.equal(p.said(rows[1].cells[9]), a.word); assert.equal(p.said(rows[1].cells[11]), '150 000 ₸'); assert.ok(!/ /.test(rows[1].cells[11].getAttribute('data-univer-site-text')), 'a price stays on one line');
  assert.equal(p.said(rows[2].cells[0]), a.yearSaid);
  const says = p.all('#l4 [data-univer-site-text]').map(p.said); [a.gpaSaid, a.creditsSaid, a.noneSaid].forEach(s => assert.ok(says.includes(s), s + ' | ' + says.join(' | ')));
  assert.equal(p.one('.univer-app-memo').dataset.univerFolded, 'true');
});

for (const [lang, labels] of [['kz', ['Аты-жөні', 'E-mail', 'Жұмыс телефоны:']], ['en', ['Full name', 'E-mail', 'Work phone']]]) test(`the advisor is a card of label and value (${lang})`, t => {
  const p = page(t, panel('Менің эдвайзерім', row('mid', 'tt', `<table class="inner"><tbody><tr><td><li>${labels[0]}</li></td><td><b>Тестова Анна</b></td></tr><tr><td><li>${labels[1]}</li></td><td></td></tr><tr><td><li>${labels[2]}</li></td><td></td></tr></tbody></table>`, ' id="group_list"')), '/student/advicer/');
  p.apply(lang);
  assert.ok(p.one('table.inner').classList.contains('univer-app-pairs'));
  assert.equal(p.one('.up-fact-value').textContent, 'Тестова Анна'); assert.ok(p.one('.univer-app-site-missing'), 'empty mail and phone are one line');
});

test('Kazakh calendar: the period line is the whole semester and the repeated heading steps aside', t => {
  const dates = grid([heads(['Оқу мерзімі', 'Апта', 'Бастап', 'Дейін']), ['<b>Мерзiм</b>', '18', '31.08.2026', '16.01.2027'], ['Емтихан сессиясы(100)', '3', '14.12.2026', '31.12.2026']]);
  const p = page(t, panel('<a name="1">1 Семестр</a>', row('brk', 'ct', 'Оқытудың негiзгi мерзiмі (1 Семестр)'), row('mid', 'tt', dates)) + panel('<a name="2">2 Семестр</a>', row('mid', 'tt', dates)), '/student/academcalendar/');
  p.apply('kz');
  assert.equal(p.one('tr.brk>td.ct').closest('tr').getAttribute('data-univer-plan') || p.one('tr.brk').getAttribute('data-univer-plan'), 'off');
  assert.notEqual(p.one('table.inner').rows[1].cells[0].getAttribute('data-univer-plan-name'), 'Мерзiм');
});

test('Bachelor: both GPA figures become cards on the Kazakh and English pages', t => {
  for (const [lang, a, b] of [['kz', 'GPA ауысу балы = 1,46', 'Жалпы GPA = 1,46'], ['en', 'Transferable GPA score = 1.46', 'Cumulative GPA = 1.46']]) {
    const p = page(t, panel('GPA', row('mid', 'ct message', `<ul><li>${a}</li><li>${b}</li></ul>`)), '/student/bachelor/'); p.apply(lang);
    assert.deepEqual(p.texts('.univer-app-gpa span'), [a, b].map(s => s.split(' = ')[0]));
  }
});

test('questions nobody has translated are left out; the ones with words open', t => {
  const question = (id, q, a) => row('mid', 'ct', `<a href="#" class="miimazeLink" name="${id}"><img src="/content/icons/plus.png" alt=" (+) "></a><font> ${q} </font>`) + row('asdfasd mid', 'tt', grid([['<th>Жауап:</th>'], [a]]), ` id="${id}" style="display:none;"`);
  const p = page(t, panel('Сұрақтар', question(1, 'Файл жүктелмейді', 'Парақшаны жаңартыңыз'), question(2, '', ''), question(3, '', ' ')), '/my/faq/'); p.apply('kz');
  assert.equal(p.all('details.univer-app-faq').length, 1);
  assert.deepEqual(p.all('a.miimazeLink').map(a => a.closest('tr').classList.contains('univer-app-study-empty')), [false, true, true]);
});

test('a service without a name gets one, and the Kazakh pages speak of «ОӘК» and semesters as the menu does', t => {
  const link = '<a href="/ssc/StatementPage?serviceId=58&stepId=1">Өтінімді беру</a>', service = (id, name) => `<tr class="link" id="${id}"><td>1</td><td>${name}</td><td>${link}</td></tr>`;
  const s = page(t, panel('Қызметтер тізімі', row('mid', 'tt', `<table class="inner"><thead><tr><th>#</th><th>Қызмет</th><th></th></tr></thead><tbody>${service(58, '')}${service(777, '')}${service(30, 'Анықтама')}</tbody></table>`)), '/ssc/UserServiceList');
  s.apply('kz'); assert.deepEqual(s.all('tr.link').map(r => s.said(r.cells[1])), ['Іссапарға жіберу', 'Атауы көрсетілмеген (№ 777)', 'Анықтама']);
  const u = page(t, panel('ПОӘК', row('mid', 'tt', grid([heads(['Пән', 'Түрі']), ['Физика', 'Міндетті']]))), '/student/umkd/'); u.apply('kz'); assert.equal(u.said(u.one('tr.top>td.ct')), 'ОӘК');
  const plan = n => panel(`${n} Семестр`, row('mid', 'tt', grid([heads(['Пән', 'Пән циклі', 'Кредит', 'Дәр', 'Сем', 'Зерт', 'СӨЖ', 'Бақылау']), ['Физика', 'ЖБП', '5', '1,00', '2,00', '0,00', '0', 'АБ1 + АБ2 + Емтихан']])));
  const e = page(t, plan(1) + plan(2), '/student/educplan/'); e.apply('kz');
  const titles = e.all('table.mt>tbody>tr.top>td.ct'); if (e.one('.univer-app-plan-nav')) assert.deepEqual(titles.map(c => c.getAttribute('data-univer-plan-text')), e.texts('.univer-app-plan-nav a'));
});

test('the photo page: «Мәлiметтер | фото» is a heading of nothing and goes away', t => {
  const p = page(t, panel('Менің мәліметтерім', row('mid', 'tt', '<form><table class="inner"><tbody><tr><th>Мәлiметтер</th><td></td><th>фото</th></tr><tr><td>E-mail</td><td><input type="text"></td><td><input type="file"></td></tr></tbody></table></form>')), '/student/mydata/edit/'); p.apply('kz');
  assert.ok(p.all('th').find(h => h.textContent === 'фото').closest('tr').classList.contains('univer-app-form-spacer'));
});

test('the English pages\' own slips: «::», lower case, a Russian word, the journal\'s name', t => {
  const a = page(t, panel('Attestation of student. Autumn semester, 2026-2027 уч. год (1 Year of study, 1 semester)', row('mid', 'tt', '<b>Additional Information::</b>')), '/student/attestation/'); a.apply('en');
  assert.equal(a.said(a.one('tr.top>td.ct')), 'Attestation of student. Autumn semester, 2026–2027 academic year (year 1, semester 1)'); assert.equal(a.said(a.one('b')), 'Additional Information:');
  a.apply('ru'); assert.equal(a.one('b').hasAttribute('data-univer-site-text'), false, 'another language leaves the words alone');
  const j = page(t, panel('Browsing history and progress'), '/student/attendance/full/'); j.apply('en'); assert.equal(j.said(j.one('tr.top>td.ct')), 'Attendance and grades');
  const m = page(t, panel('messages', row('mid', 'ts', '<a href="#" class="min lt" name="inbox">inbox</a><a href="#" class="min lt" name="outbox">outbox</a>')), '/my/messages/index/'); m.apply('en');
  assert.deepEqual(m.all('td.ts a').map(m.said), ['Inbox', 'Outbox']);
});

test('news without a text in this language says so; news with a text or a picture does not', t => {
  const item = body => `<tr class="news"><td><div class="date"><b class="day">30</b>.12.2026</div></td><td>${body}</td></tr>`;
  const p = page(t, panel('News', row('mid', 'tt', `<div class="inner"><table class="inner up-mon"><tbody>${item('<div class="header"></div>')}${item('<div class="header">Exams</div><p>Text</p>')}${item('<img src="/a.png">')}</tbody></table></div>`)), '/student/monrknews/');
  p.all('tr.news').forEach(r => { const b = p.d.createElement('div'); b.className = 'univer-app-news-body'; b.append(...r.cells[1].childNodes); r.cells[1].append(b); });
  p.apply('en'); assert.deepEqual(p.all('tr.news').map(r => /no English text/.test(r.textContent)), [true, false, false]);
  p.apply('en'); assert.equal(p.all('.univer-app-site-note').length, 1, 'a second pass adds nothing');
});

const menu = links => '<div id="menu-home"><table id="tools"><tr><td class="center"><table class="tool"><tr><td><ul>' + links.map(([href, name]) => `<li><a href="${href}">${name}</a></li>`).join('') +
  '</ul></td></tr><tr><td class="bottom-center">student</td></tr></table></td></tr></table></div>';
test('the menu: every entry starts with a capital; the English one names pages as the pages do, and a search finds both names', t => {
  const p = page(t, menu([['/student/umkd/', 'EMCD'], ['/my/messages/index/', 'messages'], ['/student/attendance/full/', 'Browsing history and progress'], ['/student/transcript/', 'TRANSCRIPT']]), '/student/umkd/'); p.apply('en');
  assert.deepEqual(p.all('#tools li a').map(a => a.textContent.trim()), ['Course materials', 'Messages', 'Attendance and grades', 'Transcript']);
  const box = p.one('.univer-app-menu input[type=search]'), found = word => { box.value = word; box.dispatchEvent(new p.w.Event('input', { bubbles: true })); return p.all('#tools li').filter(li => !li.hidden).map(li => li.querySelector('a').textContent.trim()); };
  assert.deepEqual(found('emcd'), ['Course materials']); assert.deepEqual(found('grades'), ['Attendance and grades']); found('');
  p.w.__univerDesktop.apply(false, false, 'en'); assert.deepEqual(p.all('#tools li a').map(a => a.textContent.trim()), ['EMCD', 'messages', 'Browsing history and progress', 'TRANSCRIPT'], 'Original gives the site\'s words back');
});

test('the Kazakh menu says «ОӘК» as its tile and its page do, and a search finds the site\'s «ПОӘК» too', t => {
  const p = page(t, menu([['/student/umkd/', 'ПОӘК'], ['/student/transcript/', 'Транскрипт']]), '/student/umkd/'); p.apply('kz');
  assert.deepEqual(p.all('#tools li a').map(a => a.textContent.trim()), ['ОӘК', 'Транскрипт']);
  const box = p.one('.univer-app-menu input[type=search]'); box.value = 'поәк'; box.dispatchEvent(new p.w.Event('input', { bubbles: true }));
  assert.deepEqual(p.all('#tools li').filter(li => !li.hidden).map(li => li.querySelector('a').textContent.trim()), ['ОӘК']);
  p.w.__univerDesktop.apply(false, false, 'kz'); assert.equal(p.one('#tools li a').textContent.trim(), 'ПОӘК');
});

test('a course page calls its section as the menu does', t => {
  for (const [lang, site, said] of [['en', 'EMCD', 'Course materials'], ['kz', 'ПОӘК', 'ОӘК'], ['ru', 'УМКД', 'УМКД']]) {
    const p = page(t, panel(`<a href="/student/umkd/">${site}</a> \\ <a href="/student/umkd/1/2026/1/">Physics</a>`), '/student/umkd/1/2026/1/'); p.apply(lang);
    assert.equal(p.one('tr.top a').firstChild.data, said); p.w.__univerDesktop.apply(false, false, lang); assert.equal(p.one('tr.top a').firstChild.data, site);
  }
});

test('the last sign-in on the profile is a day and an hour in words, in either form the site prints', t => {
  const pair = (a, b) => `<td><li>${a}:</li></td><td>${b}</td>`;
  const profile = stamp => page(t, panel('Student', row('brk', 'ct', 'Training'), row('mid', 'tt', `<div class="inner"><table class="inner"><tbody><tr>${pair('Form of Study', 'full-time')}${pair('Last log in', stamp)}</tr><tr>${pair('Payment', 'grant')}${pair('Branch', 'Russian')}</tr></tbody></table></div>`)), '/student/profile/');
  for (const [stamp, cellText] of [['12/22/2026 4:23:35 AM'], ['22.12.2026 4:23:35'], ['12/22/2026 4:23:35 AM', '<span>&nbsp;12/22/2026 4:23:35 AM</span>']]) { const p = profile(cellText || stamp); p.apply('en'); const cell = p.all('td,.up-fact-value').find(c => !c.querySelector('td,li') && c.textContent.trim() === stamp); assert.equal(p.said(cell), '22 December, 04:23'); }
});
