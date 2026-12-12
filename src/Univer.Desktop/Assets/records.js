/* Student records: the record book (/student/recbook/, a print document in the viewer) read as years, terms and course
   cards, and the last term's teachers under the advisor's card (/student/advicer/). Only classes and added nodes; the site's table stays in the page (hidden on screen, printed as it is), and
   release() takes everything back. Nothing is kept. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerRecordsV1) return;
    var common = window.__univerCommonV1, clean = common.clean, ownRows = common.ownRows;
    var language = 'ru', style = null, views = new Map(), hidden = new Set(), applied = false, teacherRead = null;
    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    function shown(n) { var text = String(Math.round(n * 100) / 100); return language === 'en' ? text : text.replace('.', ','); }
    function words() {
        return language === 'en' ? {book:'Record book', year:function (n) { return 'Year ' + n; }, courses:function (n) { return n + (n === 1 ? ' course' : ' courses'); },
            credits:function (n) { return shown(n) + (n === 1 ? ' credit' : ' credits'); }, teacher:'Teacher', examiner:'Examiner', noGrade:'No grade yet', teachers:'Teachers this term', teachersFrom:'From the record book'} :
            language === 'kz' ? {book:'Сынақ кітапшасы', year:function (n) { return n + '-курс'; }, courses:function (n) { return n + ' пән'; },
            credits:function (n) { return shown(n) + ' кредит'; }, teacher:'Оқытушы', examiner:'Емтихан алушы', noGrade:'Бағасы әлі жоқ', teachers:'Осы семестрдің оқытушылары', teachersFrom:'Сынақ кітапшасы бойынша'} :
            {book:'Зачётная книжка', year:function (n) { return n + ' курс'; }, courses:function (n) { return n + ' ' + plural(n, 'дисциплина', 'дисциплины', 'дисциплин'); },
            credits:function (n) { return shown(n) + ' ' + (n % 1 ? 'кредита' : plural(n, 'кредит', 'кредита', 'кредитов')); }, teacher:'Преподаватель', examiner:'Экзаменатор', noGrade:'Оценки ещё нет', teachers:'Преподаватели семестра', teachersFrom:'По зачётной книжке'};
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
    // The advisor page names no teachers: the record book's last term lists them. One GET per page life (redirect:'error',
    // a sign-in form = nothing); the list lives in memory only and never leaves the page.
    function readTeachers() {
        if (teacherRead) return teacherRead;
        var entry = teacherRead = {state:'wait', term:'', list:[]};
        if (typeof fetch !== 'function' || typeof DOMParser !== 'function') { entry.state = 'fail'; return entry; }
        fetch('/student/recbook/', {credentials:'same-origin', redirect:'error', cache:'no-store'}).then(function (response) {
            if (!response.ok) throw new Error('status');
            return response.text();
        }).then(function (text) {
            var doc = new DOMParser().parseFromString(text, 'text/html');
            if (doc.querySelector('#login_frm')) throw new Error('signed out');
            var table = Array.from(doc.querySelectorAll('table')).find(function (t) { return recordRows(t); });
            var data = table && recordRows(table), term = data && data.terms[data.terms.length - 1], byName = {};
            (term ? term.courses : []).forEach(function (c) {
                var name = String(c.teacher || '').trim(); if (!name) return;
                if (!byName[name]) entry.list.push(byName[name] = {name:name, courses:[]});
                if (byName[name].courses.indexOf(c.name) < 0) byName[name].courses.push(c.name);
            });
            entry.term = term ? term.title : ''; entry.state = 'done';
        }).catch(function () { entry.state = 'fail'; }).then(function () { if (applied) apply(language); });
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
}
@media print { .univer-app-recbook { display:none!important; } }
`;
    }
    function apply(lang) {
        language = lang || 'ru';
        if (document.readyState === 'loading' || !/^\/student\//i.test(location.pathname)) return;
        applied = true;
        recordBook(); teachers();
        if (views.size && (!style || !style.isConnected)) { style = el('style'); style.id = 'univer-records-style'; style.textContent = css(); (document.head || document.documentElement).appendChild(style); }
    }
    function release() {
        applied = false;
        Array.from(views.keys()).forEach(forget);
        hidden.forEach(function (node) { node.classList.remove('univer-app-records-source'); if (!node.getAttribute('class')) node.removeAttribute('class'); }); hidden.clear();
        style?.remove(); style = null;
    }
    window.__univerRecordsV1 = {apply:apply, release:release};
})();
