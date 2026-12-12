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
