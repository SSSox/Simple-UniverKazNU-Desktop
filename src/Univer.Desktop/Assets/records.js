/* Student records: the record book (/student/recbook/, a print document in the viewer) read as years, terms and course
   cards, and the last term's teachers under the advisor's card (/student/advicer/). Only classes and added nodes; the site's table stays in the page (hidden on screen, printed as it is), and
   release() takes everything back. Nothing is kept. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerRecordsV1) return;
    var common = window.__univerCommonV1, clean = common.clean, ownRows = common.ownRows;
    var language = 'ru', style = null, views = new Map(), hidden = new Set(), applied = false, teacherRead = null, teacherAbort = null;
    var sheetMarks = [], sheetNotes = new Set(), sheetSaid = new Set(), sheetKind = '';
    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    function shown(n) { var text = String(Math.round(n * 100) / 100); return language === 'en' ? text : text.replace('.', ','); }
    function words() {
        return language === 'en' ? {book:'Record book', year:function (n) { return 'Year ' + n; }, courses:function (n) { return n + (n === 1 ? ' course' : ' courses'); },
            credits:function (n) { return shown(n) + (n === 1 ? ' credit' : ' credits'); }, teacher:'Teacher', examiner:'Examiner', noGrade:'No grade yet', none:'No records', noneGrades:'No records yet. This semester’s grades are on the Current attestation page.', grades:'Course grades', more:'Show signatures and the grade scale', less:'Hide signatures and the grade scale', teachers:'Teachers this term', teachersFrom:'From the record book'} :
            language === 'kz' ? {book:'Сынақ кітапшасы', year:function (n) { return n + '-курс'; }, courses:function (n) { return n + ' пән'; },
            credits:function (n) { return shown(n) + ' кредит'; }, teacher:'Оқытушы', examiner:'Емтихан алушы', noGrade:'Бағасы әлі жоқ', none:'Жазбалар жоқ', noneGrades:'Әзірге жазба жоқ. Осы семестрдің бағалары «Ағымдағы аттестация» бетінде.', grades:'Пәндер бойынша бағалар', more:'Қолдар мен бағалау шкаласын көрсету', less:'Қолдар мен бағалау шкаласын жасыру', teachers:'Осы семестрдің оқытушылары', teachersFrom:'Сынақ кітапшасы бойынша'} :
            {book:'Зачётная книжка', year:function (n) { return n + ' курс'; }, courses:function (n) { return n + ' ' + plural(n, 'дисциплина', 'дисциплины', 'дисциплин'); },
            credits:function (n) { return shown(n) + ' ' + (n % 1 ? 'кредита' : plural(n, 'кредит', 'кредита', 'кредитов')); }, teacher:'Преподаватель', examiner:'Экзаменатор', noGrade:'Оценки ещё нет', none:'Записей нет', noneGrades:'Записей пока нет. Оценки этого семестра на странице «Текущая аттестация».', grades:'Оценки по предметам', more:'Показать подписи и шкалу оценок', less:'Скрыть подписи и шкалу оценок', teachers:'Преподаватели семестра', teachersFrom:'По зачётной книжке'};
    }
    function number(value) { var text = String(value == null ? '' : value).trim(); return /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN; }
    function el(tag, cls, text) { var node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; }

    // The record book's grade table, as seen live (13 Dec 2026, Android): a heading row of ten or more cells, a row numbered
    // 1..11, then a one-cell row across the table for each term followed by eleven-cell course rows (№, name, credits, РК,
    // МТ, teacher, ПА, date, examiner, total, letter). Any other shape is left to the site.
    function recordRows(table) {
        var rows = ownRows(table), head = rows[0], numbers = rows[1];
        if (!head || !numbers || head.cells.length < 10 || numbers.cells.length !== 11 ||
            !Array.from(numbers.cells).every(function (cell, i) { return clean(cell) === String(i + 1); })) return null;
        var labels = Array.from(head.cells, function (cell) { return clean(cell).replace(/\s*,\s*%$/, ''); });
        var terms = [], term = null, bad = false;
        rows.slice(2).forEach(function (row) {
            if (row.cells.length === 1 && row.cells[0].colSpan >= 10) { terms.push(term = {title:clean(row), courses:[]}); return; }
            var v = Array.from(row.cells, clean);
            // A row that looks like a course but has another shape: the site's own table is shown instead of a view missing it.
            if (row.cells.length !== 11) { if (term && row.cells.length >= 5 && v.join('')) bad = true; return; }
            if (!term) return;
            if (!v[1]) return;
            term.courses.push({name:v[1], credits:v[2], rk:v[3], mt:v[4], teacher:v[5], pa:v[6], date:v[7], examiner:v[8], total:v[9], letter:v[10]});
        });
        terms = terms.filter(function (t) { return t.courses.length; });
        return terms.length && !bad ? {labels:labels, terms:terms} : null;
    }
    // «1 Семестр», «3-семестр», «Semester 5»: terms 1–2 are the first year, 3–4 the second. A title without a number stands alone.
    function yearOf(title) { var m = /(?:^|\D)(\d{1,2})\s*[-–]?\s*(?:семестр|semester)|(?:семестр|semester)\s*(\d{1,2})(?!\d)/i.exec(title); var n = m ? Number(m[1] || m[2]) : NaN; return n >= 1 && n <= 16 ? Math.ceil(n / 2) : 0; }
    function sumCredits(courses) { return courses.reduce(function (sum, c) { var n = number(c.credits); return isFinite(n) ? sum + n : sum; }, 0); }
    function courseCard(c, data, w) {
        var card = el('li', 'univer-app-recbook-course'), top = el('div', 'univer-app-recbook-top');
        top.appendChild(el('h4', 'univer-app-recbook-name', c.name));
        var grade = el('span', 'univer-app-recbook-grade');
        if (c.total || c.letter) {
            grade.textContent = [c.total, c.letter].filter(Boolean).join(' · ');
            var found = common.band(c.total, 100); if (found) { grade.dataset.univerBand = found.band; grade.title = common.bandWords(language)[found.band] + ': ' + common.bandRange(found.band); }
        } else { grade.textContent = w.noGrade; grade.dataset.empty = 'true'; }
        top.appendChild(grade); card.appendChild(top);
        var credits = number(c.credits), parts = [isFinite(credits) ? w.credits(credits) : c.credits].concat([[3, c.rk], [4, c.mt], [6, c.pa]].map(function (p) {
            return p[1] ? (data.labels[p[0]] || '') + ' ' + p[1] : '';
        })).filter(Boolean);
        if (parts.length) card.appendChild(el('p', 'univer-app-recbook-parts', parts.join(' · ')));
        [[w.teacher, c.teacher], [w.examiner, [c.examiner, c.date].filter(Boolean).join(', ')]].forEach(function (line) {
            if (!line[1]) return;
            var p = el('p', 'univer-app-recbook-person'); p.append(el('span', 'univer-app-recbook-label', line[0]), document.createTextNode(line[1]));
            card.appendChild(p);
        });
        return card;
    }
    function recordBook() {
        if (!/^\/student\/recbook(\/\d+)?\/?$/i.test(location.pathname)) { forget('recbook'); return; }
        var table = Array.from(document.querySelectorAll('body table')).find(function (t) { return !t.closest('.univer-app-recbook') && recordRows(t); });
        if (!table) { forget('recbook'); return; }
        var data = recordRows(table), w = words(), view = views.get('recbook');
        var holder = table.parentElement?.closest('.univer-app-table-scroll') || table;
        var signature = language + '|' + JSON.stringify(data);
        if (view && view.signature === signature && view.node.isConnected && view.node.nextElementSibling === holder) return;
        forget('recbook');
        var box = el('section', 'univer-app-recbook'); box.setAttribute('aria-label', w.book);
        var years = [], last = null;
        data.terms.forEach(function (term) {
            var year = yearOf(term.title);
            if (!last || last.year !== year || !year) years.push(last = {year:year, terms:[]});
            last.terms.push(term);
        });
        years.forEach(function (group) {
            var part = el('section', 'univer-app-recbook-year');
            if (group.year) {
                var courses = group.terms.reduce(function (list, t) { return list.concat(t.courses); }, []);
                var head = el('div', 'univer-app-recbook-year-head');
                head.append(el('h2', 'univer-app-recbook-year-title', w.year(group.year)), el('p', 'univer-app-recbook-sum', w.courses(courses.length) + ' · ' + w.credits(sumCredits(courses))));
                part.appendChild(head);
            }
            group.terms.forEach(function (term) {
                var section = el('section', 'univer-app-recbook-term'), head = el('div', 'univer-app-recbook-head');
                head.append(el('h3', 'univer-app-recbook-title', term.title), el('p', 'univer-app-recbook-sum', w.courses(term.courses.length) + ' · ' + w.credits(sumCredits(term.courses))));
                var list = el('ul', 'univer-app-recbook-list');
                term.courses.forEach(function (c) { list.appendChild(courseCard(c, data, w)); });
                section.append(head, list); part.appendChild(section);
            });
            box.appendChild(part);
        });
        holder.before(box); hide(holder);
        views.set('recbook', {node:box, signature:signature, holder:holder});
    }
    // The advisor page names no teachers: the record book's last term lists them. One GET per page life, redirects
    // refused, a 15 s deadline and a 4 MB page bound; release() cancels it and a sign-in form gives nothing. The list
    // lives in memory only and never leaves the page.
    function readTeachers() {
        if (teacherRead) return teacherRead;
        var entry = teacherRead = {state:'wait', term:'', list:[]};
        if (typeof fetch !== 'function' || typeof DOMParser !== 'function') { entry.state = 'fail'; return entry; }
        var abort = teacherAbort = new AbortController(), timer = setTimeout(function () { abort.abort(); }, 15000);
        var late = new Promise(function (_, reject) { abort.signal.addEventListener('abort', function () { reject(new Error('read cancelled')); }, {once:true}); });
        late.catch(function () { }); // fetch may throw before the race starts
        (async function () {
            try {
                var response = await Promise.race([fetch('/student/recbook/', {credentials:'same-origin', redirect:'error', cache:'no-store', signal:abort.signal}), late]);
                if (!response.ok) throw new Error('status');
                var text = await Promise.race([common.boundedText(response, 4 * 1024 * 1024), late]);
                var doc = new DOMParser().parseFromString(text, 'text/html');
                if (doc.querySelector('#login_frm')) throw new Error('signed out');
                var table = Array.from(doc.querySelectorAll('table')).find(function (t) { return recordRows(t); });
                var data = table && recordRows(table), term = data && data.terms.slice().reverse().find(function (t) { return t.courses.some(function (c) { return String(c.teacher || '').trim(); }); }), byName = {};
                (term ? term.courses : []).forEach(function (c) {
                    var name = String(c.teacher || '').trim(); if (!name) return;
                    if (!byName[name]) entry.list.push(byName[name] = {name:name, courses:[]});
                    if (byName[name].courses.indexOf(c.name) < 0) byName[name].courses.push(c.name);
                });
                entry.term = term ? term.title : ''; entry.state = 'done';
            } catch (_) { entry.state = 'fail'; }
            finally {
                clearTimeout(timer); abort.abort();
                if (teacherAbort === abort) teacherAbort = null;
            }
        })().then(function () { if (applied && teacherRead === entry) apply(language); });
        return entry;
    }
    function teachers() {
        var card = /^\/student\/advicer\/?$/i.test(location.pathname) && document.querySelector('#l4 #group_list');
        var anchor = card && (card.closest('table.mt') || card);
        if (!anchor) { forget('teachers'); return; }
        var read = readTeachers();
        if (read.state !== 'done' || !read.list.length) { forget('teachers'); return; }
        var w = words(), signature = language + '|' + read.term + '|' + JSON.stringify(read.list), view = views.get('teachers');
        if (view && view.signature === signature && view.node.isConnected && view.node.previousElementSibling === anchor) return;
        forget('teachers');
        var box = el('section', 'univer-app-teachers'); box.setAttribute('aria-label', w.teachers);
        var head = el('div', 'univer-app-teachers-head');
        head.append(el('h3', 'univer-app-teachers-title', w.teachers), el('p', 'univer-app-teachers-meta', [read.term, w.teachersFrom].filter(Boolean).join(' · ')));
        var list = el('ul', 'univer-app-teachers-list');
        read.list.forEach(function (t) {
            var item = el('li', 'univer-app-teacher');
            item.append(el('p', 'univer-app-teacher-name', t.name), el('p', 'univer-app-teacher-courses', t.courses.join(', ')));
            list.appendChild(item);
        });
        box.append(head, list);
        anchor.after(box);
        views.set('teachers', {node:box, signature:signature});
    }
    // The transcript, the individual study plan and the record book (print documents in the viewer) keep the site's tables;
    // their rows only get classes: heading rows, the «1 2 3 …» numbering row and empty filler rows (both hidden on screen),
    // rows that title a term or a module, and a table with no record at all says so instead of showing an empty grid.
    function mark(node, cls) { if (node.classList.contains(cls)) return; node.classList.add(cls); sheetMarks.push([node, cls]); }
    function blank(node) { return !clean(node) && !node.querySelector('img,input,select,textarea,button,a,table'); }
    function unsheet() {
        sheetMarks.forEach(function (m) { m[0].classList.remove(m[1]); if (!m[0].getAttribute('class')) m[0].removeAttribute('class'); });
        sheetMarks = [];
        sheetNotes.forEach(unnote); sheetNotes.clear();
        sheetSaid.forEach(function (node) { node.removeAttribute('data-univer-said'); }); sheetSaid.clear();
        forget('more'); document.documentElement.removeAttribute('data-univer-sheet-more');
        if (sheetKind) document.documentElement.removeAttribute('data-univer-sheet');
        sheetKind = '';
    }
    function unnote(box) { box.removeAttribute('data-univer-empty'); box.removeAttribute('data-univer-empty-title'); }
    function note(box, title, text) {
        if (box.getAttribute('data-univer-empty') !== text) box.setAttribute('data-univer-empty', text);
        if (title ? box.getAttribute('data-univer-empty-title') !== title : box.hasAttribute('data-univer-empty-title')) { if (title) box.setAttribute('data-univer-empty-title', title); else box.removeAttribute('data-univer-empty-title'); }
        sheetNotes.add(box);
    }
    // On screen a cell reads as the words beside it (css()); its own text stays for the printer.
    function said(node, text) { if (node.getAttribute('data-univer-said') !== text) node.setAttribute('data-univer-said', text); sheetSaid.add(node); }
    // «факультеті:» beside «Оқу сатысы»: a label starts with a capital and needs no colon.
    function label(cell) {
        var text = clean(cell), word = text.replace(/[\s:]+$/, ''); if (word === text || word.length > 60 || cell.querySelector('a,input,select,button,img')) return;
        said(cell, word.charAt(0).toLocaleUpperCase() + word.slice(1));
    }
    // The signature line glues the student's names together.
    function parted(cell) { var text = clean(cell); if (/^(?:\p{Lu}[\p{Ll}-]+){2,3}$/u.test(text)) said(cell, text.replace(/(\p{Ll})(?=\p{Lu})/gu, '$1 ')); }
    // «лек: A<br>сем: A<br>СРО/СРОП: B»: one line a teacher with what they hold; one teacher for everything is only the name.
    // The document has a language of its own (its links above), so words come from its text, never from the app's language.
    var HOLDS = [[/^лек(?:ция)?$/i, 'Лекции'], [/^сем(?:инар)?$/i, 'Семинары'], [/^(?:лаб|лабораторн\S* занят\S*)$/i, 'Лабораторные'], [/^СРО\/СРОП$/i, 'СРО']];
    var HOLDS_KZ = [[/^дәр(?:іс)?$/i, 'Дәріс'], [/^сем(?:инар)?$/i, 'Семинар'], [/^зерт/i, 'Зертхана'], [/^БӨЖ\/БМӨЖ$/i, 'БӨЖ']];
    var HOLDS_EN = [[/^lec(?:ture)?$/i, 'Lectures'], [/^sem(?:inar)?$/i, 'Seminars'], [/^lab/i, 'Laboratory'], [/^IWS(?:T|\/IWST)?$/i, 'IWS']];
    function people(cell) {
        var lines = [''], list = [], holds = /дәр|зерт|БӨЖ/i.test(cell.textContent) ? HOLDS_KZ : /(?:^|[\s,])(?:lec|sem|lab|IWS)[a-z/ ]*\s*[:,]/i.test(cell.textContent) ? HOLDS_EN : HOLDS;
        cell.childNodes.forEach(function (n) { if (n.nodeName === 'BR') lines.push(''); else lines[lines.length - 1] += n.textContent; });
        lines = lines.map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
        var whole = lines.length > 0 && lines.every(function (line) {
            var m = /^([^:]{2,40}):\s*(\S.*)$/.exec(line); if (!m) return false;
            var known = m[1].split(/\s*,\s*/).map(function (k) { var h = holds.find(function (h) { return h[0].test(k.trim()); }); return h ? h[1] : k.trim(); }), who = list.find(function (p) { return p.name === m[2]; });
            if (!who) list.push(who = {name:m[2], kinds:[]});
            known.forEach(function (k) { if (who.kinds.indexOf(k) < 0) who.kinds.push(k); });
            return true;
        });
        if (!whole) return '';
        return list.length === 1 ? list[0].name : list.map(function (p) { return p.kinds.map(function (k, i) { return i && /^\p{Lu}\p{Ll}/u.test(k) ? k.charAt(0).toLowerCase() + k.slice(1) : k; }).join(', ') + ': ' + p.name; }).join('\n');
    }
    function assessment(text) {
        var m = /^\[([^\]]+)\]\s*\(100\)$/.exec(text); if (!m) return text;
        var i = /Емт|МЕК/i.test(m[1]) ? 1 : /Exam|SAC|GAK/i.test(m[1]) ? 2 : 0;
        return /ГЭК|МЕК|SAC|GAK/i.test(m[1]) ? ['Гос. экзамен', 'Мемл. емтихан', 'State exam'][i] : /Экз|Емт|Exam/i.test(m[1]) ? ['Экзамен', 'Емтихан', 'Exam'][i] : text;
    }
    // A course of the individual plan: № | course | credits | lectures | seminars | labs | teachers | assessment (seen live, 22 Dec 2026).
    function planRow(row) {
        if (row.cells.length === 1) { var title = clean(row), whole = common.moduleTitle(title, 'ru'); var term = /^semester (\d{1,2})$/.exec(title); if (term) whole = 'Semester ' + term[1]; if (title && whole !== title) said(row.cells[0], whole); return; }
        if (row.cells.length !== 8 || !/^\d{1,2}$/.test(clean(row.cells[0]))) return;
        Array.from(row.cells).forEach(function (cell, i) {
            if (cell.querySelector('a,input,select,button,img')) return;
            var text = clean(cell), m = i > 2 && i < 6 && /^(\d+)([.,])(\d+)$/.exec(text), rest = m && m[3].replace(/0+$/, '');
            var word = i === 1 ? text.replace(/^\((?:\[[ЭE]\]|Elective discipline)\)\s*/i, '') : m ? m[1] === '0' && !rest ? '–' : m[1] + (rest ? m[2] + rest : '') : i === 6 ? people(cell) || text : i === 7 ? assessment(text) : text;
            if (word !== text) said(cell, word);
        });
    }
    // The transcript ends with what the registrar fills in and the grade scale. A line of underscores says nothing on screen;
    // the signatures with their print controls and the scale stand behind one button.
    function transcriptTail(table, w) {
        var rows = ownRows(table).filter(function (row) { return row !== views.get('more')?.node; }), from = rows.findIndex(function (row) { return row.querySelector(':scope>td.signers,select,input'); });
        if (from < 0) return;
        rows.slice(0, from).forEach(function (row, i) {
            if (row.querySelector('table') || !/_{3,}/.test(clean(row))) return;
            if (row.querySelector('a,button')) from = Math.min(from, i); else mark(row, 'univer-app-sheet-blank');
            var before = i - 1; while (before >= 0 && blank(rows[before])) before--;
            if (before >= 0 && /:$/.test(clean(rows[before])) && !rows[before].querySelector('table')) mark(rows[before], 'univer-app-sheet-blank');
        });
        rows.slice(from).forEach(function (row) { mark(row, 'univer-app-sheet-more'); });
        var root = document.documentElement, view = views.get('more');
        if (!view) {
            var line = el('tr', 'univer-app-sheet-toggle'), cell = el('td'), button = el('button'); cell.colSpan = 2; button.type = 'button'; cell.appendChild(button); line.appendChild(cell);
            button.addEventListener('click', function (event) {
                var open = root.getAttribute('data-univer-sheet-more') !== 'open'; if (open) root.setAttribute('data-univer-sheet-more', 'open'); else root.removeAttribute('data-univer-sheet-more');
                label();
                if (open && event.detail > 0) rows.slice(from).forEach(function (row) { if (!row.classList.contains('univer-app-sheet-blank')) window.__univerMotionUI?.reveal(row, 'content'); });
            });
            view = {node:line, button:button}; views.set('more', view);
        }
        function label() { var open = root.getAttribute('data-univer-sheet-more') === 'open', text = open ? words().less : words().more; if (view.button.textContent !== text) view.button.textContent = text; if (view.button.getAttribute('aria-expanded') !== String(open)) view.button.setAttribute('aria-expanded', String(open)); }
        label();
        if (view.node.nextElementSibling !== rows[from]) rows[from].before(view.node);
    }
    function headRows(row) {
        var cells = Array.from(row.cells);
        return cells.length >= 3 && cells.some(function (c) { return clean(c); }) && cells.every(function (c) { return c.classList.contains('transcript') || !clean(c); }) ? Math.min(2, Math.max.apply(null, cells.map(function (c) { return clean(c) ? c.rowSpan || 1 : 1; }))) : 0;
    }
    function sheetTable(table, w) {
        var rows = ownRows(table), first = rows[0]; if (!first) return;
        mark(table, 'univer-app-sheet-table');
        var cells = Array.from(first.cells), heads = headRows(first), records = 0, title = '';
        // The record book's «Курсовые работы», practice and state exam tables name themselves in a first row across the table.
        if (sheetKind === 'recbook' && !heads && cells.length === 1 && cells[0].colSpan >= 3 && clean(first) && rows[1] && headRows(rows[1])) { title = clean(first); heads = 1 + headRows(rows[1]); mark(first, 'univer-app-sheet-section'); }
        rows.forEach(function (row, i) {
            if (title && !i) return;
            var all = Array.from(row.cells), filled = all.filter(function (c) { return clean(c); });
            if (i < heads || row.classList.contains('capt') && all.length > 1 || all.length > 1 && all.every(function (c) { return c.tagName === 'TH'; })) { mark(row, 'univer-app-sheet-head'); if (i >= heads) heads = i + 1; return; }
            if (blank(row)) { mark(row, 'univer-app-sheet-blank'); return; }
            if (i === heads && heads && all.length >= 4 && filled.length === all.length - all.filter(function (c) { return c.rowSpan > 1; }).length && filled.every(function (c) { return /^\d{1,2}$/.test(clean(c)); })) { mark(row, 'univer-app-sheet-numbers'); return; }
            if (filled.length === 1 && (filled[0].colSpan >= 3 || all.length === 1)) { mark(row, 'univer-app-sheet-section'); if (heads) return; }
            records++;
        });
        if (sheetKind === 'iup' && !heads) rows.forEach(function (row) { if (row.cells.length > 1 && row.cells.length <= 6) Array.from(row.cells).forEach(function (cell) { label(cell); parted(cell); }); });
        if (sheetKind === 'iup' && rows.some(function (row) { return row.classList.contains('capt'); })) rows.forEach(planRow);
        // The transcript's grid is two record lists side by side; a second half that holds no record yet is left out.
        var gap = heads ? cells.findIndex(function (c, i) { return i > 0 && c.rowSpan > 1 && !clean(c); }) : -1;
        if (gap > 0) {
            var left = cells.slice(0, gap).reduce(function (sum, c) { return sum + (c.colSpan || 1); }, 0), right = [], empty = true;
            rows.forEach(function (row, i) {
                var at = 0;
                Array.from(row.cells).forEach(function (c) {
                    if (i === 0 && c === cells[gap]) { right.push(c); return; }
                    if (at >= left) { right.push(c); if (!row.classList.contains('univer-app-sheet-head') && !row.classList.contains('univer-app-sheet-numbers') && !blank(c)) empty = false; }
                    at += c.colSpan || 1;
                });
            });
            if (empty) right.forEach(function (c) { mark(c, 'univer-app-sheet-off'); });
        }
        var box = table.parentElement;
        if (heads && !records && (title || !table.querySelector('.univer-app-sheet-section')) && box && box.classList.contains('univer-app-table-scroll')) {
            // A first-year's record book has no grades in any language (seen live, 22 Dec 2026): it says where they are.
            note(box, title || (sheetKind === 'recbook' ? w.grades : ''), sheetKind === 'recbook' && !title ? w.noneGrades : w.none);
        } else if (box && sheetNotes.has(box)) { unnote(box); sheetNotes.delete(box); }
    }
    // The record book ends with forms the university fills in at graduation (the thesis, the board's decision, the diploma).
    // While a form holds only empty lines, zeros or a date of underscores it says nothing and is left out on screen (the
    // term of study, «4.0», and the dean's name are printed there from the start). One filled line, such as the thesis'
    // subject, shows it.
    function unfilled(table) {
        var pairs = ownRows(table).filter(function (row) { return row.cells.length === 2; });
        if (pairs.length < 3) return false;
        var values = pairs.filter(function (row) { return !/декан|dean/i.test(clean(row.cells[0])); }).map(function (row) { return clean(row.cells[1]); });
        var dateless = values.some(function (v) { return /_{3,}/.test(v); });
        return values.every(function (v) { return !v || v === '0' || v === '№' || /_{3,}/.test(v) || dateless && /^\d[.,]0$/.test(v); });
    }
    function sheet() {
        var found = /^\/student\/(transcript|iup|recbook)(?:\/|$)/i.exec(location.pathname);
        if (!found || !document.body) { unsheet(); return; }
        var kind = found[1].toLowerCase(), root = document.documentElement, w = words();
        if (sheetKind !== kind) { unsheet(); sheetKind = kind; }
        if (root.getAttribute('data-univer-sheet') !== kind) root.setAttribute('data-univer-sheet', kind);
        var bar = document.body.querySelector('.noprint'); if (bar) mark(bar, 'univer-app-sheet-bar');
        if (bar) bar.querySelectorAll('a[href]').forEach(function (a) { var m = /^\[?(kz|ru|en)\]?$/i.exec(clean(a)); if (m) said(a, {kz:'Қазақша', ru:'Русский', en:'English'}[m[1].toLowerCase()]); });
        Array.from(document.body.querySelectorAll('table')).forEach(function (table) {
            var rows = ownRows(table);
            if (table.classList.contains('univer-app-pairs')) {
                rows.forEach(function (row) { Array.from(row.cells).forEach(function (cell) { if (blank(cell)) mark(cell, 'univer-app-sheet-void'); else label(cell); }); });
                return;
            }
            if (!table.classList.contains('univer-app-document-layout')) { sheetTable(table, w); return; }
            var form = kind === 'recbook' && table.parentElement && table.parentElement.closest('table') && table.closest('tr');
            if (form && unfilled(table)) { mark(form, 'univer-app-sheet-blank'); return; }
            if (table.parentElement && table.parentElement.classList.contains('univer-app-table-scroll')) mark(table.parentElement, 'univer-app-sheet-flow');
            rows.forEach(function (row, i) {
                if (blank(row)) { mark(row, 'univer-app-sheet-blank'); return; }
                if (row.cells.length > 1) Array.from(row.cells).forEach(function (c) { if (blank(c)) mark(c, 'univer-app-sheet-void'); });
                var cell = row.cells.length === 1 && row.cells[0]; if (!cell) return;
                var text = clean(cell);
                if (cell.children.length === 1 && cell.firstElementChild.tagName === 'B' && text === clean(cell.firstElementChild)) {
                    var next = rows[i + 1]; mark(row, kind !== 'recbook' && next && next.querySelector('table') ? 'univer-app-sheet-title' : 'univer-app-sheet-fact'); // the record book's tables name themselves
                } else if (!cell.children.length && text.length <= 40 && text === text.toUpperCase() && /\p{L}{4}/u.test(text)) mark(row, 'univer-app-sheet-name');
            });
        });
        // The English plan leaves two pieces in the site's own way: «2026 - 2027 уч. год» and a signature without a space.
        if (kind === 'iup') document.body.querySelectorAll('td.capt,td.signers div.line').forEach(function (node) {
            if (node.children.length) return;
            var text = clean(node), m = /^(\d{4})\s*-\s*(\d{4}) уч\. год$/.exec(text);
            if (m && /individual educational program/i.test(clean(node.closest('table')))) said(node, m[1] + '–' + m[2] + ' academic year'); else if (node.matches('.line')) parted(node);
        });
        var layout = kind === 'transcript' && document.body.querySelector('table.univer-app-document-layout'); if (layout) transcriptTail(layout, w);
    }
    function hide(node) { if (!node.classList.contains('univer-app-records-source')) node.classList.add('univer-app-records-source'); hidden.add(node); }
    function forget(name) {
        var view = views.get(name); if (!view) return;
        view.node.remove(); views.delete(name);
        if (view.holder) { view.holder.classList.remove('univer-app-records-source'); if (!view.holder.getAttribute('class')) view.holder.removeAttribute('class'); hidden.delete(view.holder); }
    }
    function css() {
        return `@media screen {
:root.univer-mobile .univer-app-records-source { display:none!important; }
:root.univer-mobile .univer-app-recbook { display:flex; flex-direction:column; gap:32px; margin:8px 0 24px; text-align:start; font-variant-numeric:tabular-nums; }
:root.univer-mobile .univer-app-recbook :is(h2,h3,h4,p,ul,li) { margin:0!important; padding:0; border:0; background:none; text-align:start!important; list-style:none; }
:root.univer-mobile .univer-app-recbook-year { display:flex; flex-direction:column; gap:20px; }
:root.univer-mobile .univer-app-recbook-year-head { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; padding-bottom:8px!important; border-bottom:1px solid var(--u-line)!important; }
:root.univer-mobile h2.univer-app-recbook-year-title { color:var(--u-ink)!important; font-size:20px!important; font-weight:600!important; line-height:1.3!important; }
:root.univer-mobile .univer-app-recbook-term { display:flex; flex-direction:column; gap:8px; }
:root.univer-mobile .univer-app-recbook-head { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 12px; }
:root.univer-mobile h3.univer-app-recbook-title { color:var(--u-ink)!important; font-size:16px!important; font-weight:600!important; line-height:1.35!important; }
:root.univer-mobile p.univer-app-recbook-sum { color:var(--u-muted)!important; font-size:13px!important; line-height:1.4!important; }
:root.univer-mobile ul.univer-app-recbook-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,360px),1fr)); gap:8px; }
:root.univer-mobile li.univer-app-recbook-course { display:flex; flex-direction:column; gap:4px; min-width:0; padding:12px 16px!important; border:1px solid var(--u-line)!important; border-radius:12px; background:var(--u-surface)!important; }
:root.univer-mobile .univer-app-recbook-top { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }
:root.univer-mobile h4.univer-app-recbook-name { min-width:0; color:var(--u-ink)!important; font-size:15px!important; font-weight:600!important; line-height:1.35!important; overflow-wrap:anywhere; }
:root.univer-mobile .univer-app-recbook-grade { flex:none; padding:2px 8px; border:1px solid var(--u-line); border-radius:8px; background:var(--u-surface-2); color:var(--u-ink); font-size:14px; font-weight:600; line-height:1.5; white-space:nowrap; }
:root.univer-mobile .univer-app-recbook-grade[data-univer-band] { border-color:var(--univer-band-line); background:var(--univer-band-soft); color:var(--univer-band-ink); }
:root.univer-mobile .univer-app-recbook-grade[data-empty] { color:var(--u-muted); font-weight:400; }
:root.univer-mobile p.univer-app-recbook-parts { color:var(--u-text)!important; font-size:13px!important; line-height:1.45!important; }
:root.univer-mobile p.univer-app-recbook-person { color:var(--u-text)!important; font-size:13px!important; line-height:1.45!important; overflow-wrap:anywhere; }
:root.univer-mobile .univer-app-recbook-label { display:inline!important; margin-inline-end:6px; color:var(--u-muted)!important; font-size:inherit!important; line-height:inherit!important; }
:root.univer-mobile .univer-app-teachers { display:flex; flex-direction:column; gap:12px; margin:16px 0 24px; padding:16px 20px; border:1px solid var(--u-line); border-radius:12px; background:var(--u-surface); text-align:start; }
:root.univer-mobile .univer-app-teachers :is(h3,p,ul,li) { margin:0!important; padding:0; border:0; background:none; text-align:start!important; list-style:none; }
:root.univer-mobile .univer-app-teachers-head { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; }
:root.univer-mobile h3.univer-app-teachers-title { color:var(--u-ink)!important; font-size:16px!important; font-weight:600!important; line-height:1.35!important; }
:root.univer-mobile p.univer-app-teachers-meta { color:var(--u-muted)!important; font-size:13px!important; line-height:1.4!important; }
:root.univer-mobile ul.univer-app-teachers-list { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr)); gap:8px 24px; padding:0!important; margin:0!important; }
:root.univer-mobile li.univer-app-teacher { margin:0!important; list-style:none!important; display:flex; flex-direction:column; gap:2px; min-width:0; padding:8px 0!important; border-top:1px solid var(--u-line)!important; }
:root.univer-mobile p.univer-app-teacher-name { color:var(--u-ink)!important; font-size:14px!important; font-weight:600!important; line-height:1.4!important; overflow-wrap:anywhere; }
:root.univer-mobile p.univer-app-teacher-courses { color:var(--u-text)!important; font-size:13px!important; line-height:1.45!important; overflow-wrap:anywhere; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar, :root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar>div { display:flex!important; flex-wrap:wrap; align-items:center; gap:4px; }
:root.univer-mobile.univer-app-document[data-univer-sheet] body>.univer-app-scroll-hint, :root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-document-layout>tbody>tr>td.univer-app-sheet-void { display:none!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar>div { font-size:14px!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar { margin:0 0 24px!important; padding:0 0 16px!important; border:0!important; border-bottom:1px solid var(--u-line)!important; color:var(--u-muted)!important; font-size:14px!important; text-align:start!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar>div { width:100%; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar a { min-height:36px!important; padding:0 12px!important; border:1px solid var(--u-line); border-radius:8px!important; background:var(--u-surface-2); color:var(--u-ink)!important; font-size:14px!important; font-weight:500; text-decoration:none!important; transition:border-color .15s ease, background-color .15s ease; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar a:hover { border-color:var(--u-brand); }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar a:first-of-type { margin-inline-end:8px; }
/* The bar's links are set apart by hard spaces in the site's markup: the row's own gap does that. */
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar>div, :root.univer-mobile.univer-app-document[data-univer-sheet] tr.head4 td>span { word-spacing:-.274em; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar>div>* { word-spacing:normal; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar b { margin-inline:16px 12px; padding:2px 10px!important; border-radius:8px; background:var(--u-surface-2); color:var(--u-ink)!important; font-size:13px!important; font-weight:600; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar b[style*=green i] { background:var(--u-teal-soft); color:var(--u-teal)!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar b[style*=red i] { background:var(--u-danger-soft); color:var(--u-danger)!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] :is(tr.univer-app-sheet-blank,tr.univer-app-sheet-numbers,td.univer-app-sheet-off,th.univer-app-sheet-off) { display:none!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-document-layout>tbody>tr>td { padding:6px 0!important; border:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-document-layout>tbody>tr.univer-app-sheet-name>td { padding:20px 0 12px!important; color:var(--u-ink)!important; font-size:22px!important; font-weight:600!important; line-height:1.3!important; letter-spacing:.04em; text-align:center!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-document-layout>tbody>tr.univer-app-sheet-title>td { padding:28px 0 4px!important; color:var(--u-ink)!important; font-size:17px!important; line-height:1.35!important; text-align:start!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-document-layout>tbody>tr.univer-app-sheet-title>td>b { font-weight:600!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-document-layout>tbody>tr.univer-app-sheet-fact>td { padding:4px 0!important; color:var(--u-ink)!important; text-align:start!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll.univer-app-sheet-flow { margin:0!important; border:0!important; border-radius:0!important; background:none!important; overflow:visible!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll:not(.univer-app-sheet-flow) { margin:8px 0 16px!important; border:1px solid var(--u-line)!important; border-radius:12px!important; background:var(--u-surface)!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table { width:100%!important; min-width:0!important; margin:0!important; border:0!important; border-collapse:collapse!important; font-variant-numeric:tabular-nums; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr>:is(td,th) { min-width:0!important; padding:10px 8px!important; border:0!important; border-bottom:1px solid var(--u-line)!important; background:none!important; color:var(--u-text)!important; font-size:14px!important; font-weight:400; line-height:1.45!important; vertical-align:middle; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr:last-child>:is(td,th) { border-bottom:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.univer-app-sheet-head>:is(td,th) { background:var(--u-surface-2)!important; color:var(--u-muted)!important; font-size:13px!important; font-weight:600!important; text-align:center!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.univer-app-sheet-head>:is(td,th)[rowspan]:not([rowspan="1"]), :root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.univer-app-sheet-head>:is(td,th)[colspan]:not([colspan="1"]) { border-inline:1px solid var(--u-line)!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.univer-app-sheet-head>:is(td,th):first-child { border-inline-start:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.univer-app-sheet-head>:is(td,th):last-child { border-inline-end:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.univer-app-sheet-section>td { padding:12px!important; color:var(--u-ink)!important; font-weight:600!important; text-align:start!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr>td.line { color:var(--u-ink)!important; font-weight:500; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll[data-univer-empty]>table { display:none!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll[data-univer-empty]::before { content:attr(data-univer-empty); display:block; padding:12px 16px; color:var(--u-muted); font-size:14px; line-height:1.45; text-align:start; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll[data-univer-empty-title] { display:flex!important; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 16px; margin:0 0 8px!important; padding:12px 16px!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll[data-univer-empty-title]::before { content:attr(data-univer-empty-title); padding:0; color:var(--u-ink); font-weight:600; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll[data-univer-empty-title]::after { content:attr(data-univer-empty); color:var(--u-muted); font-size:14px; line-height:1.45; }
:root.univer-mobile.univer-app-document[data-univer-sheet=recbook] tr.univer-app-sheet-head>td>div { width:auto!important; overflow-wrap:normal!important; word-wrap:normal!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs { display:block!important; width:100%!important; margin:8px 0 16px!important; border:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody { display:block!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr { display:grid!important; grid-template-columns:minmax(0,5fr) minmax(0,7fr) minmax(0,4fr) minmax(0,6fr); gap:2px 16px; padding:10px 0!important; border:0!important; border-bottom:1px solid var(--u-line)!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr:last-child { border-bottom:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td { display:block!important; width:auto!important; min-width:0!important; padding:0!important; border:0!important; font-size:14px!important; line-height:1.45!important; text-align:start!important; overflow-wrap:anywhere; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td:nth-child(odd):not([data-univer-said])::first-letter { text-transform:uppercase; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td[data-univer-said] { font-size:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td:nth-child(odd) { color:var(--u-muted)!important; font-weight:400!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td:nth-child(even) { color:var(--u-ink)!important; font-weight:500!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td[colspan]:not([colspan="1"]) { grid-column:2 / -1; }
@media (max-width:760px) {
 :root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr { grid-template-columns:minmax(0,5fr) minmax(0,7fr); }
 :root.univer-mobile.univer-app-document[data-univer-sheet] table.univer-app-pairs>tbody>tr>td.univer-app-sheet-void { display:none!important; }
}
:root.univer-mobile.univer-app-document[data-univer-sheet] tr.univer-app-sheet-toggle>td { padding:16px 0!important; text-align:start!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-toggle button { min-height:40px; padding:8px 16px; border:1px solid var(--u-line); border-radius:10px; background:var(--u-surface); color:var(--u-brand); font:500 14px/1.45 inherit; font-family:inherit; cursor:pointer; transition:border-color .15s ease, background-color .15s ease; }
:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-toggle button:hover { border-color:var(--u-brand); background:var(--u-brand-soft); }
:root.univer-mobile.univer-app-document[data-univer-sheet]:not([data-univer-sheet-more]) tr.univer-app-sheet-more { display:none!important; }
:root:root:root:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr>td[data-univer-said], :root:root:root:root.univer-mobile.univer-app-document[data-univer-sheet] .univer-app-sheet-bar a[data-univer-said] { font-size:0!important; }
:root:root:root:root.univer-mobile.univer-app-document[data-univer-sheet] :is(td.capt,div.line)[data-univer-said] { font-size:0!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] td.capt[data-univer-said]:not([colspan="8"])::after { font-size:16px!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet] [data-univer-said]::after { content:attr(data-univer-said); font-size:14px; line-height:1.45; white-space:pre-line; }
:root.univer-mobile.univer-app-document[data-univer-sheet=iup] .univer-app-table-scroll>table.univer-app-sheet-table>tbody>tr.capt.univer-app-sheet-section>td { padding:20px 12px 12px!important; font-size:17px!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet=iup] tr.capt.univer-app-sheet-section>td[data-univer-said]::after { font-size:17px!important; }
:root.univer-mobile.univer-app-document[data-univer-sheet=iup] td.capt { color:var(--u-ink)!important; font-size:16px!important; font-weight:600!important; line-height:1.4!important; }
}
@media print { .univer-app-recbook, .univer-app-sheet-toggle { display:none!important; } }
`;
    }
    function apply(lang) {
        language = lang || 'ru';
        if (document.readyState === 'loading' || !/^\/student\//i.test(location.pathname)) return;
        applied = true;
        recordBook(); teachers(); sheet();
        if ((views.size || sheetKind) && (!style || !style.isConnected)) { style = el('style'); style.id = 'univer-records-style'; style.textContent = css(); (document.head || document.documentElement).appendChild(style); }
    }
    function release() {
        applied = false;
        if (teacherAbort) { teacherAbort.abort(); teacherAbort = null; if (teacherRead && teacherRead.state === 'wait') teacherRead = null; }
        Array.from(views.keys()).forEach(forget); unsheet();
        hidden.forEach(function (node) { node.classList.remove('univer-app-records-source'); if (!node.getAttribute('class')) node.removeAttribute('class'); }); hidden.clear();
        style?.remove(); style = null;
    }
    window.__univerRecordsV1 = {apply:apply, release:release};
})();
