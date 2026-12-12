const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'univer-automation.js', 'news.js', 'study-links.js', 'study-pages.js', 'course-tasks.js', 'attendance.js', 'overview.js', 'shortcuts.js', 'univer-layout.js', 'desktop.js'].map(read);

// The debts page as the site lays out its study panels, with synthetic rows: a heading row of TH, one row per debt.
const row = cell => `<tr class="mid"><td class="lt"></td>${cell}<td class="rt"></td></tr>`;
const panel = rows => `<table class="mt">${rows}</table>`;
const shell = inner => '<table class="inner"><tr><td class="left"></td><td class="center">' + inner + '</td><td class="right"></td></tr></table>';
const debtTable = rows => panel(row('<td class="tt"><table class="inner" id="debts"><tr><th>№</th><th>Дисциплина</th><th>Кред.</th><th>Букв.</th><th>Стоимость</th></tr>' + rows + '</table></td>'));
const debt = (name, credits) => `<tr><td>1</td><td>${name}</td><td>${credits}</td><td>FX</td><td>100 000</td></tr>`;

function page(content, url) {
  const html = '<table class="wrappertable"><tr id="l1"><td class="header">КазНУ</td></tr><tr id="l4"><td>' + content + '</td></tr></table>';
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 30 }]; };
  w.jQuery = () => ({ bind() {} });
  w.__univerNative = () => {};
  scripts.forEach(script => w.eval(script));
  return { w, d: w.document };
}
const apply = (p, on = true, language = 'ru') => p.w.__univerDesktop.apply(on, false, language);

test('the three debt pages share one switch that marks the shown page, once per pass, and Original removes it', () => {
  for (const [path, current] of [['/student/fail/', 'Задолженности'], ['/student/failfx', 'Пересдача FX'], ['/student/contract/list/', 'Договоры']]) {
    const p = page(shell(panel(row('<td class="ct">Нет данных</td>'))), 'https://univer.kaznu.kz' + path);
    apply(p); apply(p);
    const navs = p.d.querySelectorAll('nav.univer-app-debt-nav');
    assert.equal(navs.length, 1, path);
    assert.equal(navs[0].getAttribute('aria-label'), 'Задолженности и оплата');
    assert.deepEqual(Array.from(navs[0].querySelectorAll('a'), a => a.getAttribute('href')), ['/student/fail/', '/student/failfx/', '/student/contract/list/']);
    assert.equal(navs[0].querySelector('[aria-current=page]').textContent, current, path);
    assert.ok(p.d.querySelector('#l4 td.center').firstElementChild === navs[0], 'the switch leads the column');
    apply(p, false);
    assert.equal(p.d.querySelector('.univer-app-debt-nav'), null);
  }
});

test('the debts page counts its debts and their credits; a list without rows says there are none', () => {
  const some = page(shell(debtTable(debt('Психология', 3) + debt('Физика', '2,5'))), 'https://univer.kaznu.kz/student/fail/');
  apply(some);
  const summary = some.d.querySelector('p.univer-app-debt-summary');
  assert.equal(summary.textContent, 'Задолженностей: 2 · 5.5 кредита');
  assert.equal(summary.dataset.univerDebts, '2');
  assert.equal(summary.getAttribute('role'), 'status');
  assert.ok(summary.nextElementSibling.matches('table.mt'), 'said above the list');
  assert.equal(some.d.querySelectorAll('#debts tr').length, 3, 'the site table is left whole');
  apply(some, false);
  assert.equal(some.d.querySelector('.univer-app-debt-summary'), null);

  const none = page(shell(debtTable('<tr><td colspan="5">Нет данных</td></tr>')), 'https://univer.kaznu.kz/student/fail/');
  apply(none, true, 'kz');
  assert.equal(none.d.querySelector('.univer-app-debt-summary').textContent, 'Академиялық қарыз жоқ');
  assert.equal(none.d.querySelector('.univer-app-debt-nav a[aria-current]').textContent, 'Қарыздар');
});

test('no count where the list is not recognised, and no switch on other pages', () => {
  const other = page(shell(panel(row('<td class="tt"><table class="inner"><tr><th>Дата</th><th>Сумма</th><th>Статус</th></tr><tr><td>1</td><td>2</td><td>3</td></tr></table></td>'))), 'https://univer.kaznu.kz/student/fail/');
  apply(other, true, 'en');
  assert.equal(other.d.querySelector('.univer-app-debt-summary'), null);
  assert.equal(other.d.querySelector('.univer-app-debt-nav a[aria-current]').textContent, 'Debts');
  const grades = page(shell(debtTable(debt('Психология', 3))), 'https://univer.kaznu.kz/student/attestation/');
  apply(grades);
  assert.equal(grades.d.querySelector('.univer-app-debt-nav,.univer-app-debt-summary'), null);
});
