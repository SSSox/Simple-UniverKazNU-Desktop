const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// The site's smaller pages, shaped like the live ones of 22 Dec 2026; every name, number and date is made up.
const read = name => fs.readFileSync('src/Univer.Desktop/Assets/' + name, 'utf8');
const scripts = ['page-common.js', 'study-pages.js', 'page-polish.js', 'site-pages.js', 'univer-layout.js', 'shortcuts.js', 'desktop.js'].map(read);
const row = (kind, cls, html, extra = '') => `<tr class="${kind}"${extra}><td class="lt"></td><td class="${cls}">${html}</td><td class="rt"></td></tr>`;
const panel = (title, ...rows) => `<table class="mt"><tbody>${title === null ? '' : row('top', 'ct', title)}${rows.join('')}</tbody></table>`;
const grid = (rows, attrs = '') => `<table class="inner" ${attrs}><tbody>${rows.map(r => typeof r === 'string' ? r : '<tr>' + r.map(c => /^<t[hd]/.test(c) ? c : `<td>${c}</td>`).join('') + '</tr>').join('')}</tbody></table>`;
const heads = list => '<tr>' + list.map(h => `<th>${h}</th>`).join('') + '</tr>';

function page(body, path, setup) {
  const dom = new JSDOM('<!doctype html><html><head></head><body>' + (setup?.stray || '') + '<table class="wrappertable"><tr id="l1"><td></td></tr><tr id="l2"><td></td></tr><tr id="l3"><td></td></tr><tr id="l4"><td><table class="inner"><tr><td class="left"></td><td class="center">' +
    body + '</td></tr></table></td></tr><tr id="l5"><td></td></tr></table></body></html>', { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.jQuery = () => ({ bind() {} }); w.__univerNative = () => {}; w.CSS = { supports: () => true };
  w.Element.prototype.scrollIntoView = function () { w.scrolled = this; };
  scripts.forEach(script => w.eval(script));
  const all = (s, root) => Array.from((root || d).querySelectorAll(s));
  const hidden = node => !!node.closest('[data-univer-site=off]');
  const said = node => (node.getAttribute('data-univer-site-text') ?? node.textContent).replace(/\s+/g, ' ').trim();
  return { w, d, all, hidden, said, one: s => d.querySelector(s), apply: (on = true, lang = 'ru') => w.__univerDesktop.apply(on, false, lang) };
}
// Original takes back every attribute and node; a settled page is not written to.
function settles(p) {
  p.apply(); const before = p.one('#l4').innerHTML; p.w.__univerSiteV1.apply('ru'); assert.equal(p.one('#l4').innerHTML, before, 'a second pass writes nothing');
}
function restores(p) {
  p.apply(false);
  assert.equal(p.all('[data-univer-site],[data-univer-site-text],[class*=univer-app-site],#univer-site-style').length, 0);
  p.w.close();
}

const SERVICES = [['30', 'Справка об обучении'], ['46', 'Справка(приложение 2)'], ['23', 'ОТЧИСЛЕНИЕ. (Перед тем как подать заявку "Отчисление", нужен обходной лист (бегунок))'], ['50', 'Обходной лист'], ['24', 'Продление отпуска'],
  ['66', 'Повторное изучение (Повторный курс)'], ['33', 'Заявка на общежитие'], ['64', 'Пререквизиты (30 ECTS) для докторантов'], ['999', 'Новая услуга']];
const servicePage = () => page(panel('Список услуг', row('mid', 'tt', '<table class="inner"><thead><tr><th>#</th><th>Услуга</th><th></th></tr></thead><tbody>' +
  SERVICES.map(([id, name], i) => `<tr class="link" id="${id}"><td>${i + 1}</td><td>${name}</td><td><a href="/ssc/StatementPage?serviceId=${id}&stepId=1">Подать заявку</a></td></tr>`).join('') + '</tbody></table>')), '/ssc/UserServiceList');

test('services: names without numbers and capitals, a remark on its own line, topics narrow the list', () => {
  const p = servicePage(); settles(p);
  const rows = p.all('tr.link'), names = rows.map(r => p.said(r.cells[1]).replace(/(Приложение|Перед|Повторный курс).*$/, m => ''));
  assert.deepEqual([names[0], names[1], names[2], names[5], names[7]], ['Справка об обучении', 'Справка', 'Отчисление', 'Повторное изучение', 'Пререквизиты (30 ECTS) для докторантов']);
  assert.equal(rows[1].cells[1].querySelector('small').textContent, 'Приложение 2');
  assert.match(rows[2].cells[1].querySelector('small').textContent, /^Перед тем как .* \(бегунок\)$/);
  assert.ok(rows.every(r => p.hidden(r.cells[0]) && !p.hidden(r.cells[2])));
  const chips = p.all('.univer-app-site-chips button');
  assert.deepEqual(chips.map(b => b.textContent), ['Все9', 'Справки и документы2', 'Академический отпуск1', 'Отчисление и мобильность2', 'Учёба2', 'Личное и быт1']);
  chips[1].click();
  assert.deepEqual(rows.filter(r => !p.hidden(r)).map(r => r.id), ['30', '46']);
  assert.equal(chips[1].getAttribute('aria-pressed'), 'true');
  // Typing looks through every topic.
  const input = p.one('.univer-app-service-search'); input.value = 'общежитие'; input.dispatchEvent(new p.w.Event('input', { bubbles: true }));
  assert.equal(chips[0].getAttribute('aria-pressed'), 'true');
  assert.deepEqual(rows.filter(r => !p.hidden(r) && !r.classList.contains('univer-app-service-hidden')).map(r => r.id), ['33']);
  chips[4].click(); assert.equal(input.value, ''); assert.deepEqual(rows.filter(r => !p.hidden(r) && !r.classList.contains('univer-app-service-hidden')).map(r => r.id), ['66', '64']);
  restores(p);
});

test('services with ids nobody has seen keep the whole list and show no topics', () => {
  const p = page(panel('Список услуг', row('mid', 'tt', grid(['<tr><th>#</th><th>Услуга</th><th></th></tr>'].concat(Array.from({ length: 9 }, (_, i) => `<tr class="link" id="9${i}0"><td>${i}</td><td>Услуга ${i}</td><td><a href="/x">Подать</a></td></tr>`))))), '/ssc/UserServiceList');
  p.apply(); assert.equal(p.all('.univer-app-site-chips').length, 0); assert.ok(p.all('tr.link').every(r => !p.hidden(r))); restores(p);
});

const requestRow = (id, note = '') => `<tr class="link" id="${id}"><td><input type="checkbox"></td><td>${id}</td><td>Факультет</td><td>1</td><td>Иванов И. И.</td><td>Справка об обучении</td><td>18.09.2026 17:59:10</td><td>Завершена</td><td>${note}</td></tr>`;
const requestPage = note => page(panel('Список заявок 1- 40 из 2', row('mid', 'ts', '<a class="lt" href="#" id="openButton">Открыть</a>'),
  row('mid', 'tt', '<table class="inner table_sort" id="tableStatement"><thead><tr><th></th><th>#</th><th>Факультет</th><th>Курс</th><th>Ф.И.О.</th><th>Услуга</th><th>Дата</th><th>Статус</th><th>Уведомления</th></tr></thead><tbody>' + requestRow(71) + requestRow(72, note) + '</tbody></table>')), '/ssc/StatementList');

test('requests: the service is a link to the request, the date is words, the student’s own data is left out', () => {
  const p = requestPage(); settles(p);
  assert.equal(p.said(p.one('tr.top td.ct')), 'Мои заявки: 2');
  const shown = Array.from(p.one('tr[id="71"]').cells).filter(c => !p.hidden(c));
  assert.equal(shown.length, 3); assert.equal(p.said(shown[1]), '18 сентября, 17:59');
  const link = shown[0].querySelector('a'); assert.equal(link.textContent, 'Справка об обучении'); assert.equal(link.getAttribute('href'), '/ssc/StatementPage?statementId=71');
  assert.ok(p.hidden(p.one('#openButton')));
  restores(p);
  const noted = requestPage('Готово'); noted.apply(); assert.ok(!noted.hidden(noted.one('tr[id="72"]').cells[8]), 'a notice keeps its column'); noted.w.close();
});

const step = (n, name, who, result, color, note) => `<div class="stepResult stepNum${n}"><div class="stepId">${n}</div><div class="rowItem"><b>${name}</b></div>${who ? `<div class="rowItem">Пользователь: <b>${who}</b></div>` : ''}<div class="rowItem">Дата: <b>18.09.2026 18:19</b></div><div class="rowItem">Результат действия: <span style="color:${color}">${result}</span></div>${note ? `<div class="rowItem">Уведомление: ${note}</div>` : ''}<div style="clear:both;"></div></div>`;
const statementPage = field => page(panel('Заявка - Справка об обучении (Маршрут: Справка об обучении)', row('mid', 'tt',
  '<div class="stepResult"><div class="rowItem"><b>Информация по заявке</b></div><div class="rowItem"><b>Услуга:</b> Справка</div><div class="rowItem"><b>Инициатор заявки:</b> Иванов И. И.</div><div class="rowItem"><b>Дата создания:</b> 18.09.2026 17:59</div><div class="rowItem"><b>Статус заявки:</b> Завершена</div><br></div>' +
  step(1, 'Инициализация заявки', 'Иванов И. И. (Студент)', 'Принято', 'green') + step(2, 'Уведомление 2', '', 'Отклонено', 'red', 'Заберите: в кабинете 3') +
  `<table class="blocks"><tbody><tr><td class="blockTd1"><b></b></td><td class="blockTd2"><div class="field"><b>Факультет:</b><br>Механико-математический</div><div class="field"></div><div class="field"><b>Справка:</b><br><a href="/ssc/FileGet?fileId=5"><b>Reference</b></a></div>${field || ''}</td></tr></tbody></table>`)), '/ssc/StatementPage?statementId=71', { stray: '<b>Статус студента:</b><br>обучается' });

test('one request: its state and the finished paper first, then the steps in words', () => {
  const p = statementPage(); settles(p);
  assert.equal(p.said(p.one('tr.top td.ct')), 'Справка об обучении');
  const info = p.one('[data-univer-site=info]');
  assert.deepEqual(Array.from(info.children).filter(n => !p.hidden(n)).map(p.said), ['Подана 18 сентября, 17:59', 'Завершена', 'Скачать: Справка']);
  assert.equal(info.querySelector('a').getAttribute('href'), '/ssc/FileGet?fileId=5');
  const steps = p.all('[data-univer-site=step]').map(s => Array.from(s.children).filter(n => !p.hidden(n)).map(p.said));
  assert.deepEqual(steps, [['1', 'Заявка подана', 'Иванов И. И. (Студент)', '18 сентября, 18:19', 'Принято'], ['2', 'Уведомление', '18 сентября, 18:19', 'Отклонено', 'Заберите: в кабинете 3']]);
  assert.deepEqual(p.all('[data-univer-site^=state-]').map(n => n.dataset.univerSite), ['state-done', 'state-done', 'state-fail']);
  assert.deepEqual(p.all('.univer-app-site-heading').map(n => n.textContent), ['Ход заявки', 'Данные заявки']);
  assert.equal(p.one('.univer-app-site-stray').hidden, true); assert.match(p.one('.univer-app-site-stray').textContent, /обучается/);
  p.apply(false); assert.equal(p.d.body.firstChild.nodeName, 'B', 'the server’s line goes back where it was'); assert.equal(p.all('[data-univer-site],[class*=univer-app-site]').length, 0); p.w.close();
  // A step the site refuses or sends back holds a word of success and is not one; a row it adds under the state stays readable.
  const refused = (state, extra = '') => { const q = page(panel('Заявка - Справка (Маршрут: Справка)', row('mid', 'tt', '<div class="stepResult"><div class="rowItem"><b>Информация по заявке</b></div><div class="rowItem"><b>Услуга:</b> Справка</div><div class="rowItem"><b>Инициатор заявки:</b> Иванов И. И.</div><div class="rowItem"><b>Дата создания:</b> 18.09.2026 17:59</div><div class="rowItem"><b>Статус заявки:</b> ' + state + '</div>' + extra + '</div>' + step(1, 'Утверждение', '', state, 'red'))), '/ssc/StatementPage?statementId=72'); q.apply(); return q; };
  const back = refused('Не одобрена', '<div class="rowItem">Причина: нет подписи</div>'), box = back.one('[data-univer-site=info]');
  assert.deepEqual(back.all('[data-univer-site^=state-]').map(n => n.dataset.univerSite), ['state-wait', 'state-fail']);
  assert.deepEqual(Array.from(box.children).filter(n => !back.hidden(n)).map(back.said), ['Подана 18 сентября, 17:59', 'Не одобрена', 'Причина: нет подписи']); back.w.close();
  const late = refused('Отклонена: не приложен документ', '<div class="rowItem">Срок исполнения: 25.09.2026</div>');
  assert.deepEqual(late.all('[data-univer-site^=state-]').map(n => n.dataset.univerSite), ['state-fail', 'state-fail'], 'a refusal with its reason is a refusal');
  assert.equal(late.said(late.all('[data-univer-site=info]>.rowItem').pop()), 'Срок исполнения: 25.09.2026', 'only the day of sending is called that'); late.w.close();
  const rework = refused('Отправлена на доработку'); assert.equal(rework.one('[data-univer-site^=state-]').dataset.univerSite, 'state-wait'); rework.w.close();
  const form = statementPage('<div class="field"><b>Комментарий</b><input type="text"></div>'); form.apply();
  assert.equal(form.all('[data-univer-site=blocks]').length, 0, 'a form is left to the site'); form.w.close();
});

test('the advisor: what they are for, one line for what is missing', () => {
  const card = (a, b) => page(panel('Данные о моем эдвайзере', row('mid', 'ct', '<img src="/content/images/icons/info.png"> Уважаемый, <b>Иванов Иван</b>, на этой странице вы можете увидеть информацию о своем эдвайзере. Если вы забыли пароль, обратитесь к нему.'), row('brk', 'ct', 'Мой эдвайзер'),
    row('mid', 'tt', '<div class="inner">' + `<table class="inner"><tbody><tr><td><li>Ф.И.О.:</li></td><td><b>Петров Пётр</b></td><td><li>E-mail:</li></td><td><b>${a}</b></td></tr><tr><td><li>Рабочий телефон:</li></td><td><b>${b}</b></td><td></td><td></td></tr></tbody></table></div>`, ' id="group_list"')), '/student/advicer/');
  const p = card('', ''); settles(p);
  assert.equal(p.said(p.one('tr.top td.ct')), 'Мой эдвайзер'); assert.ok(p.hidden(p.one('tr.brk')));
  assert.match(p.one('[data-univer-site=words]').getAttribute('data-univer-site-text'), /^Эдвайзер помогает с учёбой/);
  assert.equal(p.one('.univer-app-site-missing').textContent, 'Не указано: E-mail, рабочий телефон'); restores(p);
  const full = card('a@b.kz', '1-23'); full.apply(); assert.equal(full.one('.univer-app-site-missing'), null); full.w.close();
});

const messagePage = (options = 1) => page(panel('Сообщения', row('mid', 'ts', '<a href="#" class="min lt" name="inbox" style="color: red;">Входящие</a><a href="#" class="min lt" name="outbox">Исходящие</a>'),
  row('mid', 'tt', `<form id="frm" class="mf"><table class="cols"><tbody><tr class="mes inbox"><td><label>Показать сообщения от:</label><select id="user_from">${'<option>1</option>'.repeat(options)}</select></td></tr></tbody></table></form>`),
  row('mid', 'tt', '<div class="inner scrool mid inbox mes" id="inbox"><table class="inner"><tbody><tr class="empty"><td colspan="2">Данные не найдены</td></tr></tbody></table></div>'),
  row('brk', 'ct', 'Форма поиска пользователя (адресата)'), row('mid', 'tt', '<form id="mes_frm" class="mf"><table class="cols"><tbody><tr><td><label>Категория</label><select id="who" name="who"><option>1</option><option>2</option></select></td></tr></tbody></table></form>'),
  row('brk', 'ct', 'Написать сообщение'), row('mid', 'tt', '<form id="send_message" class="mf"><table class="cols"><tbody><tr><td><div id="users"><ul><input type="radio" name="users"><b>Пользователи не найдены</b></ul></div><textarea id="newMessage"></textarea><input type="submit" id="sb_btn" value="Отправить"></td></tr></tbody></table></form>')), '/my/messages/index/');

test('messages: the letters first, writing one opens from a button and keeps what was typed', () => {
  const p = messagePage(); settles(p);
  assert.equal(p.said(p.one('#inbox td')), 'Сообщений пока нет'); assert.ok(p.hidden(p.one('#frm')), 'a filter of one choice');
  const button = p.one('.univer-app-site-compose'); assert.equal(button.textContent, 'Написать сообщение'); assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.ok(p.hidden(p.one('#send_message')) && p.hidden(p.one('#mes_frm')));
  button.click();
  assert.ok(!p.hidden(p.one('#send_message')) && !p.hidden(p.one('#mes_frm'))); assert.equal(p.d.activeElement.id, 'who'); assert.equal(button.textContent, 'Закрыть');
  assert.deepEqual(p.all('tr.brk td.ct').map(p.said), ['Кому написать', 'Сообщение']); assert.equal(p.said(p.one('#users b')), 'Сначала выберите, кому написать'); assert.ok(p.hidden(p.one('#users input')));
  p.one('#newMessage').value = 'Здравствуйте'; button.click(); button.click(); assert.equal(p.one('#newMessage').value, 'Здравствуйте');
  restores(p); const many = messagePage(3); many.apply(); assert.ok(!many.hidden(many.one('#frm'))); many.w.close();
});

const pair = (a, b) => `<td><li>${a}:</li></td><td>${b}</td>`;
const profilePage = () => page(panel('Студент Иванов И. И.', row('brk', 'ct', 'Обучение'), row('mid', 'tt', `<div class="inner"><table class="inner"><tbody><tr>${pair('Форма обучения', 'очная')}${pair('Уровень', 'бакалавриат')}</tr><tr>${pair('Код ИКТ', '')}${pair('BIK', '<span> </span>')}</tr><tr>${pair('Специализация', 'Не указана')}${pair('Дата защиты', '02.01.1753')}</tr><tr>${pair('Год окончания школы', '0')}${pair('Число детей', '0')}</tr></tbody></table></div>`),
  row('brk', 'ct', 'Студент'), row('mid', 'tt', `<div class="inner"><table class="inner"><tbody><tr><td><li><b>ID:</b></li></td><td><b>1</b></td><td rowspan="2"><img src="/p.png"></td></tr><tr>${pair('Фамилия: Фамилия', 'Иван')}</tr></tbody></table></div>`),
  row('brk', 'ct', 'Дополнительные поля'), row('mid', 'tt', `<div class="inner"><table class="inner"><tbody><tr>${pair('Номер сертификата', '')}${pair('Достижения', '')}</tr></tbody></table></div>`),
  row('brk', 'ct', 'Приказы'), row('mid', 'tt', '<div class="inner">' + grid([heads(['Курс', 'ID приказа', '№', 'Содержание']), ['1', '2', '3', 'Зачислить']]) + '</div>'),
  row('brk', 'ct', 'Награды и квоты'), row('mid', 'tt', '<div class="inner">' + grid([['Награды:'], ['<hr>'], ['<hr>Квоты:'], ['Сельская квота'], ['Взыскания:'], ['']]) + '</div>')), '/student/profile/');

test('the profile: filled pairs only, sections nobody filled are out, and one button brings every field back', () => {
  const p = profilePage(); settles(p);
  const button = p.one('.univer-app-site-more'); assert.equal(button.textContent, 'Показать незаполненные поля: 9');
  const sections = p.all('.univer-app-site-chips button'); assert.deepEqual(sections.map(b => b.textContent), ['Обучение', 'О студенте', 'Приказы', 'Награды и квоты']);
  assert.ok(p.hidden(p.all('tr.brk')[2])); assert.equal(p.all('[data-univer-site=photo] img').length, 1);
  assert.ok(!p.hidden(p.all('li').find(n => /Число детей/.test(n.textContent))), 'a zero is an answer unless it is a year');
  assert.ok(p.all('li').some(n => p.said(n) === 'Фамилия'), 'a label the site wrote twice is said once');
  assert.deepEqual(p.all('[data-univer-site=awards] td').filter(c => !p.hidden(c)).map(p.said), ['Квоты', 'Сельская квота']);
  sections[2].click(); assert.equal(p.w.scrolled, p.all('tr.brk')[3]);
  button.click(); assert.equal(p.all('[data-univer-site=off]').filter(n => !n.closest('[data-univer-site=awards]')).length, 0); assert.equal(button.textContent, 'Скрыть незаполненные поля'); assert.equal(p.all('[data-univer-site=blank],.up-none').length, 6); assert.deepEqual(p.all('.up-fact-value[data-univer-site-text]').map(p.said), ['–', '–', '–']); assert.ok(p.all('[data-univer-site=awards] td').map(p.said).includes('Награды: нет'));
  button.click(); assert.ok(p.hidden(p.all('tr.brk')[2]));
  p.w.__univerSiteV1.apply('kz'); assert.equal(p.all('.univer-app-site-chips button')[1].textContent, 'Студент туралы'); restores(p);
});

const DEBT = ['Заявка', 'Дисциплина', 'Кред.', 'РК1', 'РК2', 'ПА', 'Сумма', 'GPA', 'Букв.', 'трад.', 'курc (сем.)', 'Стоимость'];
const debtPage = (path, terms = 1) => page(panel('Повышение', row('mid', 'ct', `<table class="xp"><tbody><tr><td>${Array.from({ length: terms }, (_, i) => `<a class="a_sem" href="/student/gpaincrease/${i + 1}/">семестр ${i + 1}</a>`).join('')}</td></tr></tbody></table>`)) +
  panel('Список задолженностей студента', row('mid', 'tt', '<form id="order_add">' + grid([heads(DEBT).replace('<th>Заявка', '<th><input type="radio" id="order_0">Заявка'), ['<input type="radio">', 'История', '<select><option>5</option></select>', '89', '60', '28', '56', '0,5', 'FX', 'неуд.', '1 (1)', '150000 тг.<input type="hidden" value="1">'],
    '<tr><td colspan="12">Стоимость обучения за 1 год составляет: 1050000 тенге</td></tr>', '<tr><th><b>GPA- 1,46</b></th><th colspan="11">Освоено кредитов(за весь период обучения)- 14, обязательных. - 240</th></tr>']) + '</form>')), path);

test('debts, retakes and raising the GPA: headings, grades and money in words', () => {
  const p = debtPage('/student/failfx/'); settles(p);
  const rows = p.one('#order_add table').rows;
  assert.deepEqual(Array.from(rows[0].cells, p.said), ['Выбрать', 'Дисциплина', 'Кредиты', 'РК1', 'РК2', 'Экзамен', 'Итог', 'GPA', 'Буква', 'Оценка', 'Курс (семестр)', 'Стоимость']);
  assert.equal(p.said(rows[1].cells[9]), 'неудовлетворительно'); assert.equal(p.said(rows[1].cells[11]), '150 000 ₸'); assert.equal(p.said(rows[2].cells[0]), 'Стоимость обучения за 1 год составляет: 1 050 000 ₸');
  assert.deepEqual(Array.from(rows[3].cells, p.said), ['GPA: 1,46', 'Освоено кредитов (за весь период обучения): 14, обязательных: 240']);
  // A narrow window leaves out the grade in words, the course names stand at the left edge.
  for (const i of [0, 1]) { assert.equal(rows[i].cells[9].getAttribute('data-univer-site'), 'spelled'); assert.equal(rows[i].cells[1].getAttribute('data-univer-site'), 'course'); }
  assert.equal(rows[3].querySelectorAll('[data-univer-site=spelled],[data-univer-site=course]').length, 0);
  assert.match(p.one('.univer-app-site-lead').textContent, /^При FX пересдают только экзамен/); assert.ok(p.hidden(p.one('a.a_sem')), 'one term is no choice');
  assert.ok(!p.hidden(rows[1].cells[0].querySelector('input')) && !rows[1].cells[2].hasAttribute('data-univer-site-text')); restores(p);
  const raise = debtPage('/student/gpaincrease/', 3); raise.apply(); assert.equal(raise.one('.univer-app-site-lead'), null); assert.ok(!raise.hidden(raise.one('a.a_sem'))); raise.w.close();
});

test('the site\'s red words keep a readable red in the news and the memos only', () => {
  const p = page(panel('Сообщения', '<tr class="mid"><td class="lt"></td><td class="ts"><a name="inbox" class="min" style="color:red">Входящие</a></td><td class="rt"></td></tr>'), '/my/messages/index/'); p.apply();
  const rules = p.one('#univer-site-style').textContent.split('\n').filter(line => /color:red/.test(line));
  assert.equal(rules.length, 1); assert.match(rules[0], /#l4 :is\(\.univer-app-news-body,\.univer-app-memo\) :is\(\[style\*="color:red" i\]/); p.w.close();
});

test('distance courses: one heading with the term, no folder column, a course by its name and weeks by their days', () => {
  const list = page(panel('<span><a href="#">Назад</a> / <a href="">Список дисциплин 2026-2027 год Осенний Семестр</a></span>', row('mid', 'ts', '<a href="#" id="subjectShow_btn" class="lt">Открыть дисциплину</a><a href="/student/discussion/index/2025/2/" class="lt">Перейти к 2025-2026 году Весенний Семестр</a>'),
    row('brk', 'ct', '2026-2027 год Осенний Семестр'), row('mid', 'tt', '<div class="inner">' + grid(['<tr><th></th><th>Дисциплина</th></tr>', '<tr class="link" id="5"><td><img src="/f.png"></td><td>Физика (0)</td></tr>', '<tr class="link" id="6"><td><img src="/f.png"></td><td>Химия (3)</td></tr>']) + '</div>')), '/student/discussion/index/');
  settles(list);
  assert.equal(list.said(list.all('tr.top td.ct').pop()), 'Дисциплины · 2026–2027, осенний семестр'); assert.equal(list.said(list.one('td.ts a[href*="2025"]')), '← 2025–2026, весенний семестр');
  assert.ok(list.hidden(list.one('#subjectShow_btn')) && list.hidden(list.one('tr.brk')) && list.all('tr.link').every(r => list.hidden(r.cells[0])));
  assert.deepEqual(list.all('.univer-app-count').map(list.hidden), [true, false]); restores(list);
  const now = new Date(), stamp = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return [d.getDate(), d.getMonth() + 1].map(v => String(v).padStart(2, '0')).join('.') + '.' + d.getFullYear(); };
  const course = page(panel('<span><a href="/student/discussion/index/2026/1/">Список дисциплин 2026-2027 год Осенний Семестр</a> / <a href="/student/discussion/acpos/list/50/2026/1/">Список Уч. планов</a></span>', row('brk', 'ct', '2026-2027 год Осенний Семестр (Иностранный язык (B1))'),
    row('mid', 'tt', '<div class="inner scrool">' + grid(['<tr class="link" id="1"><td><img src="/w.png"></td><td>1</td><td>01.09.2026 00:00-06.09.2026 00:00</td><td>0</td><td>2</td></tr>', `<tr class="link" id="2"><td><img src="/w.png"></td><td>2</td><td>${stamp(-1)} 00:00-${stamp(1)} 00:00</td><td>4</td><td>0</td></tr>`]) + '</div>')), '/student/discussion/acpos/week/list/77/50/2026/1/');
  settles(course);
  assert.equal(course.one('tr.brk td.ct').getAttribute('data-univer-site-text'), 'Иностранный язык (B1)'); assert.equal(course.one('tr.brk small').textContent, '2026–2027, осенний семестр');
  assert.deepEqual(course.all('tr.top a').map(course.said), ['Все дисциплины', 'Учебные планы']);
  const [one, two] = course.all('tr.link'); assert.deepEqual(Array.from(one.cells).slice(1).map(course.said), ['1 неделя', '1–6 сентября', '', 'Задания: 2']);
  assert.match(course.said(two.cells[2]), / · сейчас$/); assert.equal(course.said(two.cells[3]), 'Материалы: 4'); assert.equal(two.dataset.univerSite, 'now'); assert.equal(one.hasAttribute('data-univer-site'), false); restores(course);
});

test('the page’s own term is named only when both neighbours agree on it', () => {
  const at = (a, b, path = '/student/contract/list/') => { const p = page(panel('Договоры', row('mid', 'ts', `<a class="lt" href="#">${a}</a><a class="rt" href="#">${b}</a>`), row('mid', 'tt', grid(['<tr><th>Название</th><th>Дата</th></tr>', '<tr class="empty"><td colspan="2">Данные не найдены</td></tr>']))), path);
    p.apply(); assert.deepEqual(p.all('td.ts>a').map(x => /^← 2|→$/.test(p.said(x))), [true, true]); const got = [p.one('.univer-app-site-period')?.textContent || '', p.said(p.one('tr.empty td'))]; p.w.close(); return got; };
  assert.deepEqual(at('2025-2026 год', '2027-2028 год'), ['2026–2027 учебный год', 'Договоров за 2026–2027 учебный год нет']);
  assert.deepEqual(at('2025-2026 год', '2026-2027 год'), ['', 'Договоров пока нет']);
  assert.deepEqual(at('2025-2026 год Весенний Семестр', '2026-2027 год Весенний Семестр', '/student/practik/indexlist/'), ['2026–2027, осенний семестр', 'Практики в этом семестре нет']);
  assert.equal(at('2026-2027 год Осенний Семестр', '2027-2028 год Осенний Семестр', '/student/practik/indexlist/')[0], '2026–2027, весенний семестр');
  assert.equal(at('2025-2026 год Летний Семестр', '2026-2027 год Весенний Семестр', '/student/practik/indexlist/')[0], '');
});

test('the schedule and the tests are headed by their name, the term of the caption stands between the arrows', () => {
  const at = (path, caption) => page(panel(caption, row('mid', 'ts', '<a class="lt" href="#">2025-2026 год Весенний Семестр</a><a class="rt" href="#">2026-2027 год Весенний Семестр</a>'), row('mid', 'tt', grid([heads(['Время', 'ПН']), ['08:00', 'Урок']]))), path);
  const p = at('/student/myschedule/', '<a class="lt" href="/student/myschedule/">Расписание учебных занятий 2026-2027 год Осенний Семестр</a>'); settles(p);
  const title = () => p.said(p.one('[data-univer-site=heading]'));
  assert.equal(title(), 'Расписание занятий'); assert.equal(p.one('[data-univer-site=heading]').tagName, 'A', 'the link of the caption keeps working');
  const bar = Array.from(p.one('td.ts').children); assert.deepEqual(bar.map(n => n.className.replace(/ .*/, '')), ['lt', 'univer-app-site-period', 'rt']); assert.equal(bar[1].textContent, '2026–2027, осенний семестр');
  p.apply(true, 'kz'); assert.equal(title(), 'Сабақ кестесі'); p.apply(true, 'en'); assert.equal(title(), 'Class schedule'); restores(p);
  const t = at('/student/testlist/', 'Тесты на 2026-2027 год Осенний Семестр'); settles(t); assert.equal(t.said(t.one('tr.top td.ct')), 'Тесты'); assert.equal(t.one('.univer-app-site-period').textContent, '2026–2027, осенний семестр'); restores(t);
});

test('empty lists, news dates and the questions speak the page’s language', () => {
  const surveys = page(panel('Список проводимых в данный момент опросов студентов', row('mid', 'tt', grid(['<tr><th>Название</th><th>Тип</th></tr>', '<tr class="empty"><td colspan="2">Нет доступных анкет</td></tr>']))), '/student/rating/');
  surveys.apply(); assert.equal(surveys.said(surveys.one('tr.top td.ct')), 'Анкеты'); assert.equal(surveys.said(surveys.one('tr.empty td')), 'Сейчас анкет нет');
  surveys.apply(true, 'kz'); assert.equal(surveys.said(surveys.one('tr.empty td')), 'Қазір сауалнама жоқ'); surveys.apply(true, 'en'); assert.equal(surveys.said(surveys.one('tr.empty td')), 'No surveys right now'); restores(surveys);
  const news = page(panel('Новости', row('mid', 'tt', grid(['<tr class="news"><td><div class="date"><span class="day">3</span><br>12.2019</div></td><td><span class="header"><a href="/x">Новость</a></span></td></tr>']))), '/student/monrknews/');
  settles(news); assert.equal(news.said(news.one('.date')), '3 декабря 2019'); restores(news);
  const ask = page(`<table class="mt"><tbody>${row('top', 'ct', 'Часто задаваемые вопросы')}${Array.from({ length: 7 }, (_, i) => `<tr class="mid"><td class="ct"><a href="#">?</a>Вопрос ${i} ${i === 4 ? 'про пароль' : ''}</td></tr><tr class="asdfasd mid" id="${i}" style="display:none"><td class="tt">${grid(['<tr><th>Ответ:</th></tr>', [`Текст ${i}`]])}</td></tr>`).join('')}</tbody></table>`, '/my/faq/');
  settles(ask); const input = ask.one('.univer-app-site-search input'), questions = ask.all('.univer-app-faq-row'); assert.equal(questions.length, 7);
  input.value = 'ПАРОЛЬ'; input.dispatchEvent(new ask.w.Event('input')); assert.deepEqual(questions.map(q => !ask.hidden(q)), [false, false, false, false, true, false, false]);
  input.value = 'нет такого'; input.dispatchEvent(new ask.w.Event('input')); assert.equal(ask.one('.univer-app-site-search p').textContent, 'Таких вопросов нет'); restores(ask);
});

test('a note that is only a link is drawn as that link', () => {
  const p = page(panel('Личные данные', row('mid', 'ct', '<img src="/content/images/icons/info.png"><a href="/content/files/guide.pdf">Руководство пользователя</a>') + row('mid', 'ct', '<img src="/content/images/icons/info.png"><b>Внимание.</b> <a href="/x">Подробнее</a>')), '/student/bachelor/'); settles(p);
  assert.deepEqual(p.all('td.up-note').map(n => n.getAttribute('data-univer-site')), ['link', null]); restores(p);
});

test('surveys: the page of explanation is one sentence, the site’s own words are one press away', () => {
  const text = '<img src="/content/images/icons/info.png"><b>Уважаемые студенты!</b><br>' + 'Мнение студентов имеет большое значение. '.repeat(9) + '<br>1 – Неудовлетворительно;<br>5 – Отлично;<br><b>Анкетирование проводится анонимно.</b>';
  const p = page(panel('Список проводимых в данный момент опросов студентов', row('mid', 'ct', text)), '/student/rating/'); settles(p);
  const note = p.one('td.up-note'), button = note.querySelector('button'); assert.match(p.said(note), /^Анкеты анонимные\./); assert.equal(button.textContent, 'Подробнее об анкетах');
  button.click(); assert.equal(note.hasAttribute('data-univer-site-text'), false); assert.equal(button.getAttribute('aria-expanded'), 'true'); restores(p);
});

test('course materials: a syllabus the site left without a name says so in the student’s language', () => {
  const link = (n, name) => `<a href="/student/interactive/syllabus/print/${n}/2">${name}</a>`;
  const p = page(panel('УМКД', row('mid', 'tt', '<div class="inner"><div><h4>Силлабус</h4>' + link(1, 'Физика') + link(2, ' ') + '</div></div>')), '/student/umkd/1/2/1');
  settles(p); const links = p.all('h4~a'); assert.deepEqual(links.map(p.said), ['Физика', 'Силлабус без названия']);
  p.w.__univerSiteV1.apply('kz'); assert.equal(p.said(links[1]), 'Атауы жоқ силлабус'); p.w.__univerSiteV1.apply('en'); assert.equal(p.said(links[1]), 'Syllabus without a name'); restores(p);
});

test('course materials: copies are named by their day, and the others wait once the student’s own syllabus is known', () => {
  const link = (n, name) => `<a href="/student/interactive/syllabus/print/${n}/2">${name}</a>`;
  const p = page(panel('УМКД', row('mid', 'tt', '<div class="inner"><div><h4>Силлабус</h4>' + link(1, 'Физика') + link(2, 'Физика Көшірме жасалған 25.09.2025 00:11:29 Көшірме жасалған 13.09.2026 18:53:15') + link(3, 'Физика Юрфак') + '</div></div>')), '/student/umkd/1/2/1');
  settles(p); const links = p.all('h4~a'); assert.deepEqual(links.map(p.said), ['Физика', 'Физика · копия от 13 сентября', 'Физика Юрфак']); assert.ok(links.every(a => !p.hidden(a)), 'without an own one every syllabus stays');
  links[0].classList.add('univer-app-syllabus-own'); p.w.__univerSiteV1.apply('ru'); const button = p.one('h4~.univer-app-site-more'); assert.equal(button.textContent, 'Другие силлабусы: 2'); assert.deepEqual(links.map(p.hidden), [false, true, true]);
  button.click(); assert.ok(links.every(a => !p.hidden(a))); links[0].classList.remove('univer-app-syllabus-own'); restores(p);
});
