const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// The advisor page (/student/advicer/) gets the last term's teachers from one GET of the record book. Names are made up.
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'records.js', 'univer-layout.js', 'desktop.js'].map(read);
const row = cells => '<tr>' + cells.map(c => `<td class="transcript">${c}</td>`).join('') + '</tr>';
const term = title => `<tr><td colspan="11" class="transcript">${title}</td></tr>`;
const RECBOOK = '<html><body><table><tbody><tr><td>№</td><td>Наименование дисциплины</td><td>Кол-во кредитов</td><td>РК, %</td><td>МТ</td><td>ФИО преподавателя</td>' +
  '<td>ПА, %</td><td>Дата</td><td>ФИО экзаменатора</td><td colspan="2">Оценка</td></tr>' + row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) +
  term('1 Семестр') + row(['1', 'Социология', '2', '54', '0', 'Прошлый Е. Е.', '36', '', '', '90', 'A-']) +
  term('2 Семестр') + row(['1', 'Философия', '3', '50', '0', 'Тестов А. А.', '30', '', '', '80', 'B']) +
  row(['2', 'Логика', '3', '50', '0', 'Тестов А. А.', '30', '', '', '80', 'B']) +
  row(['3', 'Физика', '5', '', '', 'Иванова В. В.', '', '', '', '', '']) +
  row(['4', 'Практика', '2', '', '', '', '', '', '', '', '']) + '</tbody></table></body></html>';
const ADVISOR = '<table class="wrappertable"><tr id="l4"><td class="center"><table class="mt"><tr id="group_list"><td class="tt"><div class="inner"><table class="inner">' +
  '<tr><td><li>Ф.И.О.</li></td><td><b>Тестова Анна Сергеевна</b></td><td><li>E-mail</li></td><td></td></tr></table></div></td></tr></table></td></tr></table>';

function page(answer, path = '/student/advicer/') {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + ADVISOR + '</body></html>',
    { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window, d = w.document, asked = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.jQuery = () => ({ bind() {} });
  w.__univerNative = () => {};
  w.fetch = (url, options) => { asked.push([url, options.redirect]); return answer(); };
  scripts.forEach(script => w.eval(script));
  return { w, d, asked, all: s => Array.from(d.querySelectorAll(s)), apply: (on = true, lang = 'ru') => w.__univerDesktop.apply(on, false, lang) };
}
const ok = text => Promise.resolve({ ok: true, text: () => Promise.resolve(text) });
const settle = () => new Promise(resolve => setTimeout(resolve, 20));

test('the last term\'s teachers, each with their courses, stand right under the advisor card; one read per page', async () => {
  const p = page(() => ok(RECBOOK));
  p.apply(); await settle(); p.apply();
  assert.deepEqual(p.asked, [['/student/recbook/', 'error']]);
  const box = p.d.querySelector('section.univer-app-teachers');
  assert.ok(box && box.previousElementSibling.matches('table.mt'), 'after the card, not inside its table');
  assert.equal(box.querySelector('.univer-app-teachers-title').textContent, 'Преподаватели семестра');
  assert.equal(box.querySelector('.univer-app-teachers-meta').textContent, '2 Семестр · По зачётной книжке');
  assert.deepEqual(p.all('.univer-app-teacher').map(li => li.textContent), ['Тестов А. А.Философия, Логика', 'Иванова В. В.Физика']);
  p.apply(true, 'en');
  assert.equal(p.d.querySelector('.univer-app-teachers-title').textContent, 'Teachers this term');
  assert.equal(p.asked.length, 1, 'a language change reads nothing again');
  p.apply(false);
  assert.equal(p.d.querySelector('.univer-app-teachers'), null, 'Original takes the list away');
  assert.equal(p.w.localStorage.length, 0, 'nothing kept');
});

test('a sign-in page, a failed read or another page show nothing', async () => {
  const signedOut = page(() => ok('<form id="login_frm"></form>'));
  signedOut.apply(); await settle(); signedOut.apply();
  assert.equal(signedOut.d.querySelector('.univer-app-teachers'), null);
  const failed = page(() => Promise.reject(new Error('redirect')));
  failed.apply(); await settle(); failed.apply();
  assert.equal(failed.d.querySelector('.univer-app-teachers'), null);
  const other = page(() => ok(RECBOOK), '/student/bachelor/');
  other.apply(); await settle();
  assert.deepEqual(other.asked, [], 'no read outside the advisor page');
});
test('the teacher read is bounded and aborted on release, and the next apply asks again', async () => {
  const p = page(() => Promise.reject(new Error('unused')));
  let calls = 0, aborted = 0, reads = 0;
  p.w.fetch = (url, options) => {
    calls++;
    options.signal.addEventListener('abort', () => aborted++);
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  };
  p.apply();
  assert.equal(calls, 1);
  p.w.__univerRecordsV1.release();
  assert.equal(aborted, 1, 'release cancels the pending record-book read');
  p.w.fetch = (url, options) => { calls++; options.signal.addEventListener('abort', () => aborted++); return ok(RECBOOK); };
  p.w.__univerRecordsV1.apply('ru'); await settle();
  assert.equal(calls, 2, 'the next apply reads again');
  assert.ok(p.d.querySelector('.univer-app-teachers'), 'the retried read shows the teachers');
  p.w.close();
  let abandoned = null;
  const huge = page(() => Promise.resolve({
    ok: true, headers: { get: () => String(4 * 1024 * 1024 + 1) },
    text: async () => { reads++; return RECBOOK; }, arrayBuffer: async () => { reads++; return new ArrayBuffer(0); }
  }));
  const hugeFetch = huge.w.fetch;
  huge.w.fetch = (url, options) => { abandoned = options.signal; return hugeFetch(url, options); };
  huge.apply(); await settle();
  assert.equal(reads, 0, 'an oversized record book is refused before its body is read');
  assert.ok(abandoned, 'the request was sent');
  assert.equal(abandoned.aborted, true, 'the refused request is aborted so its body cannot keep running');
  assert.equal(huge.d.querySelector('.univer-app-teachers'), null);
  huge.w.close();
});

test('a term the record book lists before anyone is assigned gives way to the last one with teachers', async () => {
  const p = page(() => ok(RECBOOK.replace('</tbody></table></body>', term('3 Семестр') + row(['1', 'Химия', '5', '', '', '', '', '', '', '', '']) + '</tbody></table></body>')));
  p.apply(); await settle(); p.apply();
  assert.match(p.d.querySelector('.univer-app-teachers-meta').textContent, /^2 Семестр/);
  assert.equal(p.all('.univer-app-teacher').length, 2); p.apply(false); p.w.close();
});
