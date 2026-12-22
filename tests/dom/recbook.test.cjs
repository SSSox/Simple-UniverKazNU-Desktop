const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Record book (/student/recbook/): a print document without #l4, its grade table shaped like the one seen live on 13 Dec
// 2026 (Android). Names, teachers and scores are made up.
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'records.js', 'univer-layout.js', 'desktop.js'].map(read);
const row = cells => '<tr>' + cells.map(c => `<td class="transcript">${c}</td>`).join('') + '</tr>';
const term = title => `<tr><td colspan="11" class="transcript">${title}</td></tr>`;
const HEAD = '<tr><td class="transcript">№</td><td class="transcript">Наименование дисциплины</td><td class="transcript">Кол-во кредитов</td><td class="transcript">РК, %</td>' +
  '<td class="transcript">МТ</td><td class="transcript">ФИО преподавателя</td><td class="transcript">ПА, %</td><td class="transcript">Дата</td>' +
  '<td class="transcript">ФИО экзаменатора</td><td class="transcript" colspan="2">Оценка</td></tr>' + row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
const TABLE = '<table style="width:100%"><tbody>' + HEAD +
  term('1 Семестр') +
  row(['1', 'Социология', '2', '54', '0', 'Тестов А. А.', '36', '10.01.2027', 'Пример Б. Б.', '90', 'A-']) +
  row(['2', 'Психология', '5', '44', '0', 'Иванова В. В.', '0', '', '', '44', 'F']) +
  term('2 Семестр') + row(['1', 'Философия', '3', '50', '0', 'Тестов А. А.', '30', '05.06.2027', 'Пример Б. Б.', '80', 'B']) +
  term('3 Семестр') + row(['1', 'Культурология', '3', '', '', '', '', '', '', '', '']) +
  '</tbody></table>';

function page(body = TABLE, path = '/student/recbook/') {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div class="noprint"><a href="/student/recbook/2/">[ru]</a></div>' +
    '<table><tr><td>Ф.И.О.</td><td>Студент</td></tr></table>' + body + '</body></html>',
    { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.jQuery = () => ({ bind() {} });
  w.__univerNative = () => {};
  scripts.forEach(script => w.eval(script));
  return { w, d, all: s => Array.from(d.querySelectorAll(s)), apply: (on = true, lang = 'ru') => w.__univerDesktop.apply(on, false, lang) };
}

test('the record book reads as years, terms with their counts and course cards with grade, parts and people', () => {
  const p = page(); p.apply();
  const years = p.all('.univer-app-recbook-year');
  assert.deepEqual(years.map(y => y.querySelector('.univer-app-recbook-year-title').textContent), ['1 курс', '2 курс']);
  assert.equal(years[0].querySelector('.univer-app-recbook-year-head .univer-app-recbook-sum').textContent, '3 дисциплины · 10 кредитов');
  const terms = p.all('.univer-app-recbook-term');
  assert.deepEqual(terms.map(t => t.querySelector('.univer-app-recbook-title').textContent), ['1 Семестр', '2 Семестр', '3 Семестр']);
  assert.equal(terms[0].querySelector('.univer-app-recbook-sum').textContent, '2 дисциплины · 7 кредитов');
  const [first, second] = terms[0].querySelectorAll('.univer-app-recbook-course');
  assert.equal(first.querySelector('.univer-app-recbook-name').textContent, 'Социология');
  assert.equal(first.querySelector('.univer-app-recbook-grade').textContent, '90 · A-');
  assert.equal(first.querySelector('.univer-app-recbook-grade').dataset.univerBand, 'top');
  assert.equal(first.querySelector('.univer-app-recbook-parts').textContent, '2 кредита · РК 54 · МТ 0 · ПА 36');
  assert.deepEqual(Array.from(first.querySelectorAll('.univer-app-recbook-person'), n => n.textContent), ['ПреподавательТестов А. А.', 'ЭкзаменаторПример Б. Б., 10.01.2027']);
  assert.equal(second.querySelector('.univer-app-recbook-grade').dataset.univerBand, 'low');
  assert.equal(second.querySelectorAll('.univer-app-recbook-person').length, 1, 'not examined yet: no examiner line');
  const empty = terms[2].querySelector('.univer-app-recbook-course');
  assert.equal(empty.querySelector('.univer-app-recbook-grade').textContent, 'Оценки ещё нет');
  assert.equal(empty.querySelector('.univer-app-recbook-parts').textContent, '3 кредита');
  p.w.close();
});

test('the site table stays hidden behind the view; a second pass keeps it; Original brings the table back', () => {
  const p = page(); p.apply();
  const table = p.all('table').find(t => /Наименование дисциплины/.test(t.textContent));
  const holder = table.closest('.univer-app-records-source');
  assert.ok(holder, 'the table (or its scroll box) is hidden on screen');
  const view = p.d.querySelector('.univer-app-recbook');
  assert.equal(view.nextElementSibling, holder);
  p.apply();
  assert.equal(p.d.querySelector('.univer-app-recbook'), view, 'same data: the view is kept');
  p.apply(false);
  assert.equal(p.all('.univer-app-recbook').length, 0);
  assert.equal(p.all('.univer-app-records-source').length, 0);
  assert.equal(table.getAttribute('class'), null);
  assert.ok(p.d.body.contains(table));
  p.w.close();
});

test('another table shape, another page or another language: left alone or in that language', () => {
  const plain = page(TABLE.replace(row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']), '')); plain.apply();
  assert.equal(plain.all('.univer-app-recbook').length, 0, 'without the numbered row the table is not recognised');
  plain.w.close();
  const other = page(TABLE, '/student/transcript/'); other.apply();
  assert.equal(other.all('.univer-app-recbook').length, 0, 'only the record book');
  other.w.close();
  const en = page(TABLE, '/student/recbook/2/'); en.apply(true, 'en');
  assert.equal(en.all('.univer-app-recbook-year-title')[0].textContent, 'Year 1');
  assert.equal(en.all('.univer-app-recbook-sum')[1].textContent, '2 courses · 7 credits');
  assert.match(en.all('.univer-app-recbook-person')[0].textContent, /^Teacher/);
  en.w.close();
  const kz = page(TABLE.replace(/(\d) Семестр/g, '$1-семестр')); kz.apply(true, 'kz');
  assert.equal(kz.all('.univer-app-recbook-year-title')[1].textContent, '2-курс');
  assert.equal(kz.all('.univer-app-recbook-sum')[1].textContent, '2 пән · 7 кредит');
  kz.w.close();
});

test('terms without a number are not grouped into years', () => {
  const p = page(TABLE.replace(/\d Семестр/g, 'Летний семестр')); p.apply();
  assert.equal(p.all('.univer-app-recbook-year-title').length, 0);
  assert.equal(p.all('.univer-app-recbook-term').length, 3);
  p.w.close();
});

test('a course row of another shape inside a term leaves the site table in view rather than drop the course', () => {
  const p = page(TABLE.replace('</tbody>', '<tr><td class="transcript">2</td><td class="transcript">Экология</td><td class="transcript">3</td><td class="transcript">50</td><td class="transcript" colspan="7">90 A-</td></tr></tbody>')); p.apply();
  assert.equal(p.all('.univer-app-recbook').length, 0);
  assert.equal(p.all('.univer-app-records-source').length, 0);
  p.w.close();
});

// The transcript (/student/transcript/), shaped like the live page of 22 Dec 2026: a layout table holding the pairs, the
// two-halves grade grid with a numbering row and filler rows, titled tables without a record, and bold fact lines.
const T = c => `<td class="transcript">${c}</td>`;
const TRANSCRIPT = '<table align="center"><tbody>' +
  '<tr><td colspan="2">ТРАНСКРИПТ</td></tr>' +
  '<tr><td colspan="2"><table><tbody><tr><td>Ф.И.О.</td><td colspan="3">Студент Тестовый</td></tr><tr><td>Отделение</td><td>русское</td><td></td><td></td></tr></tbody></table></td></tr>' +
  '<tr><td colspan="2"><table><tbody><tr>' + T('№') + T('Код') + T('Наименование') + '<td class="transcript" colspan="3">Оценка</td><td rowspan="6"></td>' + T('№') + T('Код') + T('Наименование') + '<td class="transcript" colspan="3">Оценка</td></tr>' +
  '<tr>' + ['1', '2', '3', '4', '5', '6', '1', '2', '3', '4', '5', '6'].map(T).join('') + '</tr>' +
  '<tr><td colspan="6" class="transcript"><b>(первый год обучения) 1-Семестр</b></td><td colspan="6" class="transcript"></td></tr>' +
  '<tr>' + ['1', 'SOC1', 'Социология', '90', 'A-', '3,67', '', '', '', '', '', ''].map(T).join('') + '</tr>' +
  '<tr><td class="transcript"></td><td colspan="5" class="transcript"></td><td class="transcript"></td><td class="transcript" colspan="5"></td></tr></tbody></table></td></tr>' +
  '<tr><td colspan="2"><b>Нарушения</b></td></tr>' +
  '<tr><td colspan="2"><table><tbody><tr>' + T('№') + T('Категория') + T('Вид') + '</tr><tr>' + T('') + T('') + T('') + '</tr></tbody></table></td></tr>' +
  '<tr><td colspan="2"></td></tr><tr><td colspan="2"><b>GPA 3,67</b></td></tr>' +
  '</tbody></table>';

test('the transcript keeps its tables: heading rows marked, numbering and filler rows hidden, an empty table says so, Original takes it back', () => {
  const p = page(TRANSCRIPT, '/student/transcript/'); p.apply();
  assert.equal(p.d.documentElement.getAttribute('data-univer-sheet'), 'transcript');
  assert.ok(p.d.querySelector('.noprint').classList.contains('univer-app-sheet-bar'));
  const grid = p.all('table.univer-app-sheet-table').find(t => /Социология/.test(t.textContent));
  const kinds = Array.from(grid.rows, r => (r.className.match(/univer-app-sheet-(\w+)/) || [, 'record'])[1]);
  assert.deepEqual(kinds, ['head', 'numbers', 'section', 'record', 'blank']);
  assert.equal(p.d.querySelector('tr.univer-app-sheet-name').textContent, 'ТРАНСКРИПТ');
  assert.equal(p.d.querySelector('tr.univer-app-sheet-title').textContent, 'Нарушения');
  assert.equal(p.d.querySelector('tr.univer-app-sheet-fact').textContent, 'GPA 3,67');
  assert.deepEqual(p.all('[data-univer-empty]').map(n => n.getAttribute('data-univer-empty')), ['Записей нет']);
  assert.ok(!grid.parentElement.hasAttribute('data-univer-empty'));
  p.apply(false);
  assert.equal(p.d.documentElement.hasAttribute('data-univer-sheet'), false);
  assert.equal(p.all('[class*=univer-app-sheet-],[data-univer-empty]').length, 0);
});

// The end of the live transcript (22 Dec 2026): forms of underscores, the registrar's print controls, the grade scale.
const TAIL = '<tr><td colspan="2"><b>Приказы</b></td></tr><tr><td colspan="2"><b>Дипломную работу защитил(а) на тему:</b></td></tr><tr><td colspan="2">&nbsp;</td></tr>' +
  '<tr><td colspan="2">Постановлением комиссии (Протокол № _______ от "___" ________20___ г.) присудить степень</td></tr>' +
  '<tr><td colspan="2" class="signers"><div>Офис регистратор <select><option>Тестова Т. Т.</option></select></div></td></tr>' +
  '<tr><td colspan="2">* 1 академический кредит равен 1 кредиту ECTS</td></tr>' +
  '<tr><td colspan="2"><table><tbody><tr><th>Буква</th><th>Балл</th><th>%</th></tr><tr><td>A</td><td>4,0</td><td>95-100</td></tr></tbody></table></td></tr></tbody></table>';

test('the transcript leaves out unfilled forms and keeps signatures and the grade scale behind one button', () => {
  const p = page(TRANSCRIPT.replace(/<\/tbody><\/table>$/, TAIL), '/student/transcript/'); p.apply();
  const root = p.d.documentElement, button = p.d.querySelector('.univer-app-sheet-toggle button');
  const row = text => p.all('tr').filter(r => r.textContent.includes(text)).pop();
  assert.ok(row('Дипломную работу').classList.contains('univer-app-sheet-blank') && row('Постановлением').classList.contains('univer-app-sheet-blank'));
  assert.ok(!row('Приказы').classList.contains('univer-app-sheet-more'));
  assert.equal(p.all('tr.univer-app-sheet-more').length, 3);
  assert.equal(button.textContent, 'Показать подписи и шкалу оценок'); assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.ok(button.closest('tr').nextElementSibling.querySelector('select'), 'the button stands where the hidden part begins');
  button.click();
  assert.equal(root.getAttribute('data-univer-sheet-more'), 'open'); assert.equal(button.textContent, 'Скрыть подписи и шкалу оценок'); assert.equal(button.getAttribute('aria-expanded'), 'true');
  const before = p.d.body.innerHTML; p.apply(); assert.equal(p.d.body.innerHTML, before, 'a second pass writes nothing and keeps it open');
  p.apply(true, 'kz'); assert.equal(button.textContent, 'Қолдар мен бағалау шкаласын жасыру');
  button.click(); assert.equal(root.hasAttribute('data-univer-sheet-more'), false);
  p.apply(false);
  assert.equal(p.all('.univer-app-sheet-toggle,[data-univer-said],[class*=univer-app-sheet-]').length, 0);
  p.w.close();
});

// The individual study plan (/student/iup/), shaped like the live page of 22 Dec 2026; people are made up.
const course = c => '<tr>' + c.map(x => `<td>${x}</td>`).join('') + '</tr>';
const PLAN = '<table style="width:800px"><tbody><tr><td colspan="3" class="capt">ИНДИВИДУАЛЬНЫЙ УЧЕБНЫЙ ПЛАН</td></tr><tr><td colspan="3"><table><tbody><tr><td></td><td></td><td></td><td></td></tr>' +
  '<tr><td>Факультет:</td><td colspan="3" class="line">Факультет проверки</td></tr></tbody></table></td></tr><tr><td colspan="3"><table><tbody>' +
  '<tr class="capt"><td colspan="8">Семестр 1</td></tr>' +
  '<tr class="capt"><td rowspan="2">№</td><td rowspan="2">Дисциплина</td><td rowspan="2">Кредиты</td><td colspan="3">Занятия</td><td rowspan="2">ФИО преподавателя</td><td rowspan="2">Тип контроля</td></tr>' +
  '<tr class="capt"><td>лек</td><td>сем</td><td>лаб</td></tr>' +
  '<tr><td colspan="8">ООД.Обязательный компонентМ-1:Модуль развития</td></tr>' +
  course(['1', 'Социология', '2', '1,50', '0,50', '0,00', 'лек: Тестов А. А.<br> сем: Тестов А. А.<br> СРО/СРОП: Тестов А. А.', '[РК1 + РК2 + Экз] (100)']) +
  course(['2', '([Э])Учение Абая', '5', '1,70', '3,30', '0,00', 'лекция: Тестов А. А. <br> семинар: Примерова Б. Б.<br> СРО/СРОП: Тестов А. А.', '[РК1+РК2+ ГЭК] (100)']) +
  course(['3', 'Учебная', '2', '0,00', '2,00', '0,00', 'без преподавателя', 'Защита практики']) + '</tbody></table></td></tr></tbody></table>';

test('the individual plan reads in words on screen: hours, teachers, assessment; the site text stays for the printer', () => {
  const p = page(PLAN, '/student/iup/'); p.apply();
  const rows = p.all('table').find(t => t.rows[0].textContent === 'Семестр 1').rows, said = r => Array.from(r.cells, c => c.getAttribute('data-univer-said') || c.textContent);
  assert.equal(said(rows[3])[0], 'Общеобразовательные дисциплины. Обязательный компонент М-1: Модуль развития');
  assert.deepEqual(said(rows[4]), ['1', 'Социология', '2', '1,5', '0,5', '–', 'Тестов А. А.', 'Экзамен']);
  assert.deepEqual(said(rows[5]), ['2', 'Учение Абая', '5', '1,7', '3,3', '–', 'Лекции, СРО: Тестов А. А.\nСеминары: Примерова Б. Б.', 'Гос. экзамен']);
  assert.deepEqual(said(rows[6]), ['3', 'Учебная', '2', '–', '2', '–', 'без преподавателя', 'Защита практики'], 'what it does not know stays as written');
  assert.equal(rows[4].cells[7].textContent, '[РК1 + РК2 + Экз] (100)');
  const facts = p.all('table').find(t => t.rows.length === 2 && /^Факультет/.test(t.rows[1].textContent)).rows;
  assert.equal(facts[0].className, 'univer-app-sheet-blank', 'an empty first row is no heading band');
  assert.equal(p.d.querySelector('.noprint a').getAttribute('data-univer-said'), 'Русский');
  const words = () => p.all('[data-univer-said]').map(n => n.getAttribute('data-univer-said')), before = words(); p.apply(true, 'en'); assert.deepEqual(words(), before, 'the words follow the document, not the app language');
  p.apply(false); assert.equal(p.all('[data-univer-said]').length, 0); p.w.close();
});
test('the Kazakh plan: labels start with a capital and need no colon, teachers in Kazakh, the signature is a name', () => {
  const p = page(PLAN.replace('Факультет:', 'факультеті:').replace(/лек: /, 'дәр: ').replace('СРО/СРОП', 'БӨЖ/БМӨЖ').replace('лекция: ', 'дәр: ').replace('семинар: ', 'сем: ').replace('СРО/СРОП', 'БӨЖ/БМӨЖ') +
    '<table><tbody><tr><td>Студент</td><td>ТестовАлександрМаксимович</td><td>Келісілген</td></tr></tbody></table>', '/student/iup/'); p.apply(true, 'kz');
  const said = c => c.getAttribute('data-univer-said') || c.textContent, cell = text => p.all('td').find(c => !c.children.length && c.textContent.trim() === text || c.textContent === text);
  assert.equal(said(cell('факультеті:')), 'Факультеті'); assert.equal(said(cell('ТестовАлександрМаксимович')), 'Тестов Александр Максимович');
  assert.equal(said(p.all('td').find(c => /Примерова/.test(c.textContent) && !c.querySelector('table'))), 'Дәріс, БӨЖ: Тестов А. А.\nСеминар: Примерова Б. Б.'); p.w.close();
});

test('a record book without grades says where this semester’s are, whatever language the document is in', () => {
  const empty = heading => `<table><tbody><tr>${['№', heading, 'Кол-во', 'РК', 'МТ', 'ФИО', 'ПА', 'Дата', 'ФИО'].map(h => `<td class="transcript">${h}</td>`).join('')}<td class="transcript" colspan="2">Оценка</td></tr>` +
    `<tr>${Array.from({ length: 11 }, (_, i) => `<td class="transcript">${i + 1}</td>`).join('')}</tr></tbody></table>`;
  const none = heading => { const p = page(empty(heading), '/student/recbook/'); p.apply(true, 'ru'); const text = p.all('[data-univer-empty]').map(n => n.getAttribute('data-univer-empty')); p.w.close(); return text; };
  const text = ['Записей пока нет. Оценки этого семестра на странице «Текущая аттестация».']; assert.deepEqual(none('Course Title'), text); assert.deepEqual(none('Наименование дисциплины'), text);
});

// A first-year's record book, shaped like the live page of 22 Dec 2026: no grades yet, three titled tables with a two-row
// heading and no record, and the forms the university fills in at graduation.
const titled = (title, span, cells) => `<tr><td colspan="2"><table style="width:100%"><tbody><tr><td class="transcript" colspan="${span}"><b>${title}</b></td></tr><tr>` +
  cells.map(c => `<td class="transcript" rowspan="2">${c}</td>`).join('') + '<td class="transcript" colspan="2">Оценка</td></tr><tr>' + T('В %') + T('Букв.') + '</tr></tbody></table></td></tr>';
const form = (title, pairs) => `<tr><td colspan="2"><table style="width:100%"><tbody><tr><td class="transcript" colspan="2"><b>${title}</b></td></tr>` + pairs.map(p => '<tr>' + p.map(T).join('') + '</tr>').join('') + '</tbody></table></td></tr>';
const FRESH = (works = titled('Курсовые работы', 10, ['№', 'Наименование дисциплины', '<div style="width:20px">Семестр</div>'])) => '<table style="width:800px"><tbody>' +
  '<tr><td colspan="2" style="font-weight:bold">ЗАЧЕТНАЯ КНИЖКА №1</td></tr>' +
  '<tr><td colspan="2"><table><tbody>' + HEAD + '</tbody></table></td></tr>' + works +
  titled('Государственные экзамены', 6, ['Наименование дисциплины', 'Дата протокола ГАК', 'ФИО членов ГАК']) +
  '<tr><td colspan="2"><b>GPA 1,46</b></td></tr>' +
  form('Дипломная работа', [['Тема', '<span></span>'], ['Кол-во кредитов', '0'], ['Дата', ''], ['Оценка', '0']]) +
  form('Постановлением комиссии', [['Получил кредитов', '0'], ['Срок обучения', '4.0'], ['Дата', '"___" __________20___']]) +
  form('Студенту', [['Выдан диплом', '№'], ['Дата', '"___" __________20___'], ['Направлен на работу', ''], ['ДЕКАН', 'Деканов Д. Д.']]) +
  form('Выдан диплом', [['Номер', '№ 5'], ['Дата', '01.07.2030'], ['ДЕКАН', 'Тестов А. А.']]) +
  '</tbody></table>';

test('a record book without grades says so in one line per table and leaves out the forms nobody has filled in', () => {
  const p = page(FRESH()); p.apply();
  assert.equal(p.d.documentElement.getAttribute('data-univer-sheet'), 'recbook');
  assert.equal(p.all('.univer-app-recbook').length, 0);
  assert.deepEqual(p.all('[data-univer-empty]').map(n => [n.getAttribute('data-univer-empty-title'), n.getAttribute('data-univer-empty')]),
    [['Оценки по предметам', 'Записей пока нет. Оценки этого семестра на странице «Текущая аттестация».'], ['Курсовые работы', 'Записей нет'], ['Государственные экзамены', 'Записей нет']]);
  const hidden = text => p.all('tr.univer-app-sheet-blank').some(r => r.textContent.includes(text));
  assert.ok(hidden('Дипломная работа') && hidden('Постановлением комиссии'), 'blank forms are left out');
  assert.ok(hidden('Деканов'), 'a name printed there from the start fills nothing in');
  assert.ok(p.all('tr:not(.univer-app-sheet-blank)').some(r => r.textContent.startsWith('Выдан дипломНомер')), 'a filled form stays');
  const thesis = page(FRESH().replace('<span></span>', 'Поиск по графам')); thesis.apply();
  assert.ok(!thesis.all('tr.univer-app-sheet-blank').some(r => r.textContent.includes('Поиск по графам')), 'one filled line shows its form');
  const degree = page(FRESH().replace(/(Получил кредитов.*?>)0</, '$1240<')); degree.apply();
  assert.ok(!degree.all('tr.univer-app-sheet-blank').some(r => r.textContent.includes('240')), 'an open date does not hide what is already filled in');
  assert.equal(p.d.querySelector('tr.univer-app-sheet-fact').textContent, 'GPA 1,46');
  const before = p.d.body.innerHTML; p.apply(); assert.equal(p.d.body.innerHTML, before, 'a second pass writes nothing');
  p.apply(true, 'en');
  assert.deepEqual(p.all('[data-univer-empty]').map(n => n.getAttribute('data-univer-empty')), ['No records yet. This semester’s grades are on the Current attestation page.', 'No records', 'No records']);
  p.apply(false);
  assert.equal(p.all('[class*=univer-app-sheet-],[data-univer-empty],[data-univer-empty-title]').length, 0);
  p.w.close();
});

test('a titled record book table with a record keeps its rows', () => {
  const works = titled('Курсовые работы', 10, ['№', 'Наименование дисциплины', 'Семестр']).replace('</tbody></table></td></tr>', '<tr>' + ['1', 'Социология', '2', '90', 'A-'].map(T).join('') + '</tr></tbody></table></td></tr>');
  const p = page(FRESH(works)); p.apply();
  const table = p.all('table.univer-app-sheet-table').find(t => /Курсовые/.test(t.textContent));
  assert.deepEqual(Array.from(table.rows, r => (r.className.match(/univer-app-sheet-(\w+)/) || [, 'record'])[1]), ['section', 'head', 'head', 'record']);
  assert.ok(!table.parentElement.hasAttribute('data-univer-empty'));
  p.w.close();
});

test('the English plan: terms with a capital, who holds what in words, no «(Elective discipline)» glued to a name', () => {
  const p = page(PLAN.replace('Семестр 1', 'semester 1').replace('Факультет:', 'Faculty:').replace('([Э])Учение Абая', '(Elective discipline)Abai Teaching').replace('лекция: ', 'lecture: ').replace('семинар: ', 'seminar: ')
    .replace('<br> СРО/СРОП: Тестов А. А.</td><td>[РК1+РК2+ ГЭК]', '<br> IWS/IWST: Тестов А. А.</td><td>[RK1+RK2+ SAC]').replace('ИНДИВИДУАЛЬНЫЙ УЧЕБНЫЙ ПЛАН</td></tr>', 'INDIVIDUAL EDUCATIONAL PROGRAM OF STUDENT</td></tr><tr><td colspan="3" class="capt">2026 - 2027 уч. год</td></tr><tr><td colspan="3" class="signers"><div class="line"> TestovAleksandr </div></td></tr>'), '/student/iup/'); p.apply(true, 'en');
  const rows = p.all('table').find(t => t.rows[0].textContent === 'semester 1').rows, said = c => c.getAttribute('data-univer-said') || c.textContent;
  assert.equal(said(rows[0].cells[0]), 'Semester 1');
  assert.equal(said(p.all('td.capt')[1]), '2026–2027 academic year'); assert.equal(said(p.d.querySelector('div.line')), 'Testov Aleksandr');
  assert.deepEqual([said(rows[5].cells[1]), said(rows[5].cells[6]), said(rows[5].cells[7])], ['Abai Teaching', 'Lectures, IWS: Тестов А. А.\nSeminars: Примерова Б. Б.', 'State exam']); p.w.close();
});
