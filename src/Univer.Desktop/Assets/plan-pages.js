/* The study plan (/student/educplan/) and the academic calendar (/student/academcalendar/) as a student reads them. The
   plan loses its forty zero totals and the columns nobody fills, its headings and codes are said in words, and links lead
   to a semester. The calendar says what is going on
   now and what comes next, shows the semesters that have dates and names the ones that do not. The site's cells keep
   their own text: words are data attributes drawn by the style. release() takes everything back; nothing is kept or requested. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerPlanV1) return;
    var common = window.__univerCommonV1, clean = common.clean, ownRows = common.ownRows;
    var language = 'ru', style = null, marks = new Map(), wanted = null, nodes = new Map();
    var PLAN = /^\/student\/educplan(?:\/|$)/i, CALENDAR = /^\/student\/academcalendar\/?$/i, NAMES = ['data-univer-plan', 'data-univer-plan-text', 'data-univer-plan-field', 'data-univer-plan-name'];
    function words() {
        return language === 'en' ? {head:['Type', 'Course', 'Cycle', 'Credits', 'Lectures', 'Seminars', 'Labs', 'Specialisation', 'Final assessment', 'Group language'],
            cycle:['General', 'Basic', 'Major'], kind:['Practice', 'Special course'], exam:'Exam', state:'State exam', semesters:'Semesters', semester:function (n) { return 'Semester ' + n; },
            span:'Whole semester', from:'Starts', to:'Ends', now:'Now: ', until:function (d) { return 'until ' + d; }, next:'Next: ', since:function (d) { return 'from ' + d; },
            empty:function (list) { return (/[–,]/.test(list) ? 'Semesters ' : 'Semester ') + list + ': no dates yet'; }} :
            language === 'kz' ? {head:['Түрі', 'Пән', 'Пән циклі', 'Кредит', 'Дәріс', 'Семинар', 'Зертх.', 'Мамандану', 'Бақылау түрі', 'Топ тілі'],
            cycle:['Жалпы', 'Базалық', 'Бейіндік'], kind:['Тәжірибе', 'Арнайы пән'], exam:'Емтихан', state:'Мемл. емтихан', semesters:'Семестрлер', semester:function (n) { return n + '-семестр'; },
            span:'Бүкіл семестр', from:'Басталуы', to:'Аяқталуы', now:'Қазір: ', until:function (d) { return '(аяқталуы – ' + d + ')'; }, next:'Одан кейін: ', since:function (d) { return '(басталуы – ' + d + ')'; },
            empty:function (list) { return list + '-семестр: күндері әлі белгіленбеген'; }} :
            {head:['Вид', 'Дисциплина', 'Цикл', 'Кредиты', 'Лекции', 'Семинары', 'Лаб.', 'Специализация', 'Форма контроля', 'Язык группы'],
            cycle:['Общий', 'Базовый', 'Профильный'], kind:['Практика', 'Спец. дисциплина'], exam:'Экзамен', state:'Гос. экзамен', semesters:'Семестры', semester:function (n) { return n + ' семестр'; },
            span:'Весь семестр', from:'Начало', to:'Конец', now:'Сейчас: ', until:function (d) { return 'до ' + d; }, next:'Дальше: ', since:function (d) { return 'с ' + d; },
            empty:function (list) { return (/[–,]/.test(list) ? 'Семестры ' : 'Семестр ') + list + ': дат пока нет'; }};
    }
    // Every pass names the attributes it wants; end() writes only the differences, so a settled page is not touched.
    function say(node, name, value) { var own = wanted.get(node); if (!own) wanted.set(node, own = {}); own[name] = value; }
    function off(node) { say(node, 'data-univer-plan', 'off'); }
    function end() {
        marks.forEach(function (_, node) { if (!wanted.has(node)) NAMES.forEach(function (name) { if (node.hasAttribute(name)) node.removeAttribute(name); }); });
        wanted.forEach(function (own, node) { NAMES.forEach(function (name) {
            if (own[name] == null) { if (node.hasAttribute(name)) node.removeAttribute(name); } else if (node.getAttribute(name) !== own[name]) node.setAttribute(name, own[name]);
        }); });
        marks = wanted; wanted = null;
    }
    function drop(name) { var node = nodes.get(name); if (node) { node.remove(); nodes.delete(name); } }
    function semesterOf(text) { var m = /^(\d{1,2})\s*[-–]?\s*(?:семестр|semester)|^(?:семестр|semester)\s*(\d{1,2})/i.exec(text); return m ? Number(m[1] || m[2]) : 0; }
    function panels() {
        return Array.from(document.querySelectorAll('#l4 td.center>table.mt')).map(function (table) {
            var top = ownRows(table).find(function (r) { return r.classList.contains('top'); }), cell = top && top.querySelector(':scope>td.ct'), link = cell && cell.querySelector(':scope>a');
            return {table:table, semester:cell ? semesterOf(clean(link || cell)) : 0};
        });
    }

    function facts() {
        var known = {}, boxes = Array.from(document.querySelectorAll('#l4 td.center>table.mt .up-facts'));
        boxes.forEach(function (box) {
            var stats = box.classList.contains('up-stats'), left = 0;
            Array.from(box.children).forEach(function (fact) {
                var label = clean(fact.querySelector('.up-fact-label') || fact), value = clean(fact.querySelector('.up-fact-value'));
                if (!stats) { known[label] = value; left++; return; }
                if (/^0+(?:[.,]0+)?$/.test(value) || !value || known[label] === value) off(fact); else left++;
            });
            var row = box.closest('tr'); if (!left && row && !row.classList.contains('top')) off(row);
        });
    }
    function hours(text) { var m = /^(\d+)[.,](\d+)$/.exec(text); if (!m) return text; var part = m[2].replace(/0+$/, ''); return m[1] === '0' && !part ? '–' : m[1] + (part ? (language === 'en' ? '.' : ',') + part : ''); }
    function control(text, w) {
        var m = /^\[([^\]]+)\]\s*\(100\)$/.exec(text); if (!m) return text;
        return /ГЭК|МЕК|SAC|GAK/i.test(m[1]) ? w.state : /Экз|Емт|Exam/i.test(m[1]) ? w.exam : text;
    }
    function empty(cell) { return /^[-–—]?$/.test(clean(cell)) && !cell.querySelector('a,input,select,button,img'); }
    // Ten columns in the site's order (seen live 22 Dec 2026); a table of another width is left as the site drew it.
    function planTable(table, w) {
        var rows = ownRows(table), head = rows.find(function (r) { return r.cells.length === 10 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); });
        if (!head) return false;
        say(table, 'data-univer-plan', 'table');
        var courses = rows.filter(function (r) { return r !== head && r.cells.length === 10; });
        var shut = w.head.map(function (_, i) { return i !== 1 && i !== 3 && courses.length > 0 && courses.every(function (r) { return empty(r.cells[i]); }); });
        w.head.forEach(function (name, i) { if (shut[i]) off(head.cells[i]); else say(head.cells[i], 'data-univer-plan-text', name); });
        rows.forEach(function (row) {
            if (row === head) return;
            if (row.cells.length === 1) { var text = clean(row.cells[0]), said = common.moduleTitle(text, language); if (text && said !== text) say(row.cells[0], 'data-univer-plan-text', said); return; }
            if (row.cells.length !== 10) return;
            Array.from(row.cells).forEach(function (cell, i) {
                if (shut[i]) { off(cell); return; }
                if (cell.hasAttribute('data-univer-field')) say(cell, 'data-univer-plan-field', w.head[i]);
                var text = clean(cell), said = i === 0 && empty(cell) ? '' : i === 2 ? text.length === 1 && w.cycle['ОБП'.indexOf(text)] || text : i >= 4 && i <= 6 ? hours(text) : i === 8 ? control(text, w) : text;
                if (said !== text && !cell.querySelector('a,input,select,button')) say(cell, 'data-univer-plan-text', said);
                // «[П]» and «[С]» are links to the practice and the special course.
                var link = i === 0 && cell.querySelector(':scope>a'), kind = link && /^\[([ПС])\]$/.exec(clean(link)); if (kind) say(link, 'data-univer-plan-text', w.kind['ПС'.indexOf(kind[1])]);
            });
        });
        return true;
    }
    function unlink() { drop('nav'); document.querySelectorAll('.univer-app-plan-anchor').forEach(function (a) { a.remove(); }); }
    // The semester's heading in the words of the buttons above it; the calendar's link back to them is a jump of one screen.
    function title(table, w) {
        var row = ownRows(table).find(function (r) { return r.classList.contains('top'); }), cell = row && row.querySelector(':scope>td.ct');
        var link = cell && cell.querySelector(':scope>a'), back = cell && cell.querySelector('a[href="#acalendar_top"]'), number = cell ? semesterOf(clean(link || cell)) : 0; if (!number) return;
        say(link || cell, 'data-univer-plan-text', w.semester(number)); if (back && back !== link) off(back);
    }
    function plan() {
        var w = words(), list = panels().filter(function (p) { return p.semester; });
        facts();
        list = list.filter(function (p) { var table = p.table.querySelector('table.univer-app-cards,table.inner'); return table && planTable(table, w); });
        list.forEach(function (p) { title(p.table, w); });
        if (list.length < 2) { unlink(); return; }
        var signature = language + '|' + list.map(function (p) { return p.semester; }).join(','), nav = nodes.get('nav');
        if (nav && nav.dataset.signature === signature && nav.isConnected && nav.nextElementSibling?.nextElementSibling === list[0].table) return;
        unlink();
        nav = document.createElement('nav'); nav.className = 'univer-app-semester-nav univer-app-plan-nav'; nav.setAttribute('aria-label', w.semesters); nav.dataset.signature = signature;
        list.forEach(function (p) {
            var anchor = document.createElement('span'); anchor.className = 'univer-app-plan-anchor'; anchor.id = 'univer-plan-' + p.semester; p.table.before(anchor);
            var link = document.createElement('a'); link.href = '#' + anchor.id; link.textContent = w.semester(p.semester); nav.appendChild(link);
        });
        list[0].table.previousElementSibling.before(nav); nodes.set('nav', nav);
    }

    // Consecutive numbers as one range: «3–8», «3, 5».
    function ranges(numbers) {
        var out = [];
        numbers.forEach(function (n) { var last = out[out.length - 1]; if (last && last[1] === n - 1) last[1] = n; else out.push([n, n]); });
        return out.map(function (r) { return r[0] === r[1] ? String(r[0]) : r[0] + '–' + r[1]; }).join(', ');
    }
    function day(text) { var found = /^[\d./:\s]+(?:[AP]M)?$/i.test(text) ? common.stamps(text) : []; return found.length === 1 ? new Date(found[0].at.getFullYear(), found[0].at.getMonth(), found[0].at.getDate()) : null; }
    // One semester's table: «Период» over all its rows is the whole semester, the dates are words. Returns its dated rows.
    function dates(table, w) {
        var out = [];
        table.querySelectorAll('table.inner').forEach(function (list) {
            var rows = ownRows(list), head = rows.find(function (r) { return r.cells.length > 3 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); }); if (!head) return;
            rows.forEach(function (row) {
                if (row === head || row.cells.length < 4) return;
                // «Сейчас» is the polish module's own chip, «(100)» the scale of the grade.
                var name = Array.from(row.cells[0].childNodes).filter(function (n) { return n.nodeType !== 1 || !n.classList.contains('up-chip'); }).map(function (n) { return n.textContent; }).join(' ').replace(/\s*\(100\)\s*$/, '').replace(/\s+/g, ' ').trim(), from = day(clean(row.cells[2])), to = day(clean(row.cells[3])), whole = /^(период|кезең|мерзім|period)$/i.test(common.plain(name)); if (!from || !to) return;
                say(row.cells[0], 'data-univer-plan-name', whole ? w.span : name); if (!whole) out.push({name:name, from:from, to:to, state:/^(?:государственн|мемлекеттік|state)/i.test(name)});
                say(row.cells[2], 'data-univer-plan-text', common.dayMonth(from, language)); say(row.cells[3], 'data-univer-plan-text', common.dayMonth(to, language));
                [2, 3].forEach(function (i) { if (row.cells[i].hasAttribute('data-univer-field')) say(row.cells[i], 'data-univer-plan-field', i === 2 ? w.from : w.to); });
            });
            say(head.cells[2], 'data-univer-plan-text', w.from); say(head.cells[3], 'data-univer-plan-text', w.to);
        });
        title(table, w);
        // «Основной период обучения (1 Семестр)» under the heading «1 Семестр» says it twice.
        ownRows(table).forEach(function (row) { if (row.classList.contains('brk') && /^(?:основной период|(?:оқытудың )?негізгі|the main period)/i.test(common.plain(clean(row)))) off(row); });
        return out;
    }
    // What is going on today and what comes next, from the same rows. State exams share their days with everyone's session
    // and are named only when they stand alone.
    function today(items, list, w) {
        var now = new Date(), at = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var here = items.filter(function (p) { return p.from <= at && p.to >= at; }).sort(function (a, b) { return a.state - b.state || (a.to - a.from) - (b.to - b.from); })[0];
        var next = items.filter(function (p) { return p.from > at && (!here || p.name !== here.name); }).sort(function (a, b) { return a.from - b.from || a.state - b.state; })[0];
        if (!here && !next) { drop('now'); return; }
        var box = nodes.get('now'), lines = [here && [w.now, here.name, w.until(common.dayMonth(here.to, language))], next && [w.next, next.name, w.since(common.dayMonth(next.from, language))]].filter(Boolean), key = JSON.stringify(lines);
        if (!box) { box = document.createElement('div'); box.className = 'univer-app-plan-now'; nodes.set('now', box); }
        if (box.dataset.key !== key) {
            box.dataset.key = key;
            box.replaceChildren(...lines.map(function (line) {
                var p = document.createElement('p'), name = document.createElement('b'), rest = document.createElement('span');
                name.textContent = line[1]; rest.textContent = line[2]; p.append(line[0], name, ' ', rest); return p;
            }));
        }
        var first = document.querySelector('#l4 td.center>table.mt:not(.univer-app-empty-panel)') || list[0].table; if (box.nextElementSibling !== first) first.before(box);
    }
    function calendar() {
        var list = panels().filter(function (p) { return p.semester; }), dated = list.map(function (p) { return /\d{2}\.\d{2}\.\d{4}/.test(p.table.textContent); });
        var w = words(), items = [];
        document.querySelectorAll('#l4 .univer-app-semester-nav>a').forEach(function (a) { var number = semesterOf(clean(a)); if (number) say(a, 'data-univer-plan-text', w.semester(number)); });
        list.forEach(function (p) { items = items.concat(dates(p.table, w)); }); today(items, list, w);
        var last = dated.lastIndexOf(true), bare = last < 0 ? [] : list.slice(last + 1);
        if (!bare.length) { drop('note'); return; }
        bare.forEach(function (p) {
            off(p.table);
            var anchor = p.table.previousElementSibling, name = anchor && anchor.matches('a[name]') ? anchor.getAttribute('name') : '';
            var link = name && Array.from(document.querySelectorAll('#l4 .univer-app-semester-nav a')).find(function (a) { return a.getAttribute('href') === '#' + name; });
            if (link) off(link);
        });
        var note = nodes.get('note'), text = words().empty(ranges(bare.map(function (p) { return p.semester; })));
        if (!note) { note = document.createElement('p'); note.className = 'univer-app-plan-note'; nodes.set('note', note); }
        if (note.textContent !== text) note.textContent = text;
        if (note.previousElementSibling !== list[last].table) list[last].table.after(note);
    }
    function css() {
        var S = ':root:root:root.univer-mobile';
        return `
${S} #l4 [data-univer-plan=off] { display:none!important; }
/* The polish sheet sizes titles and buttons in a layer; this layer comes before it and wins. */
@layer univer-pages { ${S} #l4 :is(tr.top>td,.univer-app-semester-nav>a)[data-univer-plan-text] { gap:0!important; font-size:0!important; } }
${S} #l4 :is(td,th)[data-univer-plan-text] { font-size:0!important; }
${S} #l4 :is(td,th)[data-univer-plan-text]::after { content:attr(data-univer-plan-text); font-size:14px; line-height:1.45; }
${S} #l4 th[data-univer-plan-text]::after { font-size:13px; }
${S} #l4 tr.top>td:is([data-univer-plan-text],:has(>a[data-univer-plan-text]))>a[data-univer-plan-text]::after, ${S} #l4 tr.top>td[data-univer-plan-text]::after { font-size:var(--u-fs-title,20px); font-weight:500; line-height:1.35; }
${S} #l4 td[data-univer-plan-name] { font-size:0!important; }
${S} #l4 td[data-univer-plan-name]::before { content:attr(data-univer-plan-name)!important; display:inline!important; position:static!important; margin:0!important; color:inherit!important; font-size:14px!important; font-weight:inherit!important; line-height:1.45!important; }
${S} #l4 :is(td,nav)>a[data-univer-plan-text] { font-size:0!important; }
${S} #l4 :is(td,nav)>a[data-univer-plan-text]::after { content:attr(data-univer-plan-text); font-size:14px; line-height:1.45; }
${S} #l4 td[data-univer-plan-field]::before { content:attr(data-univer-plan-field)!important; }
${S} #l4 .univer-app-card-section>td { padding:16px 14px 8px!important; color:var(--u-ink)!important; font-weight:600!important; text-align:start!important; }
${S} #l4 .univer-app-plan-nav { margin:0 0 8px; }
${S} #l4 .univer-app-plan-now { box-sizing:border-box; width:100%; margin:16px 0; padding:14px 18px; border:1px solid var(--u-line); border-radius:12px; background:var(--u-surface); text-align:start; }
${S} #l4 .univer-app-plan-now p { margin:0!important; color:var(--u-muted)!important; font-size:14px!important; line-height:1.6!important; }
${S} #l4 .univer-app-plan-now b { color:var(--u-ink)!important; font-size:15px!important; font-weight:500!important; }
${S} .univer-app-plan-anchor { display:block; height:0; }
${S} #l4 p.univer-app-plan-note { box-sizing:border-box; width:100%; margin:16px 0 24px!important; padding:12px 16px!important; border:1px solid var(--u-line); border-radius:12px; background:var(--u-surface); color:var(--u-muted)!important; font-size:14px!important; line-height:1.45!important; text-align:start; }
`;
    }
    function apply(lang) {
        var on = document.readyState !== 'loading' && (PLAN.test(location.pathname) ? 'plan' : CALENDAR.test(location.pathname) ? 'calendar' : '');
        if (!on || !document.querySelector('#l4')) return;
        language = lang || 'ru'; wanted = new Map();
        if (on === 'plan') plan(); else calendar();
        end();
        if (!style || !style.isConnected) { style = document.createElement('style'); style.id = 'univer-plan-style'; style.textContent = css(); (document.head || document.documentElement).appendChild(style); }
    }
    function release() {
        wanted = new Map(); end();
        unlink(); Array.from(nodes.keys()).forEach(drop);
        style?.remove(); style = null;
    }
    window.__univerPlanV1 = {apply:apply, release:release};
})();
