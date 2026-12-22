/* The site's smaller pages as a student reads them: services and requests, messages, the advisor, the profile, debts,
   distance courses, practice, contracts, news. Headings say what the page is, dates are words, empty fields and technical
   columns step aside, and an empty list says so in a sentence. The site's cells keep their own text: words are data
   attributes drawn by the style, and the few nodes added here are this module's own. release() takes everything back;
   nothing is requested and nothing is kept. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerSiteV1) return;
    var common = window.__univerCommonV1, clean = common.clean, ownRows = common.ownRows, setText = common.setText;
    var language = 'ru', style = null, marks = new Map(), wanted = null, nodes = new Map(), used = null, stray = null, listening = false;
    var NAMES = ['data-univer-site', 'data-univer-site-text'];
    // What the student opened or chose here; a document's own state, never kept.
    var topic = 'all', open = {compose:false, photo:false, blank:false, survey:false, syllabi:false}, faqQuery = '';

    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    function words() {
        return language === 'en' ? {
            terms:['autumn semester', 'spring semester', 'summer semester'], year:function (y) { return 'Academic year ' + y; }, now:'now',
            unnamed:'Name not given (No. {n})', named:{58:'Study trip'}, titles:{umkd:'Course materials', schedule:'Class schedule', tests:'Tests', services:'Services', requests:function (n) { return 'My requests' + (n ? ': ' + n : ''); }, advisor:'My advisor', advisorFiles:'Advisor’s files', surveys:'Surveys', courses:'Courses', debts:'Your debts', retakes:'Courses with FX', practice:'Practice', guide:'Guide'},
            topics:{all:'All', papers:'Certificates and documents', leave:'Academic leave', exit:'Withdrawal and mobility', study:'Studies', life:'Personal and daily life'}, topicLabel:'Service topics',
            empty:{contracts:function (p) { return p ? 'No contracts for ' + p.replace(/^A/, 'a') : 'No contracts yet'; }, practice:'No practice this semester', advisorFiles:'Your advisor has not uploaded any files yet', gpa:'You have not applied to raise your GPA', appeals:'You have not sent any appeals yet', messages:'No messages yet', midterm:'The Midterm schedule is not published yet', exams:'The exam schedule is not published yet', surveys:'No surveys right now', repeat:'You have not sent any requests yet'},
            sent:'Submitted', steps:'Progress', data:'Request details', download:'Download: ',
            step:['Request submitted', 'Approval', 'Automatic check', 'Notification'],
            advisor:'Your advisor helps with your studies and with Univer: contact them if you forget your password or something is unclear.', missing:'Not specified: ',
            compose:'Write a message', closeCompose:'Close', whom:'Who to write to', message:'Message', pick:'First choose who to write to',
            photo:'Photo requirements', photoNote:'This photo goes on your documents, so it has to meet the requirements below.',
            blank:function (n) { return 'Show empty fields: ' + n; }, hideBlank:'Hide empty fields', sections:'Profile sections',
            head:['Choose', 'Credits', 'Exam', 'Total', 'Letter', 'Grade', 'Year (semester)', 'Cost', 'GPA', 'RK1'], print:'Print',
            repeat:'Retaking a course means attending it again, with classes and an exam.', fx:'With FX you retake only the exam; you do not attend the course again.',
            open:'Open', allCourses:'All courses', plans:'Course plans', week:function (n) { return 'Week ' + n; }, materials:'Materials: ', tasks:'Tasks: ',
            igpa:'IGPA is made up of your grades (GPA), research (iROS) and community work (SSCI).', findQuestion:'Find a question', noQuestion:'No question matches your search',
            survey:'Surveys are anonymous. You rate a teacher from 1 (unsatisfactory) to 5 (excellent).', about:'More about surveys', docs:'Documents', copy:function (d) { return 'copy of ' + d; }, student:'About the student', nameless:'Syllabus without a name', others:function (n) { return 'Other syllabi: ' + n; }, hideOthers:'Hide other syllabi', noAwards:'None', noNews:'This item has no English text. Switch to Russian or Kazakh to read it.'} :
        language === 'kz' ? {
            terms:['күзгі семестр', 'көктемгі семестр', 'жазғы семестр'], year:function (y) { return y + ' оқу жылы'; }, now:'қазір',
            unnamed:'Атауы көрсетілмеген (№ {n})', named:{58:'Іссапарға жіберу'}, titles:{umkd:'ОӘК', schedule:'Сабақ кестесі', tests:'Тесттер', services:'Қызметтер', requests:function (n) { return 'Менің өтінімдерім' + (n ? ': ' + n : ''); }, advisor:'Менің эдвайзерім', advisorFiles:'Эдвайзер файлдары', surveys:'Сауалнамалар', courses:'Пәндер', debts:'Сіздің қарыздарыңыз', retakes:'FX алған пәндер', practice:'Тәжірибе', guide:'Нұсқаулық'},
            topics:{all:'Барлығы', papers:'Анықтамалар мен құжаттар', leave:'Академиялық демалыс', exit:'Оқудан шығу және ұтқырлық', study:'Оқу', life:'Жеке және тұрмыстық'}, topicLabel:'Қызмет тақырыптары',
            empty:{contracts:function (p) { return p ? p + ': шарттар жоқ' : 'Шарттар әлі жоқ'; }, practice:'Бұл семестрде тәжірибе жоқ', advisorFiles:'Эдвайзер әлі файл жүктемеген', gpa:'Сіз GPA көтеруге өтінім бермегенсіз', appeals:'Сіз әлі өтініш жібермегенсіз', messages:'Хабарламалар әлі жоқ', midterm:'Midterm кестесі әлі жарияланбаған', exams:'Емтихан кестесі әлі жарияланбаған', surveys:'Қазір сауалнама жоқ', repeat:'Сіз әлі өтінім бермегенсіз'},
            sent:'Берілген күні:', steps:'Өтінім барысы', data:'Өтінім деректері', download:'Жүктеп алу: ',
            step:['Өтінім берілді', 'Бекіту', 'Автоматты тексеру', 'Хабарлама'],
            advisor:'Эдвайзер оқу мен Univer бойынша көмектеседі: құпиясөзді ұмытсаңыз немесе түсініксіз жағдай болса, соған жүгініңіз.', missing:'Көрсетілмеген: ',
            compose:'Хабарлама жазу', closeCompose:'Жабу', whom:'Кімге жазасыз', message:'Хабарлама', pick:'Алдымен кімге жазатыныңызды таңдаңыз',
            photo:'Фотоға қойылатын талаптар', photoNote:'Бұл фото құжаттарға басылады, сондықтан ол төмендегі талаптарға сай болуы керек.',
            blank:function (n) { return 'Бос өрістерді көрсету: ' + n; }, hideBlank:'Бос өрістерді жасыру', sections:'Сауалнама бөлімдері',
            head:['Таңдау', 'Кредиттер', 'Емтихан', 'Қорытынды', 'Әріп', 'Баға', 'Курс (семестр саны)', 'Құны', 'GPA', 'АБ1'], print:'Басып шығару',
            repeat:'Қайта оқу кезінде пән сабақтарымен және емтиханымен басынан өтіледі.', fx:'FX болса, тек емтихан қайта тапсырылады, пәнді қайта оқу қажет емес.',
            open:'Ашу', allCourses:'Барлық пәндер', plans:'Оқу жоспарлары', week:function (n) { return n + '-апта'; }, materials:'Материалдар: ', tasks:'Тапсырмалар: ',
            igpa:'IGPA үлгерімнен (GPA), ғылымнан (iROS) және қоғамдық жұмыстан (SSCI) құралады.', findQuestion:'Сұрақты табу', noQuestion:'Іздеу бойынша сұрақ табылмады',
            survey:'Сауалнама анонимді. Оқытушыға 1-ден (қанағаттанарлықсыз) 5-ке дейін (өте жақсы) баға қойылады.', about:'Сауалнама туралы толығырақ', docs:'Құжаттар', copy:function (d) { return 'көшірме: ' + d; }, student:'Студент туралы', nameless:'Атауы жоқ силлабус', others:function (n) { return 'Басқа силлабустар: ' + n; }, hideOthers:'Басқа силлабустарды жасыру', noAwards:'Жоқ', noNews:'Бұл жаңалықтың қазақша мәтіні жоқ. Оқу үшін орысша нұсқасына ауысыңыз.'} : {
            terms:['осенний семестр', 'весенний семестр', 'летний семестр'], year:function (y) { return y + ' учебный год'; }, now:'сейчас',
            unnamed:'Название не указано (№ {n})', named:{58:'Командирование'}, titles:{umkd:'УМКД', schedule:'Расписание занятий', tests:'Тесты', services:'Услуги', requests:function (n) { return 'Мои заявки' + (n ? ': ' + n : ''); }, advisor:'Мой эдвайзер', advisorFiles:'Файлы эдвайзера', surveys:'Анкеты', courses:'Дисциплины', debts:'Ваши задолженности', retakes:'Предметы с FX', practice:'Практика', guide:'Инструкция'},
            topics:{all:'Все', papers:'Справки и документы', leave:'Академический отпуск', exit:'Отчисление и мобильность', study:'Учёба', life:'Личное и быт'}, topicLabel:'Темы услуг',
            empty:{contracts:function (p) { return p ? 'Договоров за ' + p + ' нет' : 'Договоров пока нет'; }, practice:'Практики в этом семестре нет', advisorFiles:'Эдвайзер пока не выложил файлов', gpa:'Вы ещё не подавали заявок на повышение GPA', appeals:'Вы ещё не отправляли обращений', messages:'Сообщений пока нет', midterm:'Расписания Midterm пока нет', exams:'Расписания экзаменов пока нет', surveys:'Сейчас анкет нет', repeat:'Вы ещё не подавали заявок'},
            sent:'Подана', steps:'Ход заявки', data:'Данные заявки', download:'Скачать: ',
            step:['Заявка подана', 'Утверждение', 'Автоматическая проверка', 'Уведомление'],
            advisor:'Эдвайзер помогает с учёбой и с Univer: обращайтесь к нему, если забыли пароль или что-то непонятно.', missing:'Не указано: ',
            compose:'Написать сообщение', closeCompose:'Закрыть', whom:'Кому написать', message:'Сообщение', pick:'Сначала выберите, кому написать',
            photo:'Требования к фото', photoNote:'Это фото печатают в документах, поэтому оно должно подходить под требования ниже.',
            blank:function (n) { return 'Показать незаполненные поля: ' + n; }, hideBlank:'Скрыть незаполненные поля', sections:'Разделы анкеты',
            head:['Выбрать', 'Кредиты', 'Экзамен', 'Итог', 'Буква', 'Оценка', 'Курс (семестр)', 'Стоимость', 'GPA', 'РК1'], print:'Печать',
            repeat:'При повторном изучении предмет проходят заново, с занятиями и экзаменом.', fx:'При FX пересдают только экзамен, заново проходить предмет не нужно.',
            open:'Открыть', allCourses:'Все дисциплины', plans:'Учебные планы', week:function (n) { return n + ' неделя'; }, materials:'Материалы: ', tasks:'Задания: ',
            igpa:'IGPA складывается из успеваемости (GPA), науки (iROS) и социальной работы (SSCI).', findQuestion:'Найти вопрос', noQuestion:'Таких вопросов нет',
            survey:'Анкеты анонимные. Преподавателя оценивают по шкале от 1 (неудовлетворительно) до 5 (отлично).', about:'Подробнее об анкетах', docs:'Документы', copy:function (d) { return 'копия от ' + d; }, student:'О студенте', nameless:'Силлабус без названия', others:function (n) { return 'Другие силлабусы: ' + n; }, hideOthers:'Скрыть другие силлабусы', noAwards:'Нет', noNews:'У этой новости нет текста на русском. Чтобы прочитать её, переключите язык на казахский.'};
    }

    // Every pass names the attributes it wants; end() writes only the differences, so a settled page is not touched.
    function say(node, value, role) { if (!node) return; var own = wanted.get(node); if (!own) wanted.set(node, own = {}); if (value != null) own['data-univer-site-text'] = value; if (role) own['data-univer-site'] = role; }
    function role(node, value) { say(node, null, value); }
    function off(node) { say(node, null, 'off'); }
    function isOff(node) { var own = wanted.get(node); return !!own && own['data-univer-site'] === 'off'; }
    function end() {
        marks.forEach(function (_, node) { if (!wanted.has(node)) NAMES.forEach(function (name) { if (node.hasAttribute(name)) node.removeAttribute(name); }); });
        wanted.forEach(function (own, node) { NAMES.forEach(function (name) {
            if (own[name] == null) { if (node.hasAttribute(name)) node.removeAttribute(name); } else if (node.getAttribute(name) !== own[name]) node.setAttribute(name, own[name]);
        }); });
        marks = wanted; wanted = null;
        nodes.forEach(function (node, key) { if (!used.has(key)) { node.remove(); nodes.delete(key); } });
        used = null;
    }
    // This module's own node under a name: made once, put where `place` says when it is not there, dropped by the pass that
    // no longer asks for it.
    function put(key, tag, className, place) {
        var node = nodes.get(key);
        if (!node) { node = document.createElement(tag); node.className = className; if (tag === 'button') node.type = 'button'; nodes.set(key, node); }
        used.add(key); place(node); return node;
    }
    function before(target) { return function (node) { if (node.nextElementSibling !== target || node.parentNode !== target.parentNode) target.before(node); }; }
    function after(target) { return function (node) { if (node.previousElementSibling !== target || node.parentNode !== target.parentNode) target.after(node); }; }
    function last(parent) { return function (node) { if (node.parentNode !== parent) parent.appendChild(node); }; }
    // A cell's own words, without the notes and links this module adds to it.
    function read(node) { return Array.from(node.childNodes).filter(function (n) { return n.nodeType !== 1 || !/univer-app-site/.test(n.className); }).map(function (n) { return n.textContent; }).join(' ').replace(/\s+/g, ' ').trim(); }
    function all(selector, root) { return Array.from((root || document).querySelectorAll(selector)); }
    function bare(node) { return !clean(node) && !node.querySelector('input,select,textarea,button,a,img,iframe'); }
    function titleCell(table) { var row = table && ownRows(table).find(function (r) { return r.classList.contains('top'); }); return row ? row.querySelector(':scope>td.ct') : null; }
    function mains() { return all('#l4 td.center>table.mt,#l4 td.center>form>table.mt').filter(function (t) { return !t.classList.contains('univer-app-empty-panel') && !t.hasAttribute('data-up-hidden'); }); }
    function animate(node) { window.__univerMotionUI?.reveal(node, 'content'); }

    // «2025-2026 год Весенний Семестр» → {year:2025, term:2}.
    function periodOf(text) {
        var m = /(\d{4})\s*[-–]\s*(\d{4})/.exec(text || ''); if (!m || +m[2] !== +m[1] + 1) return null;
        return {year:+m[1], term:/осен|күз|autumn|fall/i.test(text) ? 1 : /весен|көктем|spring/i.test(text) ? 2 : /летн|жаз|summer/i.test(text) ? 3 : 0};
    }
    function periodText(p) { var w = words(), years = p.year + '–' + (p.year + 1); return p.term ? years + ', ' + w.terms[p.term - 1] : w.year(years); }
    // The page's own term stands between the links to its neighbours. It is named only when both links agree on it: one
    // link alone can lead over a summer term.
    function between(links) {
        var a = periodOf(clean(links[0])), b = periodOf(clean(links[1])); if (!a || !b || !a.term !== !b.term || a.term === 3 || b.term === 3) return null;
        if (!a.term) return b.year - a.year === 2 ? {year:a.year + 1, term:0} : null;
        var from = a.year * 2 + a.term, to = b.year * 2 + b.term; if (to - from !== 2) return null;
        return {year:Math.floor(from / 2), term:from % 2 ? 2 : 1};
    }
    // Two pages name the term in a heading of their own («Расписание учебных занятий Осенний семестра на 2026-2027 учебный год»):
    // the heading says what the page is, the term stands between the links as on every other page.
    var NAMED = [[/^\/student\/myschedule(?:\/|$)/, 'schedule'], [/^\/student\/testlist\/?$/, 'tests']];
    function periods() {
        var found = null, path = location.pathname.toLowerCase(), named = NAMED.find(function (p) { return p[0].test(path); });
        // The arrow is part of the words: the site's own arrow stands in the text the words replace.
        all('#l4 td.ts>a:is(.lt,.rt)').forEach(function (a) { var p = periodOf(clean(a)); if (p) say(a, a.classList.contains('rt') ? periodText(p) + ' →' : '← ' + periodText(p)); });
        all('#l4 td.ts').forEach(function (cell, i) {
            var links = Array.from(cell.children).filter(function (a) { return a.tagName === 'A' && periodOf(clean(a)); }); if (links.length !== 2) return;
            var here = between(links); if (!here) return; found = found || here;
            var table = cell.closest('table.mt'), years = here.year + '-' + (here.year + 1);
            var caption = titleCell(table);
            if (named && caption && periodOf(clean(caption))) say(Array.from(caption.children).find(function (a) { return a.tagName === 'A' && periodOf(clean(a)); }) || caption, words().titles[named[1]], 'heading');
            // The table's own caption may name the term already.
            else if (table && all('tr:not(.top)>td.ct', table).concat(titleCell(table) || []).some(function (c) { return clean(c).replace(/\s*[-–]\s*/g, '-').indexOf(years) >= 0; })) return;
            setText(put('period' + i, 'span', 'univer-app-site-period', after(links[0])), periodText(here));
        });
        return found;
    }
    function dateText(day, month, year) { return month >= 1 && month <= 12 ? common.dayMonth(new Date(year, month - 1, day), language) : ''; }
    function moment(text) { return common.when(text, language); }
    // «01.09.2026 00:00-06.09.2026 00:00» → «1–6 сентября».
    function rangeText(text) {
        var m = common.stamps(text); if (m.length !== 2) return '';
        var a = m[0].at, b = m[1].at, say = function (d) { return common.dayMonth(d, language); };
        return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? a.getDate() + '–' + say(b) : say(a) + ' – ' + say(b);
    }
    function sentence(text) { return text.length > 6 && text === text.toLocaleUpperCase() && text !== text.toLocaleLowerCase() ? text.charAt(0) + text.slice(1).toLocaleLowerCase() : text; }
    function capital(text) { return text.charAt(0).toLocaleUpperCase() + text.slice(1); }
    // «факультеті:», «Level of Education::», «payment method»: a label starts with a capital and needs no colon.
    function label(text) { return capital(text.replace(/_/g, ' ').replace(/[\s:]+$/, '')); }

    // An empty list says what is missing instead of «Нет данных».
    function empties(text) {
        all('#l4 tr.univer-app-empty-row>td').forEach(function (cell) {
            say(cell, text);
            var rows = ownRows(cell.closest('table')); if (rows.length === 2 && rows[1] === cell.parentElement && Array.from(rows[0].cells).every(function (c) { return c.tagName === 'TH'; })) off(rows[0]);
        });
    }
    // «GPA- 1,46», «Освоено кредитов(за весь период обучения)- 14, обязательных. - 240»: the missing spaces and colons.
    function totals() {
        all('#l4 table.inner>tbody>tr>:is(td,th)').forEach(function (cell) {
            var text = clean(cell);
            if (!text || text.length > 170 || !/^(?:GPA|Grade Point Average|Освоено|Игерілген|Меңгерілген|Earned|Credits)/i.test(text) || !/\d$/.test(text) || cell.querySelector('input,select,button,a,table')) return;
            if (language === 'en') text = text.replace(/^Grade Point Average \(GPA\)\s*:?/i, 'GPA').replace(/уч\. год/g, 'academic year');
            var said = text.replace(/([^\s(])\(/g, '$1 (').replace(/\s+\)/g, ')').replace(/([^\d\s.])\.?\s*[-–]\s*(?=\d)/g, '$1: ');
            if (said !== clean(cell)) say(cell, said, 'total');
        });
    }

    // Services: the site's running number goes, a remark in brackets becomes a second line, and the topics narrow the list.
    var TOPICS = {papers:['52', '32', '56', '55', '47', '31', '59', '49', '51', '30', '46'], leave:['25', '24', '62', '18', '61'], exit:['20', '28', '43', '50', '23'],
        study:['66', '65', '64', '68', 'Tr1'], life:['44', '45', '33', '19', '58', '63', 'Tr2']};
    function topicOf(id) { return Object.keys(TOPICS).find(function (key) { return TOPICS[key].indexOf(id) >= 0; }) || ''; }
    function services(w) {
        var table = mains()[0], list = document.querySelector('.univer-app-service-table'); say(titleCell(table), w.titles.services); if (!list) return;
        var rows = ownRows(list).filter(function (r) { return r.id && r.cells.length === 3 && r.cells[0].tagName === 'TD'; }), count = {all:rows.length}, search = document.querySelector('.univer-app-service-search');
        if (search && search.value.trim()) topic = 'all';
        role(list, 'services'); role(list.closest('.univer-app-table-scroll'), 'plain'); ownRows(list).forEach(function (r) { if (r.cells[0]?.tagName === 'TH') off(r); });
        rows.forEach(function (row) {
            // The Kazakh and English lists leave a service without its name.
            if (!clean(row.cells[1])) { say(row.cells[1], w.named[row.id] || w.unnamed.replace('{n}', row.id)); }
            var own = topicOf(row.id), text = read(row.cells[1]), m = /^(.+?)\.?\s*\(([^()]+(?:\([^()]*\)[^()]*)*)\)$/.exec(text), name = sentence(m ? m[1] : text);
            count[own] = (count[own] || 0) + 1; off(row.cells[0]);
            if (topic !== 'all' && own !== topic) off(row);
            if (name !== text) say(row.cells[1], name, m ? 'named' : null);
            if (m) setText(put('service' + row.id, 'small', 'univer-app-site-note', last(row.cells[1])), capital(m[2]));
        });
        // Topics are the ids seen on the live list; a list of other ids shows no chips.
        if (rows.length < 8 || !Object.keys(TOPICS).some(function (key) { return count[key]; })) return;
        var bar = put('topics', 'div', 'univer-app-site-chips', before(search && search.parentNode === list.parentNode ? document.querySelector('.univer-app-service-empty') || list : list));
        bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', w.topicLabel);
        ['all'].concat(Object.keys(TOPICS)).filter(function (key) { return count[key]; }).forEach(function (key) {
            var chip = Array.from(bar.children).find(function (b) { return b.dataset.topic === key; });
            if (!chip) {
                chip = document.createElement('button'); chip.type = 'button'; chip.dataset.topic = key; chip.append(document.createElement('span'), document.createElement('small'));
                chip.addEventListener('click', function (event) {
                    var input = document.querySelector('.univer-app-service-search');
                    if (input && input.value) { input.value = ''; input.dispatchEvent(new Event('input', {bubbles:true})); }
                    topic = key; pass(); if (event.detail) animate(document.querySelector('.univer-app-service-table>tbody'));
                });
                bar.appendChild(chip);
            }
            setText(chip.firstChild, w.topics[key]); setText(chip.lastChild, String(count[key]));
            var pressed = String(topic === key); if (chip.getAttribute('aria-pressed') !== pressed) chip.setAttribute('aria-pressed', pressed);
        });
    }

    // Requests: the student's own faculty, year and name, the checkbox and empty notices say nothing new; the service is a
    // link to the request, and the date is in words.
    function requests(w) {
        var list = document.querySelector('#tableStatement') || document.querySelector('.univer-app-request-table'), rows = list ? ownRows(list).filter(function (r) { return /^\d+$/.test(r.id) && r.cells.length === 9; }) : [];
        var title = titleCell(mains()[0]); if (title) say(title, w.titles.requests(rows.length));
        if (!list || !rows.length) return;
        var bar = document.querySelector('#openButton'), noted = rows.some(function (r) { return !bare(r.cells[8]); });
        if (bar && bar.parentElement.children.length === 1) off(bar.closest('tr'));
        role(list, 'requests'); role(list.closest('.univer-app-table-scroll'), 'plain');
        ownRows(list).forEach(function (row) {
            if (row.cells.length !== 9) return;
            [0, 1, 2, 3, 4].concat(noted ? [] : [8]).forEach(function (i) { off(row.cells[i]); });
            if (rows.indexOf(row) < 0) return;
            var when = moment(clean(row.cells[6])), cell = row.cells[5]; if (when) say(row.cells[6], when);
            var link = put('request' + row.id, 'a', 'univer-app-site-open', last(cell)), href = '/ssc/StatementPage?statementId=' + row.id;
            if (link.getAttribute('href') !== href) link.setAttribute('href', href);
            role(cell, 'linked'); setText(link, read(cell));
        });
    }

    // The site names the steps of a request in Russian whatever the page's language is.
    var STEPS = ['Инициализация заявки', 'Утверждение', 'Системные действия/проверки', 'Уведомление'];
    function tone(text, node) {
        var color = node ? node.style.color : '';
        if (color !== 'green' && /отклон|отказ|аннул|reject|declin/i.test(text)) return 'fail';
        // «Не одобрена», «Отправлена на доработку» hold a word of success: neither is one.
        if (color !== 'green' && /(?:^|\s)(?:не|not)\s|доработ/i.test(text)) return color === 'red' ? 'fail' : 'wait';
        return color === 'green' || /заверш|выполн|принят|утвержд|отправл|одобр|complete|approved|done/i.test(text) ? 'done' : color === 'red' ? 'fail' : 'wait';
    }
    // One request: what it is and its state first, the finished paper beside it, then the steps and the submitted data.
    function statement(w) {
        // The server prints «Статус студента: …» before the page itself, over the header.
        var first = document.body.firstChild;
        while (first && first.nodeType === 3 && !first.data.trim()) first = first.nextSibling;
        if (!stray && first && first.nodeName === 'B' && /^Статус студента/i.test(clean(first))) {
            stray = document.createElement('div'); stray.className = 'univer-app-site-stray'; stray.hidden = true; document.body.insertBefore(stray, first);
            while (stray.nextSibling && (stray.nextSibling.nodeType === 3 || /^(B|BR)$/.test(stray.nextSibling.nodeName))) stray.appendChild(stray.nextSibling);
        }
        var boxes = all('#l4 .stepResult'), info = boxes.find(function (b) { return !b.querySelector('.stepId'); }), cell = info && info.parentElement; if (!info) return;
        var title = titleCell(info.closest('table.mt')), said = title && /^\S+\s*[-–]\s*(.+?)\s*\([^()]*:\s*[^()]*(?:\([^()]*\)[^()]*)*\)$/.exec(clean(title)); if (said) say(title, sentence(said[1]));
        role(info, 'info');
        Array.from(info.children).filter(function (row) { return !row.classList.contains('univer-app-site-file'); }).forEach(function (row, at) {
            var text = clean(row), when = moment(text);
            if (/^(статус|мәртебе|күй|status)/i.test(text)) { var state = text.replace(/^[^:]*:\s*/, ''); say(row, state, 'state-' + tone(state)); }
            // The box's name, the service, the sender and the day of sending come first; the first three repeat the page.
            else if (when && at < 4) say(row, w.sent + ' ' + when, 'when');
            // A row the site adds, such as a reason or a deadline, stays in its own words.
            else if (at < 3 || !text) off(row); else say(row, text, 'when');
        });
        boxes.filter(function (b) { return b !== info; }).forEach(function (box, i) {
            role(box, 'step'); if (!i) setText(put('steps', 'h2', 'univer-app-site-heading', before(box)), w.steps);
            Array.from(box.children).forEach(function (row, at) {
                if (row.classList.contains('stepId')) return;
                if (!row.classList.contains('rowItem')) { off(row); return; }
                var text = clean(row), value = text.replace(/^[^:]{1,40}:\s*/, ''), when = moment(text), result = row.querySelector('span[style*=color]');
                if (at === 1) { var name = text.replace(/\s+\d+$/, ''); say(row, w.step[STEPS.indexOf(name)] || text, 'name'); }
                else if (result) say(row, clean(result), 'state-' + tone(clean(result), result));
                else if (when && text.length < 40) say(row, when, 'when');
                else if (/^пользователь|^пайдаланушы|^user/i.test(text)) say(row, value, 'who');
                else say(row, value, 'note');
            });
        });
        var data = cell.querySelector('table.blocks'); if (!data || data.querySelector('input,select,textarea')) return;
        var box = data.closest('.univer-app-table-scroll') || data; role(data, 'blocks'); role(box === data ? null : box, 'plain');
        setText(put('data', 'h2', 'univer-app-site-heading', before(box)), w.data);
        all('.blockTd1', data).forEach(function (c) { if (bare(c)) off(c); });
        all('.field', data).forEach(function (field) { if (bare(field)) { off(field); return; } var name = field.querySelector(':scope>b'); if (name) say(name, label(clean(name)).replace(/\s+$/, '')); });
        all('a[href*="/ssc/FileGet"]', data).slice(0, 6).forEach(function (file, i) {
            var field = file.closest('.field'), name = field && field.querySelector(':scope>b'), link = put('file' + i, 'a', 'univer-app-site-file', last(info));
            if (link.getAttribute('href') !== file.getAttribute('href')) link.setAttribute('href', file.getAttribute('href'));
            setText(link, w.download + label(clean(name && !name.contains(file) ? name : file)));
        });
    }

    function advisor(w) {
        var row = document.querySelector('#group_list'), table = row && row.closest('table.mt'); if (!table) return;
        say(titleCell(table), w.titles.advisor);
        ownRows(table).forEach(function (r) { var note = r.querySelector(':scope>td.up-note'); if (note) say(note, w.advisor, 'words'); if (r.classList.contains('brk') && r.nextElementSibling === row) off(r); });
        all('.up-facts', row).forEach(function (facts) {
            var none = Array.from(facts.children).filter(function (f) { return f.querySelector('.up-none'); }); if (!none.length || none.length === facts.children.length) return;
            none.forEach(off);
            setText(put('missing', 'p', 'univer-app-site-missing', after(facts)), w.missing + none.map(function (f) { var t = clean(f.querySelector('.up-fact-label')); return /^[A-ZА-ЯӘІҢҒҮҰҚӨҺ][a-zа-яәіңғүұқөһ]/.test(t) ? t.charAt(0).toLocaleLowerCase() + t.slice(1) : t; }).join(', '));
        });
    }

    // Messages: the letters come first. The search for a person and the letter itself are one form behind one button.
    function messages(w) {
        empties(w.empty.messages);
        var who = document.querySelector('#mes_frm')?.closest('tr.mid'), letter = document.querySelector('#send_message')?.closest('tr.mid'), bar = document.querySelector('#l4 td.ts a[name=inbox]')?.parentElement;
        // A filter with one choice filters nothing.
        var filters = all('#frm tr.mes').filter(function (r) { var s = r.querySelector('select'); return s && s.options.length > 1; });
        all('#frm tr.mes').forEach(function (r) { if (filters.indexOf(r) < 0) off(r); });
        if (!filters.length && document.querySelector('#frm')) off(document.querySelector('#frm').closest('tr.mid'));
        if (bar) all('a[name=inbox],a[name=outbox]', bar).forEach(function (a) { if (capital(clean(a)) !== clean(a)) say(a, capital(clean(a))); });
        if (!who || !letter || !bar) return;
        var heads = [who, letter].map(function (r) { var p = r.previousElementSibling; while (p && !p.classList.contains('brk') && bare(p)) p = p.previousElementSibling; return p && p.classList.contains('brk') ? p : null; });
        if (heads[0]) say(heads[0].cells[0].matches('.ct') ? heads[0].cells[0] : heads[0].querySelector('.ct'), w.whom);
        if (heads[1]) say(heads[1].cells[0].matches('.ct') ? heads[1].cells[0] : heads[1].querySelector('.ct'), w.message);
        all('#users ul').forEach(function (list) {
            var said = list.querySelector('b'); if (list.querySelectorAll('input').length > 1 || !said || !/не найден|табылмады|not found|no users/i.test(clean(said))) return;
            off(list.querySelector('input')); say(said, w.pick);
        });
        var rows = [heads[0], who, heads[1], letter].filter(Boolean); if (!open.compose) rows.forEach(off);
        var button = put('compose', 'button', 'univer-app-site-compose', last(bar));
        setText(button, open.compose ? w.closeCompose : w.compose); button.setAttribute('aria-expanded', String(open.compose));
        if (!button.onclick) button.onclick = function (event) {
            open.compose = !open.compose; pass(); if (!open.compose) return;
            if (event.detail) rows.forEach(animate);
            (heads[0] || who).scrollIntoView({block:'nearest'}); document.querySelector('#who')?.focus({preventScroll:true});
        };
    }

    // The profile: label and value stand side by side, two pairs to a row, and what nobody filled in waits behind one button.
    var SECTION = {'Данные о документе, удостоверяющем личность':'Удостоверение личности', 'Данные об окончании учебного заведения перед поступлением в университет':'Образование до университета',
        'Дополнительные поля':'Дополнительно', 'Данные о родителях':'Родители', 'Служба в армии':'Воинский учёт',
        'Information on ID card':'ID card', 'Data on graduation from educational institution before entering university':'Education before university', 'Additional fields':'Other details',
        'Data on parents':'Parents'};
    // «Не указана», «,, , ,», «02.01.1753» (the database's empty date) and a school left in the year 0 are all «not filled in».
    function unset(value, name) { return /^(?:[\s,.;–—-]*|не\s+указан[оаы]?|неизвестно|көрсетілмеген|белгісіз|not\s+specified|unknown|\d{2}\.\d{2}\.(?:1753|0001)(?:\s.*)?)$/i.test(value) || value === '0' && /^(?:год|жыл|year)|жылы$/i.test(name); }
    // The site prints some names twice in one cell.
    function once(text) { var m = /^(.{6,}?)[\s:]*\1[\s:]*$/.exec(text); return m ? m[1] : text; }
    // «Награды:» above an empty line, once for each kind: a kind with nothing under it says so.
    function awards(table, w) {
        var rows = ownRows(table); if (rows.length < 4 || rows.some(function (r) { return r.cells.length !== 1; }) || !/:$/.test(clean(rows[0]))) return null;
        var shown = 0, hidden = 0; role(table, 'awards');
        rows.forEach(function (row, i) {
            if (!/:$/.test(clean(row))) { if (bare(row.cells[0])) off(row); else shown++; return; }
            var next = rows[i + 1], empty = !next || bare(next.cells[0]); say(row.cells[0], label(clean(row)) + (empty ? ': ' + w.noAwards.toLocaleLowerCase() : ''), empty ? 'blank' : 'label');
            if (empty) { hidden++; if (!open.blank) off(row); }
        });
        return {hidden:hidden, shown:shown};
    }
    function pairs(table) {
        var hidden = 0, shown = 0, labels = all('td>li', table);
        if (labels.length < 2 || table.matches('.univer-app-cards') || table.closest('[data-up-hidden]')) return null;
        role(table, 'pairs');
        ownRows(table).forEach(function (row) {
            var cells = Array.from(row.cells), i = 0;
            while (i < cells.length) {
                var cell = cells[i], next = cells[i + 1], named = !!cell.querySelector(':scope>li') || !!(next && clean(cell) && next.querySelector('select,input'));
                if (cell.rowSpan > 1 && cell.querySelector('img')) { role(cell, 'photo'); shown++; i++; continue; }
                if (!named) { if (bare(cell)) off(cell); else { role(cell, 'whole'); shown++; } i++; continue; }
                var li = cell.querySelector(':scope>li'), text = clean(cell), empty = !next || bare(next) || !next.querySelector('input,select,textarea,img') && unset(clean(next), text);
                if (empty) hidden++; else shown++;
                if (empty && !open.blank) { off(cell); if (next) off(next); }
                else { say(li || cell, once(label(text))); role(cell, 'label'); if (next) say(next, empty && !bare(next) ? '' : stampText(next), empty ? 'blank' : 'value'); }
                i += 2;
            }
        });
        return {hidden:hidden, shown:shown};
    }
    // «22.12.2026 4:23:35»: a cell that holds only a day and an hour says them as the other pages do.
    function stampText(cell) { var text = clean(cell); return !cell.querySelector(':not(span)') && /^[\d./]+\s+[\d:]+(?:\s*[AP]M)?$/i.test(text) && moment(text) || null; }
    function profile(w) {
        var table = mains()[0]; if (!table) return;
        var hidden = 0, sections = [];
        ownRows(table).forEach(function (head) {
            if (!head.classList.contains('brk')) return;
            var body = head.nextElementSibling; while (body && !body.classList.contains('brk') && !body.querySelector('td.tt')) body = body.nextElementSibling;
            if (!body || body.classList.contains('brk')) return;
            var cell = head.querySelector(':scope>td.ct'), text = label(clean(cell)), name = SECTION[text] || /^(?:Студент|Student)$/.test(text) && w.student || text, shown = 0, known = false;
            if (name !== clean(cell)) say(cell, name);
            all('table', body).forEach(function (t) { var got = awards(t, w) || pairs(t); if (got) { known = true; hidden += got.hidden; shown += got.shown; } else if (t.matches('.univer-app-cards')) { known = true; shown++; } });
            all('.up-facts', body).forEach(function (facts) {
                known = true;
                if (facts.children.length > 1) role(facts.closest('.inner'), 'whole');
                Array.from(facts.children).forEach(function (fact) {
                    var none = fact.querySelector('.up-none'), value = fact.querySelector('.up-fact-value');
                    if (!none && !unset(clean(value), clean(fact.querySelector('.up-fact-label')))) { shown++; var stamp = value && stampText(value); if (stamp) say(value, stamp); return; }
                    hidden++; if (!open.blank) off(fact); else if (!none) say(value, '–');
                });
                if (!open.blank && !Array.from(facts.children).some(function (f) { return !isOff(f); })) off(facts);
            });
            if (known && !shown && !open.blank) { off(head); off(body); } else sections.push({head:head, name:name});
        });
        if (hidden) {
            var button = put('blank', 'button', 'univer-app-site-more', after(table)); setText(button, open.blank ? w.hideBlank : w.blank(hidden)); button.setAttribute('aria-expanded', String(open.blank));
            if (!button.onclick) button.onclick = function (event) { open.blank = !open.blank; pass(); if (event.detail) { animate(table); button.scrollIntoView({block:'nearest'}); } };
        }
        if (sections.length < 3) return;
        var nav = put('sections', 'nav', 'univer-app-site-chips', titleCell(table) ? last(titleCell(table)) : before(table)), key = sections.map(function (s) { return s.name; }).join('|'); nav.setAttribute('aria-label', w.sections);
        if (nav.dataset.key === key) return;
        nav.dataset.key = key;
        nav.replaceChildren(...sections.map(function (s) {
            var chip = document.createElement('button'); chip.type = 'button'; chip.textContent = s.name;
            chip.addEventListener('click', function () { s.head.scrollIntoView({block:'start', behavior:window.__univerMotionUI?.reduced() ? 'auto' : 'smooth'}); }); return chip;
        }));
    }

    function photo(w) {
        var list = document.querySelector('#l4 ol#list'), rows = list && list.closest('tr.mid'), save = document.querySelector('#save_btn'); if (!rows || !save) return;
        all('#save_frm label.up-alert').forEach(function (alert) { say(alert, w.photoNote); });
        all('#save_frm label').forEach(function (name) { if (/^download new photos?$/i.test(clean(name))) say(name, 'Choose a new photo'); });
        if (!open.photo) off(rows);
        var button = put('photo', 'button', 'univer-app-site-more', last(save.parentElement)); setText(button, w.photo); button.setAttribute('aria-expanded', String(open.photo));
        if (!button.onclick) button.onclick = function (event) { open.photo = !open.photo; pass(); if (open.photo) { if (event.detail) animate(rows); rows.scrollIntoView({block:'nearest'}); } };
    }

    // Debts, FX retakes and raising the GPA share one table: its headings in words, money with spaces, no radio in the head.
    var HEADS = [/^(?:заявка|өтінім|request|order)/, common.heads.credit, common.heads.exam, /^(?:сумма|жалпы|total|sum)/, common.heads.letter, /^(?:трад|дәст|trad)/, /^(?:кур|course|year)/, /^(?:стоимость|құны|cost|price)/, common.heads.gpa, /^(?:рк|rk|аб)$/];
    var GRADE = {'отл.':'отлично', 'хор.':'хорошо', 'удовл.':'удовлетворительно', 'неуд.':'неудовлетворительно', 'өте жақ.':'өте жақсы', 'жақс.':'жақсы', 'қан.':'қанағаттанарлық', 'қан-сыз.':'қанағаттанарлықсыз',
        'unsatisf.':'unsatisfactory', 'unsatisf-y':'unsatisfactory', 'satisf.':'satisfactory'};
    // «150000 тг.» → «150 000 ₸» on one line; the Kazakh page leaves the year's number out as «__ құрайды».
    function money(text) { return text.replace(/\d{4,}/g, function (n) { return n.replace(/\B(?=(\d{3})+$)/g, '\u00a0'); }).replace(/\s*(?:тенге|теңге|tenge|тг|tg|kzt)\.?(?![\p{L}])/igu, '\u00a0₸').replace(/\s*_+\s*құрайды\s*:/i, ':').replace(/ equals to:/i, ':').trim(); }
    function debts(w, page) {
        var table = document.querySelector('#l4 #order_add table.inner'); if (!table) return;
        var rows = ownRows(table), head = rows.find(function (r) { return r.cells.length > 8 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); }); if (!head) return;
        if (page === 'fail') say(titleCell(table.closest('table.mt')), w.titles.debts); else if (page === 'failfx') say(titleCell(table.closest('table.mt')), w.titles.retakes);
        var box = table.closest('.univer-app-table-scroll'); role(table, 'wide'); role(box, 'wide');
        Array.from(head.cells).forEach(function (cell) {
            var text = common.plain(clean(cell)).toLowerCase(), key = HEADS.findIndex(function (k) { return k.test(text); }); if (key >= 0) say(cell, w.head[key]);
            // The grade in words repeats the letter: a narrow window leaves it out.
            var kind = key === 5 ? 'spelled' : /^(?:дисц|пән|disc)/.test(text) ? 'course' : ''; if (!kind) return;
            rows.forEach(function (row) { if (row.cells.length === head.cells.length) role(row.cells[cell.cellIndex], kind); });
        });
        rows.forEach(function (row) {
            if (row === head) return;
            Array.from(row.cells).forEach(function (cell) {
                var text = clean(cell), said = GRADE[text.toLowerCase()] || (/\d{4,}/.test(text) && /тенге|теңге|tenge|тг|tg|kzt|стоимость|құны|бағасы|cost|fee/i.test(text) ? money(text) : text);
                if (said !== text && !cell.querySelector('input:not([type=hidden]),select,button')) say(cell, said);
            });
        });
        // One term to choose from is no choice.
        var terms = all('#l4 table.univer-app-nav-table a.a_sem'); if (terms.length === 1) off(terms[0].closest('table.mt>tbody>tr'));
        if (page === 'gpaincrease') return;
        var place = document.querySelector('.univer-app-debt-nav'); if (place) setText(put('lead', 'p', 'univer-app-site-lead', after(place)), page === 'fail' ? w.repeat : w.fx);
    }

    // Distance courses: a list of courses, without the folder column, the zeroes and the button that opens a chosen row.
    function courses(w) {
        var list = document.querySelector('.univer-app-forum-courses') || document.querySelector('#l4 table.inner:has(tr.link[id])'), table = list && list.closest('table.mt'); if (!list || !table) return;
        var title = titleCell(table), mark = ownRows(table).find(function (r) { return r.classList.contains('brk'); }), here = periodOf(clean(mark || title));
        say(title, w.titles.courses + (here ? ' · ' + periodText(here) : ''), 'title'); if (mark) off(mark); off(document.querySelector('#subjectShow_btn'));
        role(list, 'courses'); ownRows(list).forEach(function (row) { if (row.cells.length === 2) off(row.cells[0]); if (row.cells[0]?.tagName === 'TH') off(row); });
        all('.univer-app-count[data-zero=true]', list).forEach(function (n) { off(n.closest('.univer-app-count-box') || n); });
    }
    // One course: its name is the heading, a week is its number and days, and only weeks with something in them say so.
    function course(w) {
        var box = document.querySelector('.univer-app-weeks-box') || document.querySelector('#l4 div.scrool:has(tr.link[id])'), table = box && box.closest('table.mt'); if (!table) return;
        var title = titleCell(table), mark = ownRows(table).find(function (r) { return r.classList.contains('brk'); }), caption = mark && mark.querySelector(':scope>td.ct'), here = caption && periodOf(read(caption));
        if (title) all('a', title).forEach(function (a, i) { say(a, i === 0 ? w.allCourses : i === 1 ? w.plans : null); });
        var named = caption && /\(([^()]+(?:\([^()]*\)[^()]*)*)\)\s*$/.exec(read(caption));
        if (named) { say(caption, named[1], 'title'); if (here) setText(put('term', 'small', 'univer-app-site-note', last(caption)), periodText(here)); }
        // The site keeps the headings in a table of their own; polish takes it for an empty list.
        all('.up-empty', table).forEach(function (n) { if (n.nextElementSibling === box || n.nextElementSibling?.contains(box)) off(n); });
        var now = Date.now();
        all('tr.link', box).forEach(function (row) {
            if (row.cells.length !== 5) return;
            var text = clean(row.cells[2]), said = rangeText(text), span = common.period(text, new Date()), week = clean(row.cells[1]), current = span && now >= span.start && now < span.end + 86400000;
            off(row.cells[0]); if (/^\d+$/.test(week)) say(row.cells[1], w.week(week)); if (said) say(row.cells[2], said + (current ? ' · ' + w.now : ''), current ? 'now' : null); if (current) role(row, 'now');
            [3, 4].forEach(function (i) {
                var count = clean(row.cells[i]); if (!/^\d+$/.test(count)) return;
                if (count === '0') say(row.cells[i], '', 'zero'); else say(row.cells[i], (i === 3 ? w.materials : w.tasks) + count, 'some');
            });
        });
        role(box, 'weeks');
    }

    function practice(w) {
        empties(w.empty.practice);
        all('#l4 a.up-doc-link').forEach(function (a) { if (/^(ссылка|сілтеме|link)$/i.test(common.plain(clean(a)))) say(a, w.open); });
        all('#l4 td.center table.mt').forEach(function (table) {
            var title = titleCell(table); if (title && /^(ссылки|сілтемелер|сілтеулер|links|references)$/i.test(common.plain(clean(title)))) say(title, w.titles.guide);
            var outer = table.parentElement.closest('.univer-app-table-scroll'); if (outer) role(outer, 'plain'); var guide = table.querySelector('.up-doc'); if (guide) role(guide.parentElement, 'guide');
            // «Список групп по практике» over an empty list repeats the page's heading.
            var tops = ownRows(table).filter(function (r) { return r.classList.contains('top'); }); if (tops.length > 1 && table.querySelector('.univer-app-empty-row')) tops.slice(1).forEach(off);
        });
    }

    // News: «30» over «12.2026» is one date.
    function news(w) {
        all('#l4 table.up-mon').forEach(function (list) { role(list.closest('.univer-app-table-scroll'), 'plain'); });
        all('#l4 tr.news .date').forEach(function (box) {
            var day = clean(box.querySelector('.day')), rest = /^(\d{1,2})\.(\d{4})$/.exec(clean(box).slice(day.length).replace(/^[\s.]+/, '')); if (!/^\d{1,2}$/.test(day) || !rest) return;
            var text = dateText(+day, +rest[1], +rest[2]); if (text) say(box, text, 'date');
        });
        // A piece of news nobody wrote in this language is a date over nothing.
        all('#l4 tr.news .univer-app-news-body').forEach(function (body, i) {
            if (read(body) || body.querySelector('img,video,iframe,a[href]')) return;
            var line = put('news' + i, 'p', 'univer-app-site-note', last(body)); setText(line, w.noNews);
            Array.from(body.children).forEach(function (part) { if (part !== line) off(part); });
        });
    }

    function faq(w) {
        var rows = all('#l4 tr.univer-app-faq-row'); if (rows.length < 6) return;
        var table = rows[0].closest('table.mt'), title = titleCell(table), box = put('faq', 'div', 'univer-app-site-search', title ? last(title) : before(table)), input = box.querySelector('input'), none = box.querySelector('p');
        if (!input) {
            input = document.createElement('input'); input.type = 'search'; input.className = 'univer-app-catalog-search'; none = document.createElement('p'); none.setAttribute('role', 'status'); box.append(input, none);
            input.addEventListener('input', function () { faqQuery = input.value; pass(); });
        }
        input.placeholder = w.findQuestion + '…'; input.setAttribute('aria-label', w.findQuestion);
        var query = common.fold(faqQuery.trim()), shown = 0;
        rows.forEach(function (row) { if (query && common.fold(clean(row)).indexOf(query) < 0) off(row); else shown++; });
        setText(none, shown ? '' : w.noQuestion); none.hidden = shown > 0;
    }

    // Surveys: the site's page of explanation in one sentence; its own words stay one press away.
    function surveys(w) {
        say(titleCell(mains()[0]), w.titles.surveys); empties(w.empty.surveys);
        var note = document.querySelector('#l4 td.up-note'), text = note ? read(note) : ''; if (text.length < 300 || !/анонимн|анонимді|anonym/i.test(text) || !/\b5\b/.test(text)) return;
        if (!open.survey) say(note, w.survey, 'words');
        var button = put('survey', 'button', 'univer-app-site-more', last(note)); setText(button, open.survey ? w.closeCompose : w.about); button.setAttribute('aria-expanded', String(open.survey));
        if (!button.onclick) button.onclick = function (event) { open.survey = !open.survey; pass(); if (event.detail && open.survey) animate(note); };
    }
    // The site's word «Документы» stands in the text its back link hides.
    function documents(w) { var title = titleCell(mains()[0]); if (title && title.querySelector('.univer-app-back-row')) setText(put('docs', 'span', 'univer-app-site-title', last(title)), w.docs); }
    // The Kazakh page names itself «ПОӘК», the menu and the tile «ОӘК».
    function courseList(w) { var title = titleCell(mains()[0]); if (title && /^(?:умкд|поәк|оәк|umkd|umcd|emc|emcd)$/i.test(clean(title))) say(title, w.titles.umkd); }
    function appeals(w) { empties(w.empty.appeals); role(document.querySelector('#l4 .appeal-actions'), 'beside'); }

    // A course's materials: copies are named by their day, and once the student's own syllabus is known the others wait.
    var COPY = /^(.*?)(?:\s*(?:көшірме жасалған|копия от|copy(?: made| of| from)?)\s*\d{2}\.\d{2}\.\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)+$/i;
    function materials(w) {
        role(document.querySelector('.univer-app-materials')?.closest('table.mt'), 'materials');
        var own = document.querySelector('#l4 h4~a.univer-app-syllabus-own'), links = all('#l4 h4~a[href*="/interactive/syllabus/print/"]'), others = links.filter(function (a) { return a !== own && (!own || a.parentElement === own.parentElement); });
        others.forEach(function (a) {
            var text = read(a), m = COPY.exec(text); if (!text) say(a, w.nameless); if (!m || !m[1]) return;
            var stamp = text.match(/\d{2}\.\d{2}\.\d{4}/g).pop().split('.').map(Number), day = dateText(stamp[0], stamp[1], stamp[2]); if (day) say(a, m[1] + ' · ' + w.copy(day));
        });
        if (!own || others.length < 2) return;
        if (!open.syllabi) others.forEach(off);
        var button = put('syllabi', 'button', 'univer-app-site-more', last(own.parentElement)); setText(button, open.syllabi ? w.hideOthers : w.others(others.length)); button.setAttribute('aria-expanded', String(open.syllabi));
        if (!button.onclick) button.onclick = function (event) { open.syllabi = !open.syllabi; pass(); if (event.detail && open.syllabi) others.forEach(animate); };
    }

    function igpa(w) {
        var cards = document.querySelector('#igpa-summary .igpa-metrics'); if (cards) setText(put('igpa', 'p', 'univer-app-site-lead', after(cards)), w.igpa);
    }

    // A note that is only a link (the user guide on Бакалавр) is that link's button, not a coloured box around it.
    // The schedule's print link is one word («печать», «басу», «print»): it says what it does.
    function links() {
        // The greeting above that link is written on the student's card, and the note's own words are hidden (shortcuts.js).
        document.querySelectorAll('#l4 td.up-note').forEach(function (n) { var a = n.querySelectorAll('a[href]'); if (a.length === 1 && (read(n) === read(a[0]) || n.style.fontSize === '0px')) role(n, 'link'); });
        all('#l4 a.univer-app-print-action').forEach(function (a) { if (/^(печать|басу|print)$/i.test(clean(a))) say(a, words().print); });
    }

    // The English pages mix languages and forms: «2026-2027 уч. год», «Level of Education::», «Browsing history and progress»
    // for the journal, «GRADE».
    var ENGLISH = [[/^browsing history and progress$/i, 'Attendance and grades'], [/^GRADE$/, 'Grade'], [/^number of credits$/i, 'Credits'], [/^curriculum$/i, 'Study plan']];
    function english() {
        if (language !== 'en') return;
        all('#l4 :is(li,b,th,.up-fact-label),#l4 tr:is(.top,.brk)>td.ct').forEach(function (node) {
            if (node.children.length) return;
            var text = clean(node), known = ENGLISH.find(function (p) { return p[0].test(text); });
            var said = known ? known[1] : text.replace(node.matches('.up-fact-label') ? /:+$/ : /::+$/, node.matches('.up-fact-label') ? '' : ':').replace(/(\d{4})\s*-\s*(\d{4}) уч\. год/, '$1–$2 academic year').replace(/\((\d) Year of study, (\d) semester\)/i, '(year $1, semester $2)');
            if (said !== text) say(node, said);
        });
    }

    var PAGES = [
        [/^\/ssc\/userservicelist\/?$/, services], [/^\/ssc\/statementlist\/?$/, requests], [/^\/ssc\/statementpage\/?$/, statement],
        [/^\/student\/advicer\/?$/, advisor], [/^\/my\/messages(?:\/index)?\/?$/, messages], [/^\/student\/profile\/?$/, profile], [/^\/student\/mydata\/edit\/?$/, photo],
        [/^\/student\/advfiles\/?$/, function (w) { say(titleCell(mains()[0]), w.titles.advisorFiles); empties(w.empty.advisorFiles); }],
        [/^\/student\/contract\/list\/?/, function (w, p) { empties(w.empty.contracts(p && periodText(p))); }],
        [/^\/student\/fail\/?$/, function (w) { debts(w, 'fail'); empties(w.empty.repeat); }], [/^\/student\/failfx\/?$/, function (w) { debts(w, 'failfx'); empties(w.empty.repeat); }],
        [/^\/student\/gpaincrease(?:\/|$)/, function (w) { debts(w, 'gpaincrease'); empties(w.empty.gpa); }],
        [/^\/student\/practik\/indexlist(?:\/|$)/, practice], [/^\/student\/discussion\/index(?:\/|$)/, courses], [/^\/student\/discussion\/acpos\/week\/list\//, course],
        [/^\/student\/rating\/?$/, surveys], [/^\/my\/docs\/?$/, documents], [/^\/student\/umkd\/\d+\/\d+\/\d+\/?$/, materials], [/^\/student\/umkd(?:\/\d*)?\/?$/, courseList],
        [/^\/student\/(?:stud\/rating\/anket)(?:\/|$)/, igpa], [/^\/my\/appeals\/index\/?$/, appeals],
        [/^\/student\/mymidterm\/schedule(?:\/|$)/, function (w) { empties(w.empty.midterm); }], [/^\/student\/myexam\/schedule(?:\/|$)/, function (w) { empties(w.empty.exams); }],
        [/^\/(?:student\/monrknews|news\/student)(?:\/|$)/, news], [/^\/my\/faq(?:\/\d+)?\/?$/, faq]];

    function css() {
        var S = ':root.univer-mobile', L = S + ' #l4', TABLES = L + ' table.univer-app-cards:is([data-univer-plan=table],[data-univer-site=requests],#gpa-table)';
        return `@layer univer-pages {
${S} [data-univer-site=off] { display:none!important; }
/* The polish sheet's transitions are layered and !important, so only this earlier layer can stop them. */
:root.univer-app-still *, :root.univer-app-still *::before, :root.univer-app-still *::after { transition:none!important; }
@media (prefers-reduced-motion:reduce) { ${S} *, ${S} *::before, ${S} *::after { transition:none!important; } }
${L} [data-univer-site-text] { font-size:0!important; }
${L} [data-univer-site-text]>:not([class*=univer-app-site]) { display:none!important; }
${L} a.up-doc-link[data-univer-site-text] { gap:0!important; }
${L} [data-univer-site-text]::after { content:attr(data-univer-site-text)!important; display:inline!important; position:static!important; width:auto!important; height:auto!important; margin:0!important; border:0!important; background:none!important; transform:none!important; font-size:var(--u-fs-body)!important; line-height:1.45!important; text-indent:0!important; letter-spacing:normal!important; }
${L} :is(th,.up-fact-label)[data-univer-site-text]::after { font-size:var(--u-fs-meta)!important; }
${L} tr.top>td[data-univer-site-text]::after, ${L} [data-univer-site=title]::after { font-size:var(--u-fs-title)!important; font-weight:500!important; line-height:1.35!important; }
${L} tr.brk>td[data-univer-site-text]:not([data-univer-site=title])::after { font-size:var(--u-fs-section)!important; }
${L} td.ts>a[data-univer-site-text]::before { display:none!important; }
/* The Kazakh and English pages write many headings in lower case («факультеті», «file name», «to write a message»). */
${L} table.inner th::first-letter, ${L} table.mt>tbody>tr:is(.top,.brk)>td.ct::first-letter { text-transform:uppercase!important; }
${L} [data-univer-site=total], ${L} [data-univer-site=total]::after { color:var(--u-ink)!important; text-align:start!important; }

${L} a[data-univer-site=heading]::before { display:none!important; }
${L} a[data-univer-site=heading]::after { font-size:var(--u-fs-title)!important; font-weight:500!important; line-height:1.35!important; }
${L} td.ts:has(>.univer-app-site-period) { gap:0!important; font-size:0!important; }
${L} .univer-app-site-period { display:inline-flex!important; align-items:center!important; min-height:38px!important; margin:0 auto 0 0!important; padding:0 16px!important; color:var(--u-ink)!important; font-size:var(--u-fs-strong)!important; font-weight:500!important; }
${L} .univer-app-site-lead { box-sizing:border-box!important; width:100%!important; margin:0 0 16px!important; color:var(--u-muted)!important; font-size:var(--u-fs-body)!important; line-height:1.5!important; text-align:start!important; }
${L} .univer-app-site-note { display:block!important; margin:2px 0 0!important; color:var(--u-muted)!important; font-size:var(--u-fs-meta)!important; font-weight:400!important; line-height:1.45!important; text-align:start!important; }
${L} .univer-app-site-heading { margin:24px 0 12px!important; padding:0!important; border:0!important; background:none!important; color:var(--u-ink)!important; font-size:var(--u-fs-section)!important; font-weight:500!important; line-height:1.35!important; text-align:start!important; }
${L} .univer-app-site-chips { display:flex!important; flex-wrap:wrap!important; gap:8px!important; margin:0 0 16px!important; }
${L} .univer-app-site-chips>button { display:inline-flex!important; align-items:center!important; gap:8px!important; min-height:36px!important; margin:0!important; padding:6px 14px!important; border:1px solid var(--u-line)!important; border-radius:999px!important; background:var(--u-surface)!important; box-shadow:none!important; color:var(--u-text)!important; font-size:var(--u-fs-body)!important; font-weight:500!important; cursor:pointer!important; }
${L} .univer-app-site-chips>button>small { color:var(--u-muted)!important; font-size:var(--u-fs-meta)!important; font-variant-numeric:tabular-nums!important; }
${L} .univer-app-site-chips>button:hover { border-color:var(--u-brand-line)!important; background:var(--u-brand-soft)!important; color:var(--u-ink)!important; }
${L} .univer-app-site-chips>button[aria-pressed=true] { border-color:var(--u-brand)!important; background:var(--u-brand)!important; color:#fff!important; }
${L} .univer-app-site-chips>button[aria-pressed=true]>small { color:#fff!important; }
${L} .univer-app-site-more { display:inline-flex!important; align-items:center!important; min-height:40px!important; margin:16px 0 0!important; padding:8px 16px!important; border:1px solid var(--u-line)!important; border-radius:10px!important; background:var(--u-surface)!important; box-shadow:none!important; color:var(--u-ink)!important; font-size:var(--u-fs-body)!important; font-weight:500!important; cursor:pointer!important; }
${L} .univer-app-site-more:hover { border-color:var(--u-brand-line)!important; background:var(--u-brand-soft)!important; }
${L} td>.univer-app-site-more { margin:0 0 0 8px!important; }

${L} table[data-univer-site=services]>tbody>tr.univer-app-card-row { grid-template-columns:minmax(0,1fr) auto!important; }
${L} table[data-univer-site=services]>tbody>tr>td:last-child { grid-column:2!important; justify-self:end!important; width:auto!important; text-align:end!important; }
${L} table[data-univer-site=services]>tbody>tr>td:nth-child(2) { text-align:start!important; }
${L} table[data-univer-site=services] td[data-univer-site=named] { display:flex!important; flex-direction:column!important; align-items:flex-start!important; }
${L} table[data-univer-site=services] td[data-univer-site=named]>small { order:2!important; }
${L} table[data-univer-site=services] td:nth-child(2):not([data-univer-site-text]), ${L} table[data-univer-site=services] td:nth-child(2)::after { font-size:var(--u-fs-strong)!important; font-weight:500!important; }
${L} table[data-univer-site=services] a.univer-app-action-link { border:1px solid var(--u-brand-line)!important; background:var(--u-brand-soft)!important; color:var(--u-ink)!important; }
${L} table[data-univer-site=services] a.univer-app-action-link:hover { border-color:var(--u-brand)!important; background:var(--u-brand)!important; color:#fff!important; }

${L} td[data-univer-site=linked] { font-size:0!important; }
${L} td[data-univer-site=linked]>.univer-app-site-open { color:var(--u-ink)!important; font-size:var(--u-fs-strong)!important; font-weight:500!important; line-height:1.45!important; text-decoration:none!important; }
${L} tr:hover>td[data-univer-site=linked]>.univer-app-site-open { color:var(--u-brand)!important; text-decoration:underline!important; text-underline-offset:3px!important; }

${L} [data-univer-site=info] { display:flex!important; flex-wrap:wrap!important; align-items:center!important; gap:8px 16px!important; box-sizing:border-box!important; width:100%!important; margin:0!important; padding:16px!important; border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; }
${L} [data-univer-site=info]>[data-univer-site=when] { flex:1 1 200px!important; color:var(--u-muted)!important; }
${L} [data-univer-site^=state-] { order:-1!important; display:inline-flex!important; align-items:center!important; width:auto!important; min-height:26px!important; padding:0 10px!important; border-radius:999px!important; background:var(--u-surface-2)!important; color:var(--u-text)!important; }
${L} [data-univer-site^=state-]::after { font-size:var(--u-fs-meta)!important; font-weight:500!important; }
${L} [data-univer-site=state-done] { background:var(--u-teal-soft)!important; color:var(--u-teal)!important; }
${L} [data-univer-site=state-fail] { background:var(--u-danger-soft)!important; color:var(--u-danger)!important; }
${L} .univer-app-site-file { display:inline-flex!important; align-items:center!important; min-height:40px!important; padding:8px 16px!important; border-radius:10px!important; background:var(--u-brand)!important; color:#fff!important; font-size:var(--u-fs-body)!important; font-weight:500!important; text-decoration:none!important; }
${L} .univer-app-site-file:hover { background:var(--u-brand-strong)!important; }
${L} [data-univer-site=step] { position:relative!important; display:grid!important; grid-template-columns:24px minmax(0,1fr) auto!important; gap:2px 14px!important; box-sizing:border-box!important; width:100%!important; min-height:0!important; margin:0!important; padding:0 0 20px!important; border:0!important; background:none!important; }
${L} [data-univer-site=step]>.stepId { grid-column:1!important; grid-row:1/span 2!important; float:none!important; display:grid!important; place-items:center!important; box-sizing:border-box!important; width:24px!important; height:24px!important; margin:0!important; padding:0!important; border:0!important; border-radius:50%!important; background:var(--u-brand-soft)!important; color:var(--u-ink)!important; font-size:var(--u-fs-caption)!important; font-weight:500!important; line-height:1!important; }
${L} [data-univer-site=step]:has(+[data-univer-site=step])::before { content:''!important; position:absolute!important; left:11.5px!important; top:30px!important; bottom:6px!important; width:1px!important; background:var(--u-line-strong)!important; }
${L} [data-univer-site=step]>.rowItem { grid-column:2!important; margin:0!important; padding:0!important; text-align:start!important; color:var(--u-muted)!important; }
${L} [data-univer-site=step]>[data-univer-site=name] { grid-row:1!important; color:var(--u-ink)!important; }
${L} [data-univer-site=step]>[data-univer-site=name]::after { font-size:var(--u-fs-strong)!important; font-weight:500!important; }
${L} [data-univer-site=step]>[data-univer-site^=state-] { grid-column:3!important; grid-row:1!important; order:0!important; align-self:start!important; padding:0 10px!important; }
${L} [data-univer-site=step]>[data-univer-site=note] { grid-column:2/-1!important; color:var(--u-text)!important; }
${L} table[data-univer-site=blocks], ${L} table[data-univer-site=blocks]>tbody, ${L} table[data-univer-site=blocks]>tbody>tr, ${L} table[data-univer-site=blocks]>tbody>tr>td:not([data-univer-site=off]) { display:block!important; box-sizing:border-box!important; width:100%!important; height:auto!important; margin:0!important; padding:0!important; border:0!important; background:none!important; }
${L} table[data-univer-site=blocks] { overflow:hidden!important; border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; }
${L} table[data-univer-site=blocks] .field:not([data-univer-site=off]) { display:grid!important; grid-template-columns:minmax(120px,32%) minmax(0,1fr)!important; gap:4px 16px!important; align-items:baseline!important; margin:0!important; padding:12px 16px!important; border:0!important; box-shadow:0 1px 0 var(--u-line)!important; color:var(--u-ink)!important; font-size:var(--u-fs-body)!important; font-weight:500!important; text-align:start!important; }
${L} table[data-univer-site=blocks] .field>br { display:none!important; }
${L} table[data-univer-site=blocks] .field>b { color:var(--u-muted)!important; font-weight:400!important; }
${L} table[data-univer-site=blocks] .field>b::after { font-size:var(--u-fs-meta)!important; }

${L} td[data-univer-site=words] { box-sizing:border-box!important; min-height:0!important; margin:0 0 16px!important; padding:12px 16px 12px 46px!important; text-align:start!important; color:var(--u-text)!important; }
${L} td.up-note[data-univer-site=link] { margin:0!important; padding:16px 18px!important; border:0!important; background:none!important; }
${L} td.up-note[data-univer-site=link]::before { display:none!important; }
${L} td.up-note>.univer-app-site-more { min-height:32px!important; margin:8px 0 0!important; padding:4px 12px!important; font-size:var(--u-fs-meta)!important; }
${L} td[data-univer-site=words]:has(>.univer-app-site-more) { display:flex!important; flex-direction:column!important; align-items:flex-start!important; }
${L} td[data-univer-site=words]>.univer-app-site-more { order:2!important; }
${L} .univer-app-site-missing { margin:0 0 16px!important; color:var(--u-muted)!important; font-size:var(--u-fs-meta)!important; text-align:start!important; }

${L} .univer-app-site-compose { display:inline-flex!important; align-items:center!important; min-height:38px!important; margin:0 0 0 auto!important; padding:7px 16px!important; border:1px solid var(--u-brand)!important; border-radius:10px!important; background:var(--u-brand)!important; color:#fff!important; font-size:var(--u-fs-body)!important; font-weight:500!important; cursor:pointer!important; }
${L} .univer-app-site-compose:hover { background:var(--u-brand-strong)!important; }
${L} .univer-app-site-compose[aria-expanded=true] { border-color:var(--u-line)!important; background:var(--u-surface)!important; color:var(--u-ink)!important; }

${L} table[data-univer-site=pairs] { display:block!important; box-sizing:border-box!important; width:100%!important; min-width:0!important; overflow:hidden!important; border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; }
${L} table[data-univer-site=pairs]>tbody { display:grid!important; grid-template-columns:minmax(0,200px) minmax(0,1fr) minmax(0,200px) minmax(0,1fr)!important; width:100%!important; padding:0!important; }
${L} table[data-univer-site=pairs]>tbody>tr { display:contents!important; }
${L} table[data-univer-site=pairs]>tbody>tr>td:not([data-univer-site=off]) { display:block!important; box-sizing:border-box!important; width:auto!important; height:auto!important; min-width:0!important; margin:0!important; padding:11px 16px!important; border:0!important; background:none!important; box-shadow:0 1px 0 var(--u-line)!important; text-align:start!important; line-height:1.45!important; overflow-wrap:anywhere!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=label] { padding-right:0!important; color:var(--u-muted)!important; font-weight:400!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=label]:not([data-univer-site-text]) { font-size:var(--u-fs-meta)!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=label] :is(li,b) { display:block!important; margin:0!important; padding:0!important; list-style:none!important; color:inherit!important; font-weight:400!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=label] li::after, ${L} table[data-univer-site=pairs] td[data-univer-site=label]::after { font-size:var(--u-fs-meta)!important; }
${L} table[data-univer-site=pairs] td:is([data-univer-site=value],[data-univer-site=whole]), ${L} table[data-univer-site=pairs] td[data-univer-site=value] :is(b,span,font) { color:var(--u-ink)!important; font-size:var(--u-fs-body)!important; font-weight:500!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=whole] { grid-column:span 2!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=blank]::before { content:'–'!important; display:inline!important; color:var(--u-muted)!important; font-size:var(--u-fs-body)!important; }
${L} table[data-univer-site=pairs] td[data-univer-site=photo] { grid-column:3/-1!important; grid-row:1/span 6!important; display:grid!important; place-items:center!important; }
${L} table[data-univer-site=pairs]:has(td[data-univer-site=photo])>tbody>tr>td[data-univer-site=label] { grid-column:1!important; }
${L} table[data-univer-site=pairs]:has(td[data-univer-site=photo])>tbody>tr>td:is([data-univer-site=value],[data-univer-site=blank]) { grid-column:2!important; }
${L} .univer-app-table-scroll:has(>table[data-univer-site=pairs]), ${L} .univer-app-table-scroll[data-univer-site=plain] { overflow:visible!important; margin:0!important; padding:0!important; border:0!important; border-radius:0!important; background:none!important; box-shadow:none!important; }
${L} .univer-app-table-scroll[data-univer-site=plain]>table:not(.up-mon) { border:0!important; background:none!important; }
${L} .univer-app-table-scroll[data-univer-site=plain]:not(:has(>table[data-univer-site]))>table:not(.up-mon)>tbody>tr>td:has(>table.mt) { padding:0!important; border:0!important; background:none!important; }
${L} [data-univer-site=plain] table.mt>tbody>tr.top>td.ct { padding:16px 0 12px!important; color:var(--u-ink)!important; font-size:var(--u-fs-title)!important; font-weight:500!important; text-align:start!important; }
${L} td[data-univer-site=guide] { padding:0!important; }
${L} .inner[data-univer-site=whole] { display:block!important; width:100%!important; }
${L} .inner[data-univer-site=whole]>.up-facts { width:100%!important; }
${L} .univer-app-site-title { display:block!important; color:var(--u-ink)!important; font-size:var(--u-fs-title)!important; font-weight:500!important; line-height:1.35!important; }
${L} td.ct>nav.univer-app-site-chips { margin:8px 0 4px!important; }
${L} table[data-univer-site=awards] { display:block!important; box-sizing:border-box!important; width:100%!important; overflow:hidden!important; border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; }
${L} table[data-univer-site=awards]>tbody, ${L} table[data-univer-site=awards]>tbody>tr:not([data-univer-site=off]) { display:block!important; width:100%!important; }
${L} table[data-univer-site=awards]>tbody>tr>td { display:block!important; padding:11px 16px!important; border:0!important; box-shadow:0 1px 0 var(--u-line)!important; background:none!important; text-align:start!important; }
${L} table[data-univer-site=awards] td[data-univer-site=blank]::after { color:var(--u-muted)!important; }
${L} table[data-univer-site=courses]>tbody>tr.link>td:last-child { padding-right:48px!important; cursor:pointer!important; }
${L} table[data-univer-site=courses]>tbody>tr.link>td:last-child::after { content:''!important; position:absolute!important; right:20px!important; top:50%!important; width:7px!important; height:7px!important; margin:-4px 0 0!important; border:solid var(--u-muted)!important; border-width:1.5px 1.5px 0 0!important; background:none!important; transform:rotate(45deg)!important; }
${L} table[data-univer-site=materials] { width:100%!important; max-width:none!important; }
${L} h4[data-univer-fold=closed]~.univer-app-site-more { display:none!important; }
${L} h4~.univer-app-site-more { min-height:34px!important; margin:0!important; padding:4px 12px!important; font-size:var(--u-fs-meta)!important; color:var(--u-brand)!important; }
${L} .univer-app-memo[data-univer-folded=true] { max-height:138px!important; }
${L} .univer-app-memo[data-univer-folded=true]::after { height:76px!important; }
${L} tr.brk { scroll-margin-top:84px!important; }

${L} :is(div,table)[data-univer-site=wide] { width:100%!important; max-width:100%!important; box-sizing:border-box!important; }
${L} table[data-univer-site=wide]>tbody>tr>:is(td,th):has(>[type=radio]) { text-align:center!important; }
${L} table[data-univer-site=wide]>tbody>tr>[data-univer-site=course] { text-align:start!important; }
${L} table[data-univer-site=wide]>tbody>tr>td[data-univer-site-text] { white-space:normal!important; }
${L} table[data-univer-site=wide]>tbody>tr:has(>td>input:is([type=submit],[type=button]))>td { border-inline:0!important; }

${L} table>tbody>tr>td[data-univer-site=title], ${L} tr.top>td[data-univer-site=title] { box-sizing:border-box!important; padding:4px 0 12px!important; color:var(--u-ink)!important; text-align:start!important; background:none!important; border:0!important; }
${L} td[data-univer-site=title]>.univer-app-site-note { float:right!important; margin:6px 0 0!important; font-size:var(--u-fs-body)!important; }
${L} div[data-univer-site=weeks] { max-height:none!important; }
${L} div[data-univer-site=weeks]>table { width:100%!important; }
${L} div[data-univer-site=weeks] col:first-child { display:none!important; }
${L} div[data-univer-site=weeks] col:nth-child(2) { width:112px!important; }
${L} div[data-univer-site=weeks] tr.link>td:nth-child(-n+3) { white-space:nowrap!important; }
${L} td.ts>a:is(#add_task_btn,#lessons_btn)>img { display:none!important; }
${L} div[data-univer-site=weeks] tr.link>td { padding-top:11px!important; padding-bottom:11px!important; text-align:start!important; }
${L} div[data-univer-site=weeks] tr.link>td:nth-child(2) { width:112px!important; color:var(--u-ink)!important; }
${L} div[data-univer-site=weeks] tr.link>td:nth-child(2)::after { font-weight:500!important; }
${L} div[data-univer-site=weeks] tr[data-univer-site=now]>td { background:var(--u-brand-soft)!important; }
${L} div[data-univer-site=weeks] td[data-univer-site=some] { color:var(--u-ink)!important; }

${L} tr.news .date[data-univer-site=date] { display:inline-block!important; width:auto!important; height:auto!important; margin:0!important; padding:0!important; border:0!important; border-radius:0!important; background:none!important; color:var(--u-muted)!important; white-space:nowrap!important; }
${L} tr.news .date[data-univer-site=date]::after { font-size:var(--u-fs-meta)!important; font-weight:400!important; }
${L} table.up-mon>tbody>tr.news { display:block!important; }
${L} table.up-mon>tbody>tr.news>td { display:block!important; width:auto!important; }
${L} table.up-mon>tbody>tr.news>td:first-child { display:flex!important; align-items:baseline!important; gap:12px!important; margin:0 0 4px!important; }
${L} table.up-mon .date+div { width:auto!important; margin:0!important; text-align:start!important; }

${L} .univer-app-site-search>input { margin:12px 0!important; }
${L} .univer-app-site-search>p { margin:0 0 12px!important; color:var(--u-muted)!important; font-size:var(--u-fs-body)!important; text-align:start!important; }
${L} td.univer-app-panel-head[data-univer-site-text] { gap:0!important; }
${L} .univer-app-memo>b:first-child>font:empty:first-child, ${L} .univer-app-memo>b:first-child>font:empty:first-child+br { display:none!important; }
${L} tr.univer-app-faq-row>td { padding-bottom:8px!important; }
${L} tr.univer-app-faq-row .univer-app-faq { margin:0!important; }

${L} table.inner:has(>tbody>tr.univer-app-empty-row):not(:has(>tbody>tr:not(.univer-app-empty-row):not([data-univer-site=off])>td)) { overflow:hidden!important; border:1px dashed var(--u-line-strong)!important; border-collapse:separate!important; border-spacing:0!important; border-radius:12px!important; }
${L} :is(ol,ul):is(.univer-app-exam-days,.univer-app-exam-list,.univer-app-overview-coming) { margin:0!important; padding:0!important; }

${L} table.univer-app-guide { box-sizing:border-box!important; border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; }
${L} table.univer-app-guide>tbody>tr>td.ct { padding:4px 16px 12px!important; }
${L} table.univer-app-guide>tbody>tr.top>td.ct { padding:10px 16px!important; font-size:var(--u-fs-strong)!important; font-weight:500!important; }
${L} button.univer-app-guide-toggle { padding:0!important; }
${L} .univer-app-tasks-filter { margin:0 0 12px!important; }

${L} tr.mid>td.ct:has(>nav.univer-app-semester-nav), ${L} tr.mid>td.ct:has(>.univer-app-table-scroll>.univer-app-gpa-layout) { padding-inline:0!important; }

${L} table.univer-app-tests { overflow:hidden!important; border:1px solid var(--u-line)!important; border-collapse:separate!important; border-radius:12px!important; }
${L} table.univer-app-tests>thead>tr>th { padding:10px 16px!important; }
${L} table.univer-app-tests>tbody>tr:has([data-univer-state=done]) .full-width>div:first-child { color:var(--u-text)!important; font-weight:500!important; }
${L} table.univer-app-tests>tbody>tr:has([data-univer-state=done]) .full-width>div[data-univer-when]::before { color:var(--u-text)!important; font-weight:400!important; }

${L} button.univer-app-calendar-toggle { padding:8px 16px 8px 40px!important; }

${L} #users { height:auto!important; min-height:0!important; max-height:220px!important; margin:0 0 16px!important; padding:4px 12px!important; overflow:auto!important; border:1px solid var(--u-line)!important; border-radius:10px!important; background:var(--u-surface-2)!important; }
${L} #users ul { margin:0!important; padding:0!important; }
${L} #users ul>b[data-univer-site-text]::after { color:var(--u-muted)!important; font-weight:400!important; line-height:32px!important; }
${L} label:has(>#refresh) { display:flex!important; align-items:center!important; gap:8px!important; }
${L} label>#refresh { order:2!important; width:14px!important; height:14px!important; opacity:.7!important; cursor:pointer!important; }

${L} .igpa-ui .igpa-card { border-radius:12px!important; }
${L} .igpa-ui a.igpa-button-primary { min-height:40px!important; padding:8px 16px!important; border:1px solid var(--u-brand)!important; border-radius:10px!important; background:var(--u-brand)!important; color:#fff!important; }
${L} .igpa-ui a.igpa-button-primary:hover { border-color:var(--u-brand-strong)!important; background:var(--u-brand-strong)!important; }
${L} a.univer-app-page-link[data-univer-site=heading] { gap:0!important; }
${L} .igpa-ui :is(.igpa-status,.igpa-year) { border-radius:10px!important; }

${L} table.univer-app-news>tbody>tr.news>td { border:0!important; }
${L} table.univer-app-news>tbody>tr.news>td:first-child { margin:0 0 4px!important; padding:0!important; border:0!important; box-shadow:none!important; }
${L} .univer-app-news-body>.header:empty { display:none!important; }
${L} .univer-app-news-body>.header:empty+* { margin-top:0!important; }
${L} .univer-app-news-body :is(h1,h2,h3,h4)>span>br:first-child { display:none!important; }

${L} table.mt:has(.univer-app-credentials-host)>tbody>tr.bot, ${L} table.univer-app-study-panel>tbody>tr.univer-app-study-empty { display:none!important; }
${L} table.univer-app-study-panel #list>li>b:first-child { margin-inline-end:.35em!important; }
${L} table.univer-app-study-panel>tbody>tr.top+tr>td.up-note:not([data-univer-site=link]), ${L} table.univer-app-study-panel>tbody>tr.top+tr.univer-app-study-empty+tr>td.up-note:not([data-univer-site=link]) { width:auto!important; margin:16px 0!important; }
${L} table.univer-app-study-panel>tbody>tr>td.ct:has(>.up-facts:only-child), ${L} table.univer-app-study-panel>tbody>tr>td.ct:has(>.up-facts+.univer-app-table-scroll) { padding-inline:0!important; }
${L} :is(.univer-app-news-body,.univer-app-memo) :is([style*="color:red" i],[style*="color: red" i],[style*="color:#ff0000" i],[style*="color: #ff0000" i],font[color=red i],font[color="#ff0000" i]):not([style*="background-color" i]) { color:var(--u-danger)!important; }
${L} a.up-title-link[data-univer-plan-text] { font-size:0!important; }
${L} a.up-title-link[data-univer-plan-text]::after { font-size:var(--u-fs-title)!important; }
${L} a[data-univer-plan=off] { display:none!important; }
${L} .univer-app-overview-grid .univer-app-overview-coming>li:not([hidden]) { display:grid!important; grid-template-columns:96px minmax(0,1fr)!important; row-gap:2px!important; }
${L} .univer-app-overview-grid .univer-app-overview-coming>li>time { grid-area:1/1!important; }
${L} .univer-app-overview-grid .univer-app-overview-coming>li>.univer-app-overview-lesson-main { grid-area:1/2/3/3!important; }
${L} .univer-app-overview-grid .univer-app-overview-coming>li>.univer-app-overview-state { grid-area:2/1!important; justify-self:start!important; margin:0!important; padding:0!important; border:0!important; background:none!important; color:var(--u-brand)!important; }

${S} #l5 td.center:has(>:is(.univer-app-info,.univer-app-university)) { display:grid!important; grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))!important; gap:8px 12px!important; align-items:start!important; }
${S} #l5 td.center>table { grid-column:1/-1!important; }
${S} #l5 td.center>details { margin:0!important; }
${S} #l5 td.center>details>summary { padding:11px 16px!important; font-size:var(--u-fs-body)!important; }
@media (min-width:761px) { ${L} .appeal-actions[data-univer-site=beside] { position:relative!important; display:flex!important; justify-content:flex-end!important; width:max-content!important; margin:-47px 0 12px auto!important; padding:0!important; } }
@media (max-width:899px) {
 ${L} tr.univer-app-empty-row { height:auto!important; min-height:0!important; margin:0!important; padding:0!important; border:0!important; border-radius:0!important; background:none!important; box-shadow:none!important; }
 ${L} table:has(tr.univer-app-empty-row) tr.univer-app-table-caption, ${L} table:has(tr.univer-app-empty-row) tr.univer-app-table-caption>:is(td,th) { margin:0!important; border:0!important; border-radius:0!important; background:none!important; box-shadow:none!important; }
 ${L} tr.univer-app-empty-row>td { height:auto!important; min-height:0!important; padding:16px!important; border:0!important; }
 ${L} table[data-univer-site=wide] [data-univer-site=spelled] { display:none!important; }
 ${L} table[data-univer-site=wide]>tbody>tr>:is(td,th):not([colspan]) { min-width:0!important; padding:8px 5px!important; }
 ${L} table[data-univer-site=wide]>tbody>tr>th:not([data-univer-site-text]) { font-size:12px!important; }
 ${L} table[data-univer-site=wide]>tbody>tr>th::after { font-size:12px!important; }
 ${L} td.ts:has(>.univer-app-site-period) { display:flex!important; flex-wrap:wrap!important; justify-content:space-between!important; gap:8px!important; }
 ${L} .univer-app-site-period { order:-1!important; flex:1 0 100%!important; min-height:0!important; margin:0!important; padding:0!important; }
}
@media (min-width:640px) and (max-width:899px) {
 ${TABLES} { display:table!important; table-layout:auto!important; width:100%!important; border-collapse:collapse!important; }
 ${TABLES}>tbody { display:table-row-group!important; }
 ${TABLES}>thead { display:table-header-group!important; }
 ${TABLES} tr:is(.univer-app-card-row,.univer-app-card-header,.univer-app-card-section):not([data-univer-site=off]) { display:table-row!important; margin:0!important; padding:0!important; border:0!important; border-radius:0!important; box-shadow:none!important; }
 ${TABLES} tr:is(.univer-app-card-row,.univer-app-card-header,.univer-app-card-section)>:is(td,th):not([data-univer-plan=off],[data-univer-site=off]) { display:table-cell!important; width:auto!important; min-width:0!important; padding:10px!important; border:0!important; border-bottom:1px solid var(--u-line)!important; border-radius:0!important; text-align:start!important; vertical-align:middle!important; }
 ${TABLES} td::before { display:none!important; }
 ${L} .univer-app-sort-toggle:has(+table[data-univer-site=requests]) { display:none!important; }
 ${L} table.univer-app-cards[data-univer-plan=table] tr>:is(td,th):not(:nth-child(2)):not([colspan]) { width:1%!important; }
 ${L} table.univer-app-cards[data-univer-plan=table] tr>:is(td,th) { overflow-wrap:normal!important; word-break:normal!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] tr:is(.univer-app-card-row,.univer-app-card-header)>:first-child { width:26%!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] tr:is(.univer-app-card-row,.univer-app-card-header)>:nth-child(2) { width:80px!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] th { overflow-wrap:normal!important; word-break:normal!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] .credit-input { min-width:60px!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] .univer-app-gpa-name { white-space:normal!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] .mark-select { flex:0 0 108px!important; width:108px!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] .univer-app-gpa-score { flex:0 0 68px!important; width:68px!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] .univer-app-gpa-remove { flex:none!important; padding:2px 8px!important; white-space:nowrap!important; }
 ${L} table#gpa-table.univer-app-cards[data-univer-gpa-line] tr.univer-app-card-row>td:last-child { box-sizing:border-box!important; display:flex!important; align-items:center!important; gap:8px!important; width:100%!important; max-width:none!important; }
 ${L} .univer-app-table-scroll:has(>:is(table[data-univer-plan=table],table[data-univer-site=requests],#gpa-table)) { border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; box-shadow:var(--u-shadow)!important; overflow:auto!important; }
}
@media (max-width:1000px) { ${L} table[data-univer-site=pairs]>tbody { grid-template-columns:repeat(2,minmax(0,2fr) minmax(0,3fr))!important; } }
@media (max-width:760px) {
 ${L} table[data-univer-site=pairs]>tbody { grid-template-columns:minmax(0,40%) minmax(0,1fr)!important; }
 ${L} table[data-univer-site=pairs] td[data-univer-site=photo] { grid-column:1/-1!important; grid-row:auto!important; }
 ${L} table[data-univer-site=blocks] .field:not([data-univer-site=off]) { grid-template-columns:minmax(0,1fr)!important; }
 ${L} [data-univer-site=step] { grid-template-columns:24px minmax(0,1fr)!important; }
 ${L} [data-univer-site=step]>[data-univer-site^=state-] { grid-column:2!important; grid-row:auto!important; justify-self:start!important; }
}
}`;
    }

    function pass() {
        if (wanted || !style) return;
        var w = words(), path = location.pathname.toLowerCase(), page = PAGES.find(function (p) { return p[0].test(path); });
        wanted = new Map(); used = new Set();
        try { var here = periods(); totals(); links(); english(); if (page) page[1](w, here); } finally { end(); }
    }
    function typed(event) { if (event.target.matches?.('.univer-app-service-search')) pass(); }
    function apply(lang) {
        if (document.readyState === 'loading' || !document.querySelector('#l4')) return;
        language = lang || 'ru';
        if (!style || !style.isConnected) {
            // The first layer the document names wins among !important rules, so this one stands before the polish sheet's.
            style = style || document.createElement('style'); style.id = 'univer-site-style'; style.textContent = css(); (document.head || document.documentElement).prepend(style);
        }
        if (!listening) { listening = true; document.addEventListener('input', typed); }
        pass();
    }
    function release() {
        wanted = new Map(); used = new Set(); end();
        if (stray) { stray.replaceWith(...stray.childNodes); stray = null; }
        if (listening) { listening = false; document.removeEventListener('input', typed); }
        style?.remove(); style = null;
    }
    window.__univerSiteV1 = {apply:apply, release:release};
})();
