/* Exams, Midterm and tests as a student asks about them: when, where and how. The exam pages (/student/myexam/schedule/,
   /student/mymidterm/schedule/) get the nearest exam, the days ahead and the passed ones folded; the instructions there and on
   the tests page (/student/testlist/) fold under their heading, and a test's row says when it opens in words. The site's
   tables stay in the page (hidden while the view stands, their handlers used by the start button) and release() takes
   everything back. Read from the page only; nothing is kept. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerExamsV1) return;
    var common = window.__univerCommonV1, clean = common.clean, ownRows = common.ownRows, setText = common.setText;
    var language = 'ru', style = null, view = null, marks = [], folds = new Map(), notes = new Map(), timer = 0, watcher = null, applied = false, pastOpen = false, entered = false;
    var PAGE = /^\/student\/my(exam|midterm)\/schedule(?:\/|$)/i, TESTS = /^\/student\/testlist\/?$/i, COURSES = /^\/student\/discussion\/index(?:\/|$)/i;
    function el(tag, cls, text) { var node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; }
    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    function words() {
        return language === 'en' ? {nextExam:'Next exam', nextMidterm:'Next midterm', nextConsult:'Next consultation', exam:'Exam', midterm:'Midterm', consult:'Consultation', schedule:'Exam schedule',
            today:'today', tomorrow:'tomorrow', inDays:function (n) { return 'in ' + n + ' days'; }, inTime:function (h, m) { return 'in ' + [h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' '); },
            past:function (n) { return 'Passed (' + n + ')'; }, allPast:'Nothing is left on this schedule.', room:function (r) { return 'room ' + r; }, noPlace:'place not given yet', link:'Open link', start:'Start', before:'Consultation', at:'at',
            show:'Show', hide:'Hide', files:function (n) { return n + (n === 1 ? ' file' : ' files'); }, video:'video', online:'Chrome and the extension for online exams',
            days:['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']} :
            language === 'kz' ? {nextExam:'Ең жақын емтихан', nextMidterm:'Ең жақын Midterm', nextConsult:'Ең жақын кеңес', exam:'Емтихан', midterm:'Midterm', consult:'Кеңес', schedule:'Емтихан кестесі',
            today:'бүгін', tomorrow:'ертең', inDays:function (n) { return n + ' күннен кейін'; }, inTime:function (h, m) { return [h ? h + ' сағ' : '', m ? m + ' мин' : ''].filter(Boolean).join(' ') + ' кейін'; },
            past:function (n) { return 'Өткендері (' + n + ')'; }, allPast:'Бұл кестеде алда ештеңе қалмады.', room:function (r) { return r + '-дәрісхана'; }, noPlace:'орны әлі көрсетілмеген', link:'Сілтемені ашу', start:'Бастау', before:'Кеңес', at:'',
            show:'Көрсету', hide:'Жасыру', files:function (n) { return n + ' файл'; }, video:'бейне', online:'онлайн емтиханға арналған Chrome мен кеңейтім',
            days:['жексенбі', 'дүйсенбі', 'сейсенбі', 'сәрсенбі', 'бейсенбі', 'жұма', 'сенбі']} :
            {nextExam:'Ближайший экзамен', nextMidterm:'Ближайший Midterm', nextConsult:'Ближайшая консультация', exam:'Экзамен', midterm:'Midterm', consult:'Консультация', schedule:'Расписание экзаменов',
            today:'сегодня', tomorrow:'завтра', inDays:function (n) { return 'через ' + n + ' ' + plural(n, 'день', 'дня', 'дней'); }, inTime:function (h, m) { return 'через ' + [h ? h + ' ч' : '', m ? m + ' мин' : ''].filter(Boolean).join(' '); },
            past:function (n) { return 'Прошедшие (' + n + ')'; }, allPast:'В этом расписании всё уже прошло.', room:function (r) { return 'ауд. ' + r; }, noPlace:'место пока не указано', link:'Открыть ссылку', start:'Начать', before:'Консультация', at:'в',
            show:'Показать', hide:'Скрыть', files:function (n) { return n + ' ' + plural(n, 'файл', 'файла', 'файлов'); }, video:'видео', online:'Chrome и расширение для онлайн-экзамена',
            days:['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']};
    }
    function capital(text) { return text.charAt(0).toLocaleUpperCase() + text.slice(1); }
    var when = common.moment;
    function clock(date) { return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0'); }
    function midnight(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
    function distance(date, now) { return Math.round((midnight(date) - midnight(now)) / 86400000); }
    function dayMonth(date) { return common.dayMonth(date, language); }
    function dayTitle(date) { var w = words(); return capital(w.days[date.getDay()]) + ', ' + dayMonth(date); }
    function relative(date, now) { var w = words(), n = distance(date, now); return n < 0 ? '' : n === 0 ? w.today : n === 1 ? w.tomorrow : w.inDays(n); }
    // The nearest exam counts in days while it is on another day, and in hours and minutes on its own day.
    function countdown(date, now) {
        if (distance(date, now) >= 1) return relative(date, now);
        var minutes = Math.max(1, Math.ceil((date - now) / 60000)), hours = Math.floor(minutes / 60);
        return words().inTime(hours, minutes % 60);
    }
    // «Корп: ФИТ | Ауд.: 304» → «ФИТ, ауд. 304»; a hall or «Онлайн» keeps its own name.
    function place(text) {
        var at = common.placeOf(text); if (!at) return text;
        if (/^(онлайн|online)$/i.test(at.room)) return at.room;
        return [at.building, /^\d+\s?\p{L}?(?:-\d+)?$/u.test(at.room) ? words().room(at.room.replace(/\s/g, '')) : at.room].filter(Boolean).join(', ') || words().noPlace;
    }
    // «(Стандартный [Устно (офлайн)] , ИС Univer)»: the brackets say how the exam is held; the rest is the system's own.
    function form(text) { var m = /\[([^\]]+)\]/.exec(text); return (m ? m[1] : text.replace(/^\(|\)$/g, '')).trim(); }
    function schedule() {
        var list = document.querySelector('#l4 #scheduleList'), host = list && list.closest('td'); if (!host) return null;
        var head = Array.from(host.querySelectorAll('table')).find(function (table) {
            var rows = ownRows(table);
            return table !== list && rows.length === 1 && rows[0].cells.length > 3 && Array.from(rows[0].cells).every(function (c) { return c.tagName === 'TH'; });
        });
        var labels = head ? Array.from(ownRows(head)[0].cells, clean) : [];
        var find = function (pattern, fallback) { var i = labels.findIndex(function (l) { return pattern.test(l); }); return i >= 0 ? i : fallback; };
        var column = {name:find(/дисципл|пән|subject|discipline|course/i, 0), teacher:find(/преподав|оқытушы|teacher|lecturer|member/i, 1), kind:find(/^(тип|түрі|type)$/i, 2),
            place:find(/аудитор|room|auditor/i, 3), links:find(/ссылк|сілтеме|link/i, 5)};
        var current = null, items = [], whole = true;
        ownRows(list).forEach(function (row) {
            var cells = Array.from(row.cells);
            if (cells.length === 1 && cells[0].tagName === 'TH') { current = when(clean(cells[0])) || current; return; }
            var at = when(row.id) || current, get = function (i) { return cells[i] ? clean(cells[i]) : ''; };
            // A row this reader does not know leaves the site's table in sight: nothing of the schedule may go missing.
            if (cells.length < 4 || cells.some(function (c) { return c.tagName === 'TH'; }) || !at || !get(column.name)) { whole = false; return; }
            var note = cells[column.kind] ? Array.from(cells[column.kind].querySelectorAll('i,em'), clean).join(' ') : '', kind = get(column.kind).replace(note, '').trim();
            var links = cells[column.links] ? Array.from(cells[column.links].querySelectorAll('a[href]')).filter(function (a) { return /^https?:$/.test(a.protocol) && !a.classList.contains('take-exam') && a.getAttribute('href') !== '#'; }) : [];
            var take = row.querySelector('a.take-exam');
            items.push({at:at, id:row.id || '', name:get(column.name), teacher:get(column.teacher), kindText:kind, note:note, place:get(column.place), column:column.name,
                kind:/^(консультац|кеңес|consult)/i.test(kind) ? 'consult' : /^(экзамен|емтихан|exam|midterm)/i.test(kind) ? 'exam' : 'other',
                links:links.map(function (a) { return {href:a.href, text:clean(a), target:a.target}; }), take:!!take && !take.classList.contains('unactiveExam'), takeText:take ? clean(take) : ''});
        });
        if (!items.length || !whole) return null;
        var outer = function (node) { while (node.parentElement !== host) node = node.parentElement; return node; };
        items.sort(function (a, b) { return a.at - b.at; }); // equal times keep the site's order
        return {list:list, items:items, sources:Array.from(new Set([head ? outer(head) : null, outer(list)].filter(Boolean)))};
    }
    // The start button finds the site's link when it is pressed, so a list the site has drawn again still starts the exam.
    function start(item) {
        var list = document.getElementById('scheduleList'), row = list && ownRows(list).find(function (r) { return r.id === item.id && r.cells[item.column] && clean(r.cells[item.column]) === item.name && r.querySelector('a.take-exam'); });
        var link = row && row.querySelector('a.take-exam');
        if (link && !link.classList.contains('unactiveExam')) link.click();
    }
    function actions(item, w) {
        if (!item.links.length && !item.take) return null;
        var box = el('p', 'univer-app-exam-actions');
        if (item.take) {
            var button = el('button', 'univer-app-exam-start', item.takeText || w.start); button.type = 'button';
            button.addEventListener('click', function (event) { if (event.isTrusted) start(item); }); box.appendChild(button);
        }
        item.links.forEach(function (link) {
            var a = el('a', 'univer-app-exam-link', /^(ссылка|сілтеме|link)?$/i.test(link.text) ? w.link : link.text); a.href = link.href; a.rel = 'noopener'; if (link.target) a.target = link.target;
            try { a.title = new URL(link.href).hostname; } catch (_) { }
            box.appendChild(a);
        });
        return box;
    }
    function kindLabel(item, midterm, w) { return item.kind === 'consult' ? w.consult : item.kind === 'exam' ? midterm ? w.midterm : w.exam : item.kindText; }
    function row(item, midterm, w) {
        var li = el('li', 'univer-app-exam-item'); li.dataset.kind = item.kind;
        li.appendChild(el('time', 'univer-app-exam-time', clock(item.at)));
        var main = el('div', 'univer-app-exam-main'), facts = el('p', 'univer-app-exam-facts'), how = form(item.note);
        main.appendChild(el('p', 'univer-app-exam-name', item.name));
        var kind = el('span', 'univer-app-exam-kind', kindLabel(item, midterm, w)); if (kind.textContent) facts.appendChild(kind);
        if (how) { var held = el('span', '', how); held.title = item.note; facts.appendChild(held); }
        if (item.teacher) facts.appendChild(el('span', '', item.teacher));
        if (facts.childNodes.length) main.appendChild(facts);
        li.appendChild(main);
        var side = el('div', 'univer-app-exam-side'); if (item.place) side.appendChild(el('span', 'univer-app-exam-place', place(item.place)));
        var acts = actions(item, w); if (acts) side.appendChild(acts);
        if (side.childNodes.length) li.appendChild(side);
        return li;
    }
    function days(items, midterm, w, now) {
        var list = el('ol', 'univer-app-exam-days'), last = null, rows = null;
        items.forEach(function (item) {
            var key = midnight(item.at).getTime();
            if (key !== last) {
                last = key; var day = el('li', 'univer-app-exam-day'), head = el('div', 'univer-app-exam-day-head'), ahead = relative(item.at, now);
                head.appendChild(el('h3', 'univer-app-exam-date', dayTitle(item.at)));
                var note = el('span', 'univer-app-exam-ahead', ahead); note.dataset.day = String(key); head.appendChild(note); if (!ahead) note.hidden = true;
                rows = el('ul', 'univer-app-exam-list'); day.append(head, rows); list.appendChild(day);
            }
            rows.appendChild(row(item, midterm, w));
        });
        return list;
    }
    function hero(next, items, midterm, w, now) {
        var card = el('section', 'univer-app-exam-next'), main = el('div', 'univer-app-exam-next-main'), how = form(next.note);
        main.appendChild(el('p', 'univer-app-exam-next-label', next.kind === 'consult' ? w.nextConsult : midterm ? w.nextMidterm : w.nextExam));
        main.appendChild(el('h2', 'univer-app-exam-next-name', next.name));
        main.appendChild(el('p', 'univer-app-exam-next-when', dayTitle(next.at) + ', ' + clock(next.at)));
        var facts = [next.place ? place(next.place) : '', how, next.teacher].filter(Boolean); if (facts.length) main.appendChild(el('p', 'univer-app-exam-next-facts', facts.join(' · ')));
        // The same course's consultation still to come, when it stands before the exam.
        var talk = next.kind === 'consult' ? null : items.find(function (i) { return i.kind === 'consult' && i.name === next.name && i.at > now && i.at < next.at; });
        if (talk) main.appendChild(el('p', 'univer-app-exam-next-facts', w.before + ': ' + [dayMonth(talk.at) + (w.at ? ' ' + w.at + ' ' : ', ') + clock(talk.at), talk.place ? place(talk.place) : ''].filter(Boolean).join(', ')));
        var acts = actions(next, w); if (acts) main.appendChild(acts);
        card.append(main, el('p', 'univer-app-exam-count', capital(countdown(next.at, now)))); return card;
    }
    function draw() {
        var found = PAGE.test(location.pathname) ? schedule() : null; if (!found) { drop(); return; }
        // An exam of today stays in the list all day: its time says it has begun, and its start button may be needed.
        var now = new Date(), w = words(), midterm = /mymidterm/i.test(location.pathname), today = midnight(now);
        var ahead = found.items.filter(function (i) { return i.at >= today; }), past = found.items.filter(function (i) { return i.at < today; }).reverse();
        var future = found.items.filter(function (i) { return i.at > now; }), next = future.find(function (i) { return i.kind === 'exam'; }) || future[0] || null;
        var signature = JSON.stringify([language, today.getTime(), found.items.indexOf(next), found.items]);
        if (view && view.signature === signature && view.node.isConnected && view.node.nextElementSibling === found.sources[0]) { tick(); return; }
        var focus = view && view.node.contains(document.activeElement) ? document.activeElement.className : '';
        drop();
        var node = el('section', 'univer-app-exams'), parts = []; node.setAttribute('aria-label', w.schedule);
        if (next) { var card = hero(next, found.items, midterm, w, now); node.appendChild(card); parts.push(card); }
        else node.appendChild(el('p', 'univer-app-exam-none', w.allPast));
        if (ahead.length) { var list = days(ahead, midterm, w, now); node.appendChild(list); parts = parts.concat(Array.from(list.children)); }
        if (past.length) {
            var box = el('section', 'univer-app-exam-past'), toggle = el('button', 'univer-app-exam-past-toggle', w.past(past.length)), old = days(past, midterm, w, now); toggle.type = 'button';
            if (!next) pastOpen = true;
            old.hidden = !pastOpen; toggle.setAttribute('aria-expanded', String(pastOpen));
            toggle.addEventListener('click', function (event) {
                pastOpen = old.hidden; toggle.setAttribute('aria-expanded', String(pastOpen)); var motion = event.detail > 0 && window.__univerMotionUI;
                if (pastOpen) { old.hidden = false; if (motion) motion.resize(old, 0); }
                else if (motion && motion.collapse) motion.collapse(old, function () { old.hidden = !pastOpen; }); else old.hidden = true;
            });
            box.append(toggle, old); node.appendChild(box); parts.push(box);
        }
        found.sources[0].before(node); found.sources.forEach(function (source) { mark(source, 'univer-app-exams-source'); });
        view = {node:node, signature:signature, sources:found.sources, next:next, count:node.querySelector('.univer-app-exam-count')};
        if (focus) node.querySelector('.' + focus.split(' ')[0])?.focus({preventScroll:true});
        // The site opens its start link by changing the link's class, which no pass of the adapter would notice.
        watcher = new MutationObserver(function () { if (applied) draw(); }); watcher.observe(found.list, {attributes:true, attributeFilter:['class'], subtree:true});
        timer = setInterval(function () { if (applied && !document.hidden) draw(); }, 30000);
        if (!entered) { entered = true; parts.slice(0, 6).forEach(function (part, i) { window.__univerMotionUI?.reveal(part, 'tile', i * 32); }); }
    }
    function tick() {
        var now = new Date(); if (view.next && view.count) setText(view.count, capital(countdown(view.next.at, now)));
    }
    function drop() {
        clearInterval(timer); timer = 0; watcher?.disconnect(); watcher = null; if (!view) return;
        view.node.remove(); view.sources.forEach(function (source) { unmark(source, 'univer-app-exams-source'); }); view = null;
    }
    function mark(node, cls) { if (node.classList.contains(cls)) return; node.classList.add(cls); marks.push([node, cls]); }
    function unmark(node, cls) { marks = marks.filter(function (m) { return m[0] !== node || m[1] !== cls; }); node.classList.remove(cls); if (!node.getAttribute('class')) node.removeAttribute('class'); }
    // «Инструкция» (files, a video, the online exam's setup links) opens folded to its heading, which says what is inside.
    function instructions() {
        if (!PAGE.test(location.pathname) && !TESTS.test(location.pathname) && !COURSES.test(location.pathname)) return;
        document.querySelectorAll('#l4 table.mt').forEach(function (panel) {
            var top = ownRows(panel)[0], head = top && top.classList.contains('top') ? top.querySelector('td.ct') : null, record = folds.get(panel);
            if (!record) {
                if (!head || !/^(инструкц|нұсқаул|instruction)/i.test(clean(head)) || !panel.querySelector('a[href],iframe,video')) return;
                var button = el('button', 'univer-app-guide-toggle'); button.type = 'button'; button.append(el('span', 'univer-app-guide-inside'), el('span', 'univer-app-guide-word'));
                record = {button:button, open:false, closing:false}; folds.set(panel, record);
                button.addEventListener('click', function (event) { toggleGuide(panel, record, event.detail > 0); });
                head.appendChild(button); mark(panel, 'univer-app-guide'); mark(panel, 'univer-app-guide-folded');
            }
            var w = words(), files = panel.querySelectorAll('a[href$=".pdf" i]').length;
            setText(record.button.firstChild, [files ? w.files(files) : '', panel.querySelector('iframe,video') ? w.video : '', panel.querySelector('a[href*="chromewebstore.google.com"]') ? w.online : ''].filter(Boolean).join(', '));
            setText(record.button.lastChild, record.open ? w.hide : w.show); record.button.setAttribute('aria-expanded', String(record.open));
        });
    }
    function toggleGuide(panel, record, animate) {
        var motion = animate && window.__univerMotionUI; record.open = !record.open;
        setText(record.button.lastChild, record.open ? words().hide : words().show); record.button.setAttribute('aria-expanded', String(record.open));
        var before = motion ? panel.getBoundingClientRect().height : 0;
        if (record.open) { if (panel.classList.contains('univer-app-guide-folded')) record.height = before; unmark(panel, 'univer-app-guide-folded'); if (motion) motion.resize(panel, before); }
        else if (motion && motion.shut && record.height) motion.shut(panel, record.height, function () { if (!record.open) mark(panel, 'univer-app-guide-folded'); });
        else mark(panel, 'univer-app-guide-folded');
    }
    // The tests page: one line a test. Its two dates read as words («30 декабря, 17:00–20:00 · через 8 дней»), the state as a tag.
    function tests() {
        if (!TESTS.test(location.pathname)) return;
        document.querySelectorAll('#l4 table.inner').forEach(function (table) {
            var head = table.querySelector(':scope>thead>tr>th>.full-width'); if (!head || head.children.length !== 7) return;
            mark(table, 'univer-app-tests'); var now = new Date();
            // The Kazakh page keeps one heading in Russian.
            if (language === 'kz' && /^контроль$/i.test(clean(head.children[2]))) say(head.children[2], 'data-univer-when', 'Бақылау');
            table.querySelectorAll(':scope>tbody>tr>td>.full-width').forEach(function (line) {
                if (line.children.length !== 7) return;
                var time = line.children[4], dates = common.stamps(clean(time)).filter(function (s) { return s.timed; }), from = dates[0]?.at, to = dates[1]?.at;
                if (from && to) {
                    var soon = from > now ? relative(from, now) : '';
                    say(time, 'data-univer-when', (midnight(from).getTime() === midnight(to).getTime() ? dayMonth(from) + ', ' + clock(from) + '–' + clock(to) : dayMonth(from) + ', ' + clock(from) + ' – ' + dayMonth(to) + ', ' + clock(to)) + (soon ? ' · ' + soon : ''));
                }
                var state = line.children[5].querySelector('span'), text = state ? clean(state) : '';
                if (text) { mark(state, 'univer-app-test-state'); say(state, 'data-univer-state', /^(завершен|аяқталды|completed|finished)/i.test(text) ? 'done' : /^(активн|белсенді|active)/i.test(text) ? 'open' : 'other'); }
            });
        });
    }
    function say(node, name, value) { if (node.getAttribute(name) !== value) node.setAttribute(name, value); if (!notes.has(node)) notes.set(node, name); }
    function css() {
        var P = ':root.univer-mobile', S = ':root:root:root.univer-mobile #l4';
        return `
${S} .univer-app-exams-source { display:none!important; }
${P} .univer-app-exams { display:flex; flex-direction:column; gap:24px; margin:8px 0 24px; text-align:start; font-variant-numeric:tabular-nums; }
${P} .univer-app-exams :is(h2,h3,p,ul,ol,li,time) { margin:0!important; padding:0; border:0; background:none; text-align:start!important; list-style:none; }
${P} .univer-app-exams [hidden] { display:none!important; }
${P} .univer-app-exam-next { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:12px 24px; padding:20px 24px; border:1px solid var(--u-brand-line); border-radius:12px; background:var(--u-brand-soft); }
${P} .univer-app-exam-next-main { flex:1 1 320px; display:flex; flex-direction:column; gap:4px; min-width:0; }
${P} p.univer-app-exam-next-label { color:var(--u-muted)!important; font-size:13px!important; font-weight:500!important; line-height:1.4!important; }
${P} h2.univer-app-exam-next-name { color:var(--u-ink)!important; font-size:22px!important; font-weight:600!important; line-height:1.3!important; overflow-wrap:anywhere; }
${P} p.univer-app-exam-next-when { color:var(--u-ink)!important; font-size:16px!important; font-weight:500!important; line-height:1.45!important; }
${P} p.univer-app-exam-next-facts { color:var(--u-text)!important; font-size:14px!important; line-height:1.45!important; overflow-wrap:anywhere; }
${P} p.univer-app-exam-count { color:var(--u-brand)!important; font-size:22px!important; font-weight:600!important; line-height:1.3!important; white-space:nowrap; }
${P} p.univer-app-exam-none { padding:16px 20px!important; border:1px solid var(--u-line)!important; border-radius:12px; background:var(--u-surface)!important; color:var(--u-text)!important; font-size:15px!important; line-height:1.45!important; }
${P} ol.univer-app-exam-days { display:flex; flex-direction:column; gap:20px; }
${P} li.univer-app-exam-day { display:flex; flex-direction:column; gap:8px; }
${P} .univer-app-exam-day-head { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; }
${P} h3.univer-app-exam-date { color:var(--u-ink)!important; font-size:16px!important; font-weight:600!important; line-height:1.35!important; }
${P} .univer-app-exam-ahead { color:var(--u-muted); font-size:13px; line-height:1.4; }
${P} ul.univer-app-exam-list { overflow:hidden; border:1px solid var(--u-line)!important; border-radius:12px; background:var(--u-surface)!important; }
${P} li.univer-app-exam-item { display:grid; grid-template-columns:52px minmax(0,1fr) minmax(0,auto); align-items:start; gap:4px 16px; padding:12px 20px!important; }
${P} li.univer-app-exam-item+li.univer-app-exam-item { border-top:1px solid var(--u-line)!important; }
${P} time.univer-app-exam-time { color:var(--u-ink); font-size:16px; font-weight:600; line-height:1.4; }
${P} .univer-app-exam-main { min-width:0; }
${P} p.univer-app-exam-name { color:var(--u-ink)!important; font-size:16px!important; font-weight:600!important; line-height:1.4!important; overflow-wrap:anywhere; }
${P} li.univer-app-exam-item[data-kind=consult] :is(time.univer-app-exam-time,p.univer-app-exam-name) { font-weight:500!important; }
${P} p.univer-app-exam-facts { display:flex; flex-wrap:wrap; align-items:center; gap:4px 12px; margin-top:4px!important; color:var(--u-text)!important; font-size:13px!important; line-height:1.45!important; }
${P} .univer-app-exam-kind { padding:1px 8px; border:1px solid var(--u-line); border-radius:6px; background:var(--u-surface-2); color:var(--u-muted); font-weight:500; }
${P} li.univer-app-exam-item[data-kind=exam] .univer-app-exam-kind { border-color:var(--u-brand-line); background:var(--u-brand-soft); color:var(--u-ink); font-weight:600; }
${P} .univer-app-exam-side { display:flex; flex-direction:column; align-items:flex-end; gap:8px; min-width:0; max-width:280px; }
${P} .univer-app-exam-place { color:var(--u-ink); font-size:15px; font-weight:500; line-height:1.45; text-align:end; overflow-wrap:anywhere; }
${P} p.univer-app-exam-actions { display:flex; flex-wrap:wrap; gap:8px; }
${P} .univer-app-exam-next p.univer-app-exam-actions { margin-top:12px!important; }
${P} .univer-app-exams a.univer-app-exam-link, ${P} .univer-app-exams button.univer-app-exam-start { display:inline-flex!important; align-items:center; box-sizing:border-box; width:auto!important; min-width:0!important; min-height:36px!important; margin:0!important; padding:0 14px!important; border:1px solid var(--u-line-strong)!important; border-radius:8px!important; background:var(--u-surface)!important; color:var(--u-ink)!important; font:inherit; font-size:14px!important; font-weight:500!important; text-decoration:none!important; cursor:pointer; transition:background-color .15s ease, border-color .15s ease; }
${P} .univer-app-exams a.univer-app-exam-link:hover { border-color:var(--u-brand)!important; background:var(--u-surface-2)!important; }
${P} .univer-app-exams button.univer-app-exam-start { border-color:var(--u-brand)!important; background:var(--u-brand)!important; color:#fff!important; }
${P} .univer-app-exams button.univer-app-exam-start:hover { background:var(--u-brand-strong)!important; }
${P} .univer-app-exam-past { display:flex; flex-direction:column; align-items:stretch; gap:16px; }
${P} .univer-app-exams button.univer-app-exam-past-toggle { align-self:flex-start; display:inline-flex!important; align-items:center; gap:8px; width:auto!important; min-width:0!important; min-height:36px!important; margin:0!important; padding:0 14px 0 10px!important; border:1px solid var(--u-line)!important; border-radius:8px!important; background:var(--u-surface)!important; color:var(--u-ink)!important; font:inherit; font-size:14px!important; font-weight:500!important; cursor:pointer; transition:background-color .15s ease; }
${P} .univer-app-exams button.univer-app-exam-past-toggle:hover { background:var(--u-surface-2)!important; }
${P} button.univer-app-exam-past-toggle::before { content:''; width:7px; height:7px; margin:0 3px; border:solid currentColor; border-width:0 1.8px 1.8px 0; transform:rotate(-45deg); transition:transform .2s cubic-bezier(.4,0,.2,1); }
${P} button.univer-app-exam-past-toggle[aria-expanded=true]::before { transform:translateY(-2px) rotate(45deg); }
${P} .univer-app-exam-past :is(time.univer-app-exam-time,p.univer-app-exam-name,.univer-app-exam-place) { color:var(--u-text)!important; font-weight:500!important; }
@media (max-width:640px) {
 ${P} li.univer-app-exam-item { grid-template-columns:52px minmax(0,1fr); padding:12px 16px!important; }
 ${P} .univer-app-exam-side { grid-column:2; align-items:flex-start; max-width:none; }
 ${P} .univer-app-exam-place { text-align:start; }
 ${P} .univer-app-exam-next { padding:16px; }
}
${S} table.univer-app-guide.univer-app-guide-folded>tbody>tr:not(.top) { display:none!important; }
${S} table.univer-app-guide>tbody>tr.top>td.ct { display:flex!important; flex-wrap:wrap; align-items:center; gap:4px 16px; }
${S} button.univer-app-guide-toggle { flex:1 1 240px; display:inline-flex!important; align-items:center; justify-content:space-between; gap:12px; width:auto!important; min-width:0!important; min-height:36px!important; margin:0!important; padding:0!important; border:0!important; border-radius:8px!important; background:none!important; box-shadow:none!important; color:var(--u-muted)!important; font:inherit; font-size:13px!important; font-weight:400!important; line-height:1.4!important; text-align:start!important; cursor:pointer; }
${S} .univer-app-guide-word { flex:none; margin-inline-start:auto; padding:6px 14px; border:1px solid var(--u-line); border-radius:8px; background:var(--u-surface); color:var(--u-ink); font-size:14px; font-weight:500; transition:background-color .15s ease, border-color .15s ease; }
${S} button.univer-app-guide-toggle:hover .univer-app-guide-word { border-color:var(--u-brand-line); background:var(--u-brand-soft); }
${S} table.univer-app-tests .full-width { display:grid!important; grid-template-columns:minmax(0,1.7fr) minmax(0,1.2fr) minmax(0,1.3fr) minmax(0,1.2fr) minmax(0,1.5fr) 104px 96px; align-items:center; gap:4px 16px; float:none!important; width:auto!important; padding:0!important; }
${S} table.univer-app-tests .full-width>div { float:none!important; width:auto!important; min-width:0!important; padding:0!important; color:var(--u-text); font-size:14px!important; line-height:1.45!important; text-align:start!important; overflow-wrap:anywhere; }
${S} table.univer-app-tests>thead .full-width>div { color:var(--u-muted); font-size:13px!important; font-weight:500!important; }
${S} table.univer-app-tests>tbody .full-width>div:first-child { color:var(--u-ink); font-size:15px!important; font-weight:600!important; }
${S} table.univer-app-tests>tbody .full-width>div:nth-child(2)>span { color:var(--u-muted)!important; font-size:13px!important; }
@layer univer-pages { ${S} table.univer-app-tests>thead .full-width>div[data-univer-when] { font-size:0!important; } }
${S} table.univer-app-tests>thead .full-width>div[data-univer-when]::before { color:inherit!important; font-size:13px!important; }
${S} table.univer-app-tests>tbody>tr>td { padding:12px 16px!important; }
${S} table.univer-app-tests>thead>tr>:is(th,td) { padding:10px 16px!important; }
${S} table.univer-app-tests .full-width>div[data-univer-when] { font-size:0!important; }
${S} table.univer-app-tests .full-width>div[data-univer-when]::before { content:attr(data-univer-when); color:var(--u-ink); font-size:14px; font-weight:500; line-height:1.45; }
${S} span.univer-app-test-state { display:inline-flex; align-items:center; padding:2px 8px; border:1px solid var(--u-line); border-radius:6px; background:var(--u-surface-2); color:var(--u-muted)!important; font-size:13px!important; font-weight:500; line-height:1.4; }
${S} span.univer-app-test-state[data-univer-state=open] { border-color:var(--u-brand-line); background:var(--u-brand-soft); color:var(--u-ink)!important; }
${S} table.univer-app-tests .full-width>div:last-child>a { display:inline-flex!important; align-items:center; justify-content:center; box-sizing:border-box; min-height:36px; padding:0 14px!important; border:1px solid var(--u-line-strong)!important; border-radius:8px!important; background:var(--u-surface)!important; color:var(--u-ink)!important; font-size:14px!important; font-weight:500!important; text-decoration:none!important; }
${S} table.univer-app-tests .full-width>div:last-child>a:hover { border-color:var(--u-brand)!important; background:var(--u-brand-soft)!important; }
@media (max-width:899px) {
 ${S} table.univer-app-tests>thead { display:none!important; }
 ${S} table.univer-app-tests>tbody .full-width { grid-template-columns:minmax(0,1fr) auto; }
 ${S} table.univer-app-tests>tbody .full-width>div:first-child { grid-area:1/1; }
 ${S} table.univer-app-tests>tbody .full-width>div:nth-child(6) { grid-area:1/2; }
 ${S} table.univer-app-tests>tbody .full-width>div:nth-child(5) { grid-area:2/1/3/3; }
 ${S} table.univer-app-tests>tbody .full-width>div:is(:nth-child(2),:nth-child(3),:nth-child(4)) { grid-column:1; }
 ${S} table.univer-app-tests>tbody .full-width>div:last-child { grid-area:3/2/6/3; align-self:end; }
}
@media print { .univer-app-exams [hidden] { display:revert!important; } .univer-app-exam-past-toggle, .univer-app-guide-toggle, .univer-app-exam-actions { display:none!important; } }
`;
    }
    function apply(lang) {
        language = lang || 'ru'; var path = location.pathname;
        if (document.readyState === 'loading' || !PAGE.test(path) && !TESTS.test(path) && !COURSES.test(path)) return;
        applied = true;
        if (!style || !style.isConnected) { style = el('style'); style.id = 'univer-exams-style'; style.textContent = css(); (document.head || document.documentElement).appendChild(style); }
        draw(); instructions(); tests();
    }
    function release() {
        applied = false; drop();
        folds.forEach(function (record, panel) { window.__univerMotionUI?.stop(panel); record.button.remove(); }); folds.clear();
        marks.slice().forEach(function (m) { unmark(m[0], m[1]); }); marks = [];
        notes.forEach(function (name, node) { node.removeAttribute(name); }); notes.clear();
        style?.remove(); style = null;
    }
    window.__univerExamsV1 = {apply:apply, release:release};
})();
