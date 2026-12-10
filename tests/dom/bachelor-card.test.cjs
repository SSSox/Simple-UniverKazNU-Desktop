const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'Univer.Desktop', 'Assets', name), 'utf8');

// Бакалавр with the site's profile rows (synthetic student) above the study tables. #l4 is the page's row,
// its only cell is the content; overview.js draws the card at the top of that cell.
function bachelor(rows) {
  const html = '<body><table><tr id="l4"><td class="center">' +
    '<table class="mt"><tr><td>Группа</td></tr></table>' +
    '<table>' + rows + '</table></td></tr></table></body>';
  const dom = new JSDOM(html, {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window;
  w.fetch = async () => ({ok: true, status: 200, url: 'https://univer.kaznu.kz/student/myschedule/', text: async () => '<html><body></body></html>'});
  w.eval(read('page-common.js')); w.eval(read('overview.js'));
  w.__univerOverviewV1.apply();
  return {w, card: w.document.querySelector('.univer-app-overview-card'), close: () => w.close()};
}
// The schedule read finishes after the test body; let it settle before the window closes.
const settle = p => new Promise(r => p.w.setTimeout(r, 50));

test('the student card shows the name and programme from the page rows, above the day and grades', async () => {
  const p = bachelor('<tr><td>ФИО</td><td>Синтетический Иван Иванович</td></tr>' +
    '<tr><td>Образовательная программа</td><td>Синтетическая программа 000</td></tr>');
  try {
    assert.ok(p.card, 'card drawn');
    assert.equal(p.card.querySelector('.univer-app-overview-card-name').textContent, 'Синтетический Иван Иванович');
    assert.equal(p.card.querySelector('.univer-app-overview-card-programme').textContent, 'Синтетическая программа 000');
    const cell = p.card.parentElement;
    assert.equal(cell.firstElementChild, p.card, 'card is the first block of the page content');
    assert.ok(p.card.querySelector('.univer-app-overview-card-count'), 'classes-today line is present');
  } finally { await settle(p); p.close(); }
});

test('no name and no programme on the page means no card, and nothing is invented', async () => {
  const p = bachelor('<tr><td>Телефон</td><td>+7 000 000 00 00</td></tr>');
  try {
    assert.equal(p.card, null);
    assert.equal(p.w.document.querySelector('.univer-app-overview-card'), null);
  } finally { await settle(p); p.close(); }
});

test('an overlong value is not read as a name', async () => {
  const p = bachelor('<tr><td>ФИО</td><td>' + 'А'.repeat(200) + '</td></tr>');
  try {
    assert.equal(p.card, null, 'overlong value is refused');
  } finally { await settle(p); p.close(); }
});
