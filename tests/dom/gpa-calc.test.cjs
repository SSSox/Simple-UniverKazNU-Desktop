const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const jsdomUtils = require('jsdom/lib/jsdom/living/generated/utils');
function trustedClick(w, node) {
  const event = new w.MouseEvent('click', { bubbles: true, cancelable: true });
  const impl = jsdomUtils.implForWrapper(event); impl.isTrusted = true;
  jsdomUtils.implForWrapper(node)._dispatch(impl);
}
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'study-pages.js', 'page-polish.js', 'gpa-calc.js', 'univer-layout.js', 'desktop.js'].map(read);

// /my/calculatorgpa/ as seen live on 10 Dec 2026: the select's weights and the scale beside it, synthetic otherwise.
const options = '<option value="" data-gpa="0" selected>--</option>' + [['4', 'A'], ['3,67', 'A-'], ['3,33', 'B+'], ['3', 'B'], ['2,67', 'B-'], ['2,33', 'C+'], ['2', 'C'], ['1,67', 'C-'], ['1,33', 'D+'], ['1', 'D'], ['0', 'F']]
  .map(([v, l]) => `<option value="${v}" data-gpa="${v}">${v} (${l})</option>`).join('');
const calcRow = '<tr><td colspan="2"><input style="width:100%;" type="text"></td><td colspan="2"><input class="credit-input" type="number"></td><td colspan="2"><select class="mark-select">' + options + '</select></td></tr>';
const scaleRows = [['A', '4,0', '95-100'], ['A-', '3,67', '90-94'], ['B+', '3,33', '85-89'], ['B', '3,0', '80-84'], ['B-', '2,67', '75-79'], ['C+', '2,33', '70-74'], ['C', '2,0', '65-69'], ['C-', '1,67', '60-64'],
  ['D+', '1,33', '55-59'], ['D', '1,0', '50-54'], ['FX', '0,5', '25-49'], ['F', '0', '0-24'], ['Атт.', '-', '30-60 50-100']].map(r => '<tr><td>' + r.join('</td><td>') + '</td><td>-</td></tr>').join('');
const calculator = '<table class="mt"><tr><td class="ct">Калькулятор GPA</td></tr><tr><td><table><tr><td style="width:50%"><table id="gpa-table" class="inner"><tr><th colspan="2">Дисциплина</th><th colspan="2">Количество кредитов</th><th colspan="2">Оценка</th></tr>' +
  calcRow.repeat(6) + '</table><div class="result"><b>Общий GPA:</b> <span id="resultCell">0.00</span></div></td><td style="width:50%"><table id="scale" class="inner"><tr><th>Оценка по буквенной системе</th><th>Цифровой эквивалент баллов</th><th>%-ное содержание</th><th>Оценка по традиционной системе</th></tr>' +
  scaleRows + '</table></td></tr></table></td></tr></table>';
// The site's calculateGPA, as served: credits > 0 and a weight > 0 count; everything else is skipped.
function siteCalculator(w) {
  const table = w.document.getElementById('gpa-table'), result = w.document.getElementById('resultCell');
  const num = v => { let s = String(v ?? '').trim(); if (!s) return NaN; s = s.replace(',', '.').replace(/[^0-9.\-]/g, ''); return s === '' ? NaN : Number(s); };
  function calculate() {
    let weighted = 0, credits = 0;
    table.querySelectorAll('tr').forEach(row => {
      const c = row.querySelector('.credit-input'), s = row.querySelector('.mark-select'); if (!c || !s) return;
      const k = num(c.value); if (!isFinite(k) || k <= 0) return;
      const o = s.options[s.selectedIndex], g = num(o ? (o.getAttribute('data-gpa') ?? o.value) : ''); if (!isFinite(g) || g <= 0) return;
      weighted += g * k; credits += k;
    });
    result.textContent = (credits > 0 ? weighted / credits : 0).toFixed(2);
  }
  table.querySelectorAll('.credit-input, .mark-select').forEach(el => { el.addEventListener('input', calculate); el.addEventListener('change', calculate); });
  calculate();
}
const attestation = rows => '<table class="mt"><tr><td class="ct">Аттестация студента</td></tr><tr><td><table class="inner"><tr><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th><th>Значение</th></tr>' +
  rows + '<tr><td>GPA(2026-2027 уч. год)- 2.71</td><td colspan="8">Освоено кредитов - 15</td></tr></table></td></tr></table>';
const done = '<tr><td>Алгоритмы</td><td>5</td><td>98</td><td>96</td><td>92</td><td>94</td><td>4</td><td>A</td><td>отл.</td></tr>' +
  '<tr><td>Дискретная математика</td><td>4</td><td>88</td><td>84</td><td>76*</td><td>86</td><td>3.33</td><td>B+</td><td>хор.</td></tr>' +
  '<tr><td>Психология</td><td>3</td><td>60</td><td>0</td><td>—</td><td>18</td><td>0</td><td>F</td><td>неуд.</td></tr>';

function page(answer) {
  const html = '<table class="wrappertable"><tr id="l1"><td class="header">КазНУ</td></tr><tr id="l4"><td>' + calculator + '</td></tr></table>';
  const dom = new JSDOM(html, { url: 'https://univer.kaznu.kz/my/calculatorgpa/', runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.HTMLElement.prototype.getClientRects = function () { return this.closest('[hidden]') ? [] : [{ width: 100, height: 30 }]; };
  w.jQuery = () => ({ bind() {} });
  w.__univerNative = () => {};
  const asked = [];
  w.fetch = async (url, options) => { asked.push([url, options]); const a = typeof answer === 'function' ? answer() : answer; return { ok: true, status: 200, text: async () => a }; };
  siteCalculator(w);
  scripts.forEach(script => w.eval(script));
  return { w, d: w.document, asked, close: () => w.close() };
}
const apply = (p, on = true, language = 'ru') => p.w.__univerDesktop.apply(on, false, language);
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const records = p => Array.from(p.d.querySelectorAll('#gpa-table tr')).filter(r => r.querySelector('.credit-input'));
const notes = p => records(p).map(r => r.querySelector('.univer-app-gpa-note').textContent);
const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };
async function fill(p) { trustedClick(p.w, p.d.querySelector('.univer-app-gpa-fill')); await settle(); }
const shownRows = p => records(p).filter(r => r.style.display !== 'none');
const typeIn = (p, input, value, kind = 'input') => { input.value = value; input.dispatchEvent(new p.w.Event(kind, { bubbles: true })); };

test('opens filled from the current attestation; a course without its final letter takes the letter of its midterms so far', async () => {
  const p = page(attestation(done)); apply(p); await settle();
  assert.equal(p.asked.length, 1);
  assert.equal(p.asked[0][0], '/student/attestation/');
  assert.equal(p.asked[0][1].redirect, 'error');
  const rows = records(p);
  assert.deepEqual(rows.slice(0, 3).map(r => [r.querySelector('input[type=text]').value, r.querySelector('.credit-input').value, r.querySelector('.mark-select').value, r.querySelector('.univer-app-gpa-score').value]),
    [['Алгоритмы', '5', '4', ''], ['Дискретная математика', '4', '3,33', ''], ['Психология', '3', '1,67', '60']]);
  // РК1 60 with РК2 still at 0 is a C- (60), not the F of «Сумма» 18, which counts the missing exam as 0; the site's own
  // handler counts all three.
  assert.equal(p.d.getElementById('resultCell').textContent, ((4 * 5 + 3.33 * 4 + 1.67 * 3) / 12).toFixed(2));
  assert.equal(notes(p)[0], 'вклад 4 × 5 = 20');
  assert.equal(notes(p)[2], 'итога ещё нет · вклад 1,67 × 3 = 5,01');
  assert.equal(records(p)[2].querySelector('.univer-app-gpa-sum').textContent, 'вклад 1,67 × 3 = 5,01', 'the sum is one piece: it never breaks across lines');
  assert.equal(records(p)[2].querySelector('.univer-app-gpa-note').title, 'По текущим баллам: РК1 60');
  assert.equal(records(p)[0].querySelector('.univer-app-gpa-note').hasAttribute('title'), false);
  assert.equal(p.d.querySelector('.univer-app-gpa-credits').textContent, 'из 12 кредитов');
  assert.equal(p.d.querySelector('.univer-app-gpa-status').textContent, 'Заполнено из текущей аттестации: 3 дисциплины. Меняйте любую оценку, чтобы посмотреть, что получится. Итога ещё нет у 1 дисциплины: буква поставлена по текущим баллам.');
  assert.equal(p.d.querySelector('.univer-app-gpa-fill').textContent, 'Обновить из аттестации');
  // A course from the attestation reads as text; empty rows are out of sight until «Добавить дисциплину».
  assert.equal(rows[0].querySelector('.univer-app-gpa-name').textContent, 'Алгоритмы');
  assert.equal(rows[0].querySelector('input[type=text]').style.display, 'none');
  assert.equal(shownRows(p).length, 3);
  p.d.querySelector('.univer-app-gpa-add').click();
  assert.equal(shownRows(p).length, 4);
  assert.equal(p.d.activeElement, rows[3].querySelector('input[type=text]'));
  assert.notEqual(rows[3].querySelector('input[type=text]').style.display, 'none');
  // «Обновить» reads again.
  await fill(p); assert.equal(p.asked.length, 2);
  p.close();
});

test('midterms set so far are averaged; a letter the site list lacks, and a course with no scores, say why', async () => {
  const rows = '<tr><td>Политология</td><td>2</td><td>40</td><td>0</td><td>0</td><td>16</td><td>0</td><td>F</td><td>неуд.</td></tr>' +
    '<tr><td>Логика</td><td>3</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>F</td><td>неуд.</td></tr>' +
    '<tr><td>Социология</td><td>2</td><td>87</td><td>90</td><td></td><td>53</td><td>0</td><td>FX</td><td>неуд.</td></tr>';
  const p = page(attestation(rows)); apply(p); await settle();
  assert.deepEqual(notes(p).slice(0, 3), ['итога ещё нет · FX (0,5) нет в списке сайта: строка не считается',
    'Ни итога, ни баллов ещё нет: выберите оценку или введите балл', 'итога ещё нет · вклад 3,33 × 2 = 6,66']);
  assert.equal(records(p)[1].querySelector('.mark-select').value, '');
  assert.equal(records(p)[2].querySelector('.univer-app-gpa-score').value, '89');
  p.close();
});

test('what the student typed before the attestation came back is not overwritten', async () => {
  let release; const answer = new Promise(resolve => { release = resolve; });
  const p = page(attestation(done)); p.w.fetch = async (url, options) => { p.asked.push([url, options]); await answer; return { ok: true, status: 200, text: async () => attestation(done) }; };
  apply(p); await tick();
  const credit = records(p)[0].querySelector('.credit-input');
  credit.value = '7'; const event = new p.w.Event('input', { bubbles: true }); require('jsdom/lib/jsdom/living/generated/utils').implForWrapper(event).isTrusted = true; credit.dispatchEvent(event);
  release(); await settle();
  assert.equal(credit.value, '7');
  assert.equal(records(p)[0].querySelector('input[type=text]').value, '');
  p.close();
});
test('an oversized attestation response is refused before its body is read', async () => {
  const p = page(attestation(done));
  let reads = 0;
  p.w.fetch = async (url, options) => {
    p.asked.push([url, options]);
    return { ok: true, status: 200, headers: { get: () => String(4 * 1024 * 1024 + 1) },
      text: async () => { reads++; return attestation(done); }, arrayBuffer: async () => { reads++; return new ArrayBuffer(0); } };
  };
  apply(p); await settle();
  assert.equal(reads, 0);
  assert.match(p.d.querySelector('.univer-app-gpa-status').textContent, /Не удалось прочитать аттестацию/);
  p.close();
});

test('an untrusted click reads nothing, and a sign-in page is said, not filled', async () => {
  const p = page('<form id="login_frm"></form>'); apply(p); await settle();
  assert.equal(p.asked.length, 1);
  assert.match(p.d.querySelector('.univer-app-gpa-status').textContent, /войдите на сайт заново/);
  p.d.querySelector('.univer-app-gpa-fill').click(); await tick();
  assert.equal(p.asked.length, 1);
  assert.equal(records(p)[0].querySelector('input[type=text]').value, '');
  assert.equal(shownRows(p).length, 1);
  p.close();
});

test('a 0–100 score picks the letter from the page scale; FX is not in the site list and is not counted', async () => {
  const p = page(''); apply(p); await settle();
  const [first, second] = records(p);
  typeIn(p, first.querySelector('.credit-input'), '5');
  const score = first.querySelector('.univer-app-gpa-score');
  typeIn(p, score, '91'); await tick();
  assert.equal(first.querySelector('.mark-select').value, '3,67');
  assert.equal(p.d.getElementById('resultCell').textContent, '3.67');
  typeIn(p, score, '40'); await tick();
  assert.equal(first.querySelector('.mark-select').value, '');
  assert.equal(notes(p)[0], 'FX (0,5) нет в списке сайта: строка не считается');
  typeIn(p, score, '101'); await tick();
  assert.equal(notes(p)[0], 'Балл — целое число от 0 до 100');
  // A letter chosen by hand drops a score that says otherwise.
  typeIn(p, score, '96'); await tick();
  const select = first.querySelector('.mark-select'); typeIn(p, select, '2', 'change'); await tick();
  assert.equal(score.value, '');
  assert.equal(notes(p)[0], 'вклад 2 × 5 = 10');
  typeIn(p, second.querySelector('input[type=text]'), 'Без кредитов'); await tick();
  assert.equal(notes(p)[1], 'Не считается: укажите кредиты');
  typeIn(p, second.querySelector('.credit-input'), '3'); await tick();
  assert.equal(notes(p)[1], 'Не считается: выберите оценку или введите балл');
  typeIn(p, second.querySelector('.mark-select'), '0', 'change'); await tick();
  assert.equal(notes(p)[1], 'Калькулятор сайта не считает F (0)');
  // A blank choice drops a score that would say otherwise.
  typeIn(p, score, '90'); await tick();
  select.selectedIndex = 0; select.dispatchEvent(new p.w.Event('change', { bubbles: true })); await tick();
  assert.equal(score.value, '');
  p.close();
});

test('«Убрать» moves the rows below up and the site counts again; Original removes every addition', async () => {
  const p = page(attestation(done)); apply(p); await settle();
  trustedClick(p.w, records(p)[0].querySelector('.univer-app-gpa-remove')); await tick();
  assert.deepEqual(records(p).slice(0, 3).map(r => r.querySelector('input[type=text]').value), ['Дискретная математика', 'Психология', '']);
  assert.equal(records(p)[0].querySelector('.univer-app-gpa-name').textContent, 'Дискретная математика');
  assert.equal(p.d.getElementById('resultCell').textContent, ((3.33 * 4 + 1.67 * 3) / 7).toFixed(2));
  assert.equal(p.d.querySelector('.univer-app-gpa-credits').textContent, 'из 7 кредитов');
  assert.equal(shownRows(p).length, 2);
  const toggle = p.d.querySelector('.univer-app-gpa-scale-toggle'), scale = p.d.getElementById('scale');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false'); assert.ok(scale.hasAttribute('data-univer-gpa-folded'));
  toggle.click(); assert.equal(toggle.getAttribute('aria-expanded'), 'true'); assert.ok(!scale.hasAttribute('data-univer-gpa-folded'));
  // The total is a strip across the table at the window's bottom edge, so no course name stands under a small floating box.
  const bar = p.d.getElementById('resultCell').parentElement;
  assert.deepEqual([bar.style.width, bar.style.bottom], ['100%', '0px']);
  apply(p, false);
  assert.equal(bar.getAttribute('style'), null);
  assert.equal(p.d.querySelectorAll('[class*=univer-app-gpa],[data-univer-gpa-folded],[data-univer-gpa-line],#univer-gpa-style').length, 0);
  assert.equal(records(p).filter(r => r.getAttribute('style')).length, 0);
  assert.equal(records(p)[0].querySelector('input[type=text]').getAttribute('style'), 'width:100%;');
  assert.equal(records(p)[0].querySelector('input[type=text]').value, 'Дискретная математика');
  p.close();
});

test('Kazakh and English words', async () => {
  const p = page(attestation(done)); apply(p, true, 'kz'); await settle();
  assert.equal(p.d.querySelector('.univer-app-gpa-fill').textContent, 'Аттестациядан жаңарту');
  assert.equal(p.d.querySelector('.univer-app-gpa-credits').textContent, '12 кредиттен');
  apply(p, true, 'en');
  assert.equal(p.d.querySelector('.univer-app-gpa-scale-toggle').textContent, 'Grading scale');
  assert.equal(p.d.querySelector('.univer-app-gpa-add').textContent, 'Add a course');
  assert.equal(p.d.querySelector('.univer-app-gpa-credits').textContent, 'of 12 credits');
  assert.equal(notes(p)[1], 'share 3.33 × 4 = 13.32');
  assert.equal(notes(p)[2], 'no final grade yet · share 1.67 × 3 = 5.01');
  p.close();
});