/* Read-only summaries on the tab pages: Бакалавр shows today's classes and the grade summary, the Е-услуги desk
   shows the latest requests. Each is read from the site's own GET page once per visit and never changes it.
   What a panel showed is kept in the site's storage of this profile, so the next visit draws it at once and the page read
   after it redraws only what differs. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerOverviewV1) return;
    var common = window.__univerCommonV1, clean = common.clean;
    var language = 'ru', active = false, owned = [], styled = new Map(), loads = new Map(), inflight = new Set(), controllers = new Set(), generation = 0, scheduleTimer, scheduleVisibility;
    function text(lang) {
        lang = lang || language;
        return lang === 'en' ? {room:'Room', today:'Today', grades:'Grades', requests:'My requests', loading:'Loading…', failed:'Could not load. Open the page itself.', stale:'Saved {0}. Could not refresh.', noClasses:'No classes today', classesToday:'Classes today', weekLabel:'Study week',
                allSchedule:'Full schedule', noMoreClasses:'No classes until the next semester', examPages:'Exam schedule', consult:'Consultation', classesOver:'This semester’s classes ended on {0}', classesOverNote:'The timetable below is the one that has ended.', tomorrow:'tomorrow', inDays:function (n) { return 'in ' + n + ' days'; }, examsAhead:'Exams and consultations', allGrades:'All grades', exam:'Exam', total:'Total', letter:'letter', allRequests:'All requests', noRequests:'No requests yet', now:'Now', next:'Next', done:'Finished', noGrades:'No grades yet', showAll:'Show all', collapse:'Show less', nextClasses:'Next classes', open:'Open request', upNow:'Class in progress', upNext:'Next class', then:'Then', last:'Last class today',
                work:'Independent work this week', workRead:'Read from the schedule on {0}', points:'max score: ', recent:'Latest grades', recentNote:'Topics come from your syllabus by class number.', outOf:'of',
                days:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']} :
            lang === 'kz' ? {room:'Дәрісхана', today:'Бүгін', grades:'Үлгерім', requests:'Менің өтінімдерім', loading:'Жүктелуде…', failed:'Жүктеу мүмкін болмады. Бетті ашыңыз.', stale:'{0} сақталған. Жаңарту мүмкін болмады.', noClasses:'Бүгін сабақ жоқ', classesToday:'Бүгінгі сабақтар', weekLabel:'Оқу аптасы',
                allSchedule:'Толық кесте', noMoreClasses:'Келесі семестрге дейін сабақ жоқ', examPages:'Емтихан кестесі', consult:'Кеңес', classesOver:'Осы семестрдің сабақтары {0} аяқталды', classesOverNote:'Төменде аяқталған сабақтардың кестесі көрсетілген.', tomorrow:'ертең', inDays:function (n) { return n + ' күннен кейін'; }, examsAhead:'Емтихандар мен кеңестер', allGrades:'Барлық бағалар', exam:'Емтихан', total:'Қорытынды', letter:'әріп', allRequests:'Барлық өтінімдер', noRequests:'Өтінімдер әлі жоқ', now:'Қазір', next:'Келесі', done:'Аяқталды', noGrades:'Бағалар әлі жоқ', showAll:'Барлығын көрсету', collapse:'Жасыру', nextClasses:'Келесі сабақтар', open:'Өтінімді ашу', upNow:'Сабақ жүріп жатыр', upNext:'Келесі сабақ', then:'Содан кейін', last:'Бүгінгі соңғы сабақ',
                work:'Осы аптадағы БӨЖ', workRead:'Кестеден оқылды: {0}', points:'ең жоғары балл: ', recent:'Соңғы бағалар', recentNote:'Тақырыптар силлабусыңыздан сабақ нөмірі бойынша алынды.', outOf:'/',
                days:['Жексенбі','Дүйсенбі','Сейсенбі','Сәрсенбі','Бейсенбі','Жұма','Сенбі']} :
            {room:'Ауд.', today:'Сегодня', grades:'Успеваемость', requests:'Мои заявки', loading:'Загрузка…', failed:'Не удалось загрузить. Откройте страницу целиком.', stale:'Сохранено {0}. Обновить не удалось.', noClasses:'Сегодня пар нет', classesToday:'Пар сегодня', weekLabel:'Учебная неделя',
                allSchedule:'Всё расписание', noMoreClasses:'Пар нет до следующего семестра', examPages:'Расписание экзаменов', consult:'Консультация', classesOver:'Занятия этого семестра закончились {0}', classesOverNote:'Ниже показано расписание, которое уже прошло.', tomorrow:'завтра', inDays:function (n) { var a = n % 10, b = n % 100; return 'через ' + n + ' ' + (a === 1 && b !== 11 ? 'день' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'дня' : 'дней'); }, examsAhead:'Экзамены и консультации', allGrades:'Вся успеваемость', exam:'Экзамен', total:'Итог', letter:'буква', allRequests:'Все заявки', noRequests:'Заявок пока нет', now:'Идёт', next:'Следующая', done:'Прошла', noGrades:'Оценок пока нет', showAll:'Показать все', collapse:'Свернуть', nextClasses:'Ближайшие пары', open:'Открыть заявку', upNow:'Идёт пара', upNext:'Следующая пара', then:'Затем', last:'Это последняя пара сегодня',
                work:'СРО на этой неделе', workRead:'Прочитано в расписании {0}', points:'макс. балл: ', recent:'Последние оценки', recentNote:'Темы взяты из вашего силлабуса по номеру занятия.', outOf:'из',
                days:['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота']};
    }
    // The same countdown words as the schedule page's summary card: "через 2 ч 15 мин", "ещё 25 мин".
    function duration(m) {
        var u = language === 'en' ? ['d','h','min'] : language === 'kz' ? ['күн','сағ','мин'] : ['д','ч','мин'];
        if (m < 60) return m + ' ' + u[2];
        if (m < 1440) return Math.floor(m / 60) + ' ' + u[1] + (m % 60 ? ' ' + m % 60 + ' ' + u[2] : '');
        var hours = Math.floor(m % 1440 / 60);
        return Math.floor(m / 1440) + ' ' + u[0] + (hours ? ' ' + hours + ' ' + u[1] : '');
    }
    function until(m) { return language === 'en' ? 'in ' + duration(m) : language === 'kz' ? duration(m) + ' кейін' : 'через ' + duration(m); }
    function left(m) { return language === 'en' ? duration(m) + ' left' : language === 'kz' ? duration(m) + ' қалды' : 'ещё ' + duration(m); }
    // A label that counts down to a moment; the half-minute refresh rewrites only its words, so the panel does not redraw every minute.
    function counter(node, prefix, kind, moment) { node.dataset.univerCountAt = String(moment); node.dataset.univerCountKind = kind; node.dataset.univerCountPrefix = prefix; tick(node, Date.now()); return node; }
    function tick(node, now) {
        var m = Math.max(1, Math.ceil((+node.dataset.univerCountAt - now) / 60000)), value = node.dataset.univerCountPrefix + (node.dataset.univerCountKind === 'left' ? left(m) : until(m));
        if (node.textContent !== value) node.textContent = value;
    }
    function tickCounts(root) { var now = Date.now(); root.querySelectorAll('[data-univer-count-at]').forEach(function (node) { tick(node, now); }); }
    function element(tag, cls, content) { var e = document.createElement(tag); if (cls) e.className = cls; if (content != null) e.textContent = content; return e; }
    async function read(url) {
        var abort = new AbortController(), timeout = setTimeout(function () { abort.abort(); }, 12000);
        var late = new Promise(function (_, reject) { abort.signal.addEventListener('abort', function () { reject(new Error('read cancelled')); }, {once:true}); });
        late.catch(function () { }); // fetch may throw before the race starts
        controllers.add(abort);
        try {
            var response = await Promise.race([fetch(url, {credentials:'same-origin', cache:'no-store', redirect:'error', signal:abort.signal}), late]);
            var final = new URL(response.url, location.origin);
            if (response.status !== 200 || final.origin !== location.origin || /^\/user\/login/i.test(final.pathname)) throw new Error('Unavailable');
            var html = await Promise.race([common.boundedText(response, 4 * 1024 * 1024), late]);
            var doc = new DOMParser().parseFromString(html, 'text/html');
            if (doc.querySelector('#login_frm')) throw new Error('Session expired');
            return doc;
        } finally { clearTimeout(timeout); abort.abort(); controllers.delete(abort); }
    }
    // A failed read (timeout, network) is forgotten so the next render tries again instead of reusing the rejection.
    // A read is shared only in the same language: after a language switch the rebuilt panel asks the site again (it
    // answers in the page's language). Original and back reuses it; a released panel drops its answer by generation.
    function once(key, url) {
        var load = loads.get(key);
        if (!load || load.language !== language) {
            var promise = read(url);
            load = {promise:promise, language:language, key:key};
            loads.set(key, load);
            inflight.add(load);
            var done = function () { inflight.delete(load); };
            promise.then(done, function () { done(); if (loads.get(key) === load) loads.delete(key); });
        }
        return load.promise;
    }
    // The last visit's panels. They belong to the account that signed in here (the mark the sign-in form leaves) and to one
    // language; without the mark nothing is read or written, and another account's or a damaged record is removed. Only
    // parsed text is kept, never the site's markup. The browser extension keeps none (__univerOverviewKeep === false).
    var KEY = 'univer.desktop.overview.v1', LIMIT = 200000, WEEK = 7 * 86400000, AGE = 14 * 86400000, RECENT = 10;
    var keeps = window.__univerOverviewKeep !== false;
    function owner() { try { return localStorage.getItem('univer.app.account.v1') || ''; } catch (_) { return ''; } }
    function forget() { try { localStorage.removeItem(KEY); } catch (_) { } }
    function kept() {
        var who = keeps ? owner() : ''; if (!who) return null;
        try {
            var raw = localStorage.getItem(KEY); if (!raw) return null;
            var all = raw.length <= LIMIT ? JSON.parse(raw) : null;
            if (!all || typeof all !== 'object' || all.owner !== who) { forget(); return null; }
            return all;
        } catch (_) { forget(); return null; }
    }
    function saved(name, valid) {
        var all = kept(), part = all && all.language === language ? all[name] : null;
        try { return part && Number.isFinite(part.at) && part.at <= Date.now() + 60000 && valid(part) ? part : null; } catch (_) { return null; }
    }
    // lang: the page's language when another page writes here (the schedule's independent work), since only apply() on
    // the home pages sets this module's own.
    function keep(name, part, valid, lang) {
        var who = keeps ? owner() : '', as = lang || language; if (!who) return;
        try {
            part.at = Date.now(); if (!valid(part)) return;
            var all = kept(); if (!all || all.language !== as) all = {owner:who, language:as};
            all[name] = part;
            var raw = JSON.stringify(all); if (raw.length <= LIMIT) localStorage.setItem(KEY, raw);
        } catch (_) { }
    }
    function words(value, max) { return typeof value === 'string' && value.length <= (max || 400); }
    function isLessons(list) {
        return Array.isArray(list) && list.length <= 40 && list.every(function (l) {
            return l && Number.isInteger(l.start) && Number.isInteger(l.end) && l.start >= 0 && l.end <= 1500 && words(l.subject) && words(l.details, 2000) &&
                l.parts && words(l.parts.name) && Array.isArray(l.parts.rest) && l.parts.rest.length <= 12 && l.parts.rest.every(function (v) { return words(v); }) &&
                ['type','kind','room','faculty','teacher','period'].every(function (k) { return words(l.parts[k]); });
        });
    }
    function isWeek(part) {
        return Number.isFinite(part.start) && Number.isFinite(part.end) && part.end > part.start && part.end - part.start <= WEEK && Array.isArray(part.days) && part.days.length <= 8 && part.days.every(isLessons) &&
            (part.following == null || Number.isFinite(part.following.date) && isLessons(part.following.lessons));
    }
    function isCourses(part) {
        return Date.now() - part.at < AGE && Array.isArray(part.list) && part.list.length <= 80 && part.list.every(function (c) {
            return c && words(c.name) && words(c.token, 2000) && Array.isArray(c.scores) && c.scores.length <= 8 &&
                c.scores.every(function (s) { return s && words(s.label, 40) && words(s.max, 40) && words(s.value, 40); }) && isFinalMark(c.final) && (c.waits === undefined || c.waits === true);
        });
    }
    // A course's graded exam as the attestation page gives it: the exam, the site's own total and its letter.
    var SCORE = /^\d{1,3}(?:[.,]\d{1,2})?$/, LETTER = /^(?:[A-D][+-]?|FX?)$/;
    function isFinalMark(final) {
        return final === undefined || !!final && typeof final === 'object' && SCORE.test(final.exam) && SCORE.test(final.total) && (final.letter === '' || LETTER.test(final.letter));
    }
    // The week's independent work as the schedule page listed it (syllabus-tasks.js): only the week it showed, only while
    // that week was the current one, consultations left out. The site's own scripts can write this storage too, so every
    // field is bounded and the course address must be a UMKD course page.
    var COURSE = /^\/student\/umkd\/\d{1,12}\/\d{4}\/[12]$/;
    function isWork(part) {
        return Number.isFinite(part.start) && Number.isFinite(part.end) && part.end > part.start && part.end - part.start <= WEEK &&
            Array.isArray(part.list) && part.list.length <= 40 && part.list.every(function (w) {
                return w && words(w.course) && typeof w.href === 'string' && COURSE.test(w.href) && words(w.name, 80) && words(w.topic, 1200) &&
                    Number.isFinite(w.score) && w.score >= 0 && w.score <= 1000;
            });
    }
    // The newest graded classes of the journal: course, date, the teacher's label and the score, never the topic (it is
    // looked up in the syllabus when drawn).
    function isRecent(part) {
        return Date.now() - part.at < AGE && Array.isArray(part.list) && part.list.length <= RECENT && part.list.every(function (w) {
            return w && words(w.course) && words(w.token, 2000) && /^\d{1,2}\.\d{1,2}$/.test(w.date) && /^\d{8}$/.test(w.sort) && words(w.label, 80) && /^\d{1,4}(?:[.,]\d{1,2})?$/.test(w.value);
        });
    }
    function isRequests(part) {
        return Date.now() - part.at < AGE && Array.isArray(part.list) && part.list.length <= 60 && part.list.every(function (r) {
            return r && words(r.service) && words(r.date, 40) && words(r.sort, 80) && words(r.status) && /^\/ssc\/(?:StatementPage\?statementId=\d{1,12}|StatementList)$/.test(r.href);
        });
    }
    // The site's own sign-out link: the next account must not find these panels (the app also replaces the whole profile).
    if (keeps) document.addEventListener('click', function (event) {
        var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
        try { if (link && /^\/user\/logout\/?$/i.test(new URL(link.getAttribute('href'), location.href).pathname)) forget(); } catch (_) { }
    }, true);
    function minutes(value) { var m = value.split(':'); return +m[0] * 60 + +m[1]; }
    function clock(value) { return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0'); }
    // Today's column of the weekly table, rowspans resolved, the same reading as the schedule page itself.
    function lessonsToday(doc, now) { return lessonsOn(doc, now.getDay() === 0 ? -1 : now.getDay()); }
    function columns(doc) { var table = doc.querySelector('table.schedule'); return table && table.rows[0] ? table.rows[0].cells.length : 0; }
    function lessonsOn(doc, column) {
        var table = doc.querySelector('table.schedule'); if (!table) return null;
        var rows = Array.from(table.rows).filter(function (r) { return r.closest('table') === table; }), header = rows[0];
        if (!header || column < 1 || column >= header.cells.length) return [];
        var grid = [];
        rows.forEach(function (row, r) {
            grid[r] = grid[r] || []; var c = 0;
            Array.from(row.cells).forEach(function (cell) {
                while (grid[r][c]) c++;
                for (var y = 0; y < cell.rowSpan; y++) { grid[r + y] = grid[r + y] || []; for (var x = 0; x < cell.colSpan; x++) grid[r + y][c + x] = {cell:cell, start:r, end:r + cell.rowSpan - 1}; }
                c += cell.colSpan;
            });
        });
        var lessons = [];
        grid.slice(1).forEach(function (line, i) {
            var slot = line[column]; if (!slot || slot.start !== i + 1 || !clean(slot.cell)) return;
            var from = clean(grid[slot.start]?.[0]?.cell).match(/\d{1,2}:\d{2}/g) || [], to = clean(grid[Math.min(slot.end, grid.length - 1)]?.[0]?.cell).match(/\d{1,2}:\d{2}/g) || [];
            if (!from.length || !to.length) return;
            var all = Array.from(slot.cell.querySelectorAll('.groups>div'));
            // A group the site keeps hidden is not the student's class: only the shown groups carry one.
            var groups = all.filter(function (group) { return !group.hidden && !/display\s*:\s*none/i.test(group.getAttribute('style') || ''); });
            if (!all.length) groups = [slot.cell];
            groups.forEach(function (group) {
                var parts = Array.from(group.querySelectorAll('p')); if (!parts.length) parts = [group];
                var texts = parts.map(function (p) { return p.classList.contains('params') ? Array.from(p.childNodes).map(clean).filter(Boolean).join(' / ') : clean(p); }).filter(Boolean);
                if (texts.length) lessons.push({start:minutes(from[0]), end:minutes(to[to.length - 1]), subject:texts[0], details:texts.slice(1).join(' · '), parts:common.lesson(texts)});
            });
        });
        return lessons.sort(function (a, b) { return a.start - b.start; });
    }
    function weekRange(value) {
        var dates = (value || '').match(/\d{1,2}\.\d{1,2}\.\d{4}/g) || [];
        return dates.length >= 2 ? dates.map(function (d) { var p = d.split('.'); return new Date(+p[2], +p[1] - 1, +p[0]); }) : null;
    }
    // The week a schedule page shows, when it is the current one: the site's own dates and every column's classes.
    function weekOf(doc, now) {
        var select = doc.getElementById('weekSelect'), table = doc.querySelector('table.schedule'); if (!select || !table) return null;
        var options = Array.from(select.options), current = options.find(function (o) { return o.selected || o.hasAttribute('selected'); }) || options[0];
        var range = current && weekRange(current.value + ' ' + current.textContent), start = range ? range[0].getTime() : NaN;
        // The week ends with the last day the site names: one that starts midweek is not next Monday's.
        var end = range ? range[range.length - 1].getTime() + 86400000 : NaN;
        if (!(now.getTime() >= start && now.getTime() < end)) return null;
        // A class whose period ended or has not begun is not held that day, though the table still lists it.
        var days = [], monday = new Date(range[0].getFullYear(), range[0].getMonth(), range[0].getDate() - (range[0].getDay() + 6) % 7);
        for (var column = 1; column < columns(doc); column++) {
            var day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + column - 1);
            days.push((lessonsOn(doc, column) || []).filter(function (l) { return heldOn(l, day); }));
        }
        return {start:start, end:end, days:days};
    }
    // On a day without classes: the next day with classes later this week, or the first one of the following week.
    // The following week is the site's own week link (the week selector's option address), read like the current one.
    async function nextClasses(doc, now) {
        var today = showsToday(doc, now);
        if (today) for (var column = now.getDay() === 0 ? 7 : now.getDay() + 1; column < columns(doc); column++) {
            var day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + column - now.getDay());
            var found = (lessonsOn(doc, column) || []).filter(function (l) { return heldOn(l, day); });
            if (found.length) return {date:day, lessons:found};
        }
        var range = shownRange(doc); if (!range) return null;
        // A page that already shows a coming week (the term has not begun) is that week.
        if (range[0].getTime() > now.getTime()) return firstClasses(doc, range);
        var from = Math.max(range[range.length - 1].getTime(), new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime());
        var next = Array.from(doc.getElementById('weekSelect').options).map(function (o) { return {option:o, range:weekRange(o.value + ' ' + o.textContent)}; })
            .filter(function (o) { return o.range && o.range[0].getTime() > from; }).sort(function (a, b) { return a.range[0] - b.range[0]; })[0];
        if (!next || !/^\/student\/myschedule\//.test(next.option.value)) return null;
        return firstClasses(await once('schedule:' + next.option.value, next.option.value), next.range);
    }
    // The first day with classes of the week a page shows. Column 1 is the Monday of that week, which may start midweek;
    // columns the site does not date are not that week.
    function firstClasses(doc, range) {
        var start = range[0], first = start.getTime(), last = range[range.length - 1].getTime();
        var monday = new Date(start.getFullYear(), start.getMonth(), start.getDate() - (start.getDay() + 6) % 7);
        for (var c = 1; c < columns(doc); c++) {
            var date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + c - 1);
            var lessons = (lessonsOn(doc, c) || []).filter(function (l) { return heldOn(l, date); });
            if (date.getTime() >= first && date.getTime() <= last && lessons.length) return {date:date, lessons:lessons};
        }
        return null;
    }
    // Long lists show their first items; the rest open in place with the same motion as other disclosures.
    function limit(list, count) {
        var items = Array.from(list.children); if (items.length <= count) return null;
        var extra = items.slice(count);
        extra.forEach(function (li) { li.hidden = true; });
        var button = element('button', 'univer-app-overview-more'); button.type = 'button'; button.setAttribute('aria-expanded', 'false');
        var paint = function (open) { button.textContent = open ? text().collapse : text().showAll + ' (' + items.length + ')'; button.setAttribute('aria-expanded', String(open)); };
        button.addEventListener('click', function (event) {
            var open = button.getAttribute('aria-expanded') !== 'true';
            var motion = window.__univerMotionUI, animate = event.detail > 0;
            paint(open);
            if (!open && extra.some(function (li) { return li.contains(document.activeElement); })) button.focus({preventScroll:true});
            extra.forEach(function (li) { li.inert = !open; });
            if (!open && animate && motion?.shut) {
                var target = items[count - 1].getBoundingClientRect().bottom - list.getBoundingClientRect().top;
                motion.shut(list, target, function () {
                    if (button.getAttribute('aria-expanded') === 'false') extra.forEach(function (li) { li.hidden = true; });
                });
                return;
            }
            var before = animate ? list.getBoundingClientRect().height : 0;
            motion?.stop(list);
            extra.forEach(function (li, index) {
                var wasHidden = li.hidden; li.hidden = !open;
                if (open && wasHidden && animate) motion?.reveal(li, 'content', Math.min(index, 2) * 24);
            });
            if (animate) motion?.resize(list, before);
        });
        paint(false); return button;
    }
    function scores(value) {
        var found = [], pattern = /((?:РК|RK|МБ|АБ)\s*[12]|(?:Экз|Exam|Емтихан|Итог|Total)\p{L}*)\s*(?:\(\s*(\d+(?:[.,]\d+)?)\s*\))?\s*:\s*(-?\d+(?:[.,]\d+)?)?/giu, match;
        while ((match = pattern.exec(value))) found.push({label:match[1].replace(/\s+/g, ''), max:match[2] || '', value:match[3] || ''});
        return found;
    }
    // Course headings carry the teaching dates; the bold "РК1 (100): 51 …" cell after each is its total.
    // The exam mark and the final mark: shown beside РК1/РК2 only once the exam has a mark (an empty exam cell is not a mark).
    function isFinal(score) { return /^(экз|exam|емтихан|итог|total)/i.test(score.label); }
    function courseScores(doc) {
        var courses = [], current = null;
        doc.querySelectorAll('#l4 .ct').forEach(function (cell) {
            var value = clean(cell);
            if (/\d{2}\.\d{2}\.\d{4}\s*[-–]\s*\d{2}\.\d{2}\.\d{4}/.test(value)) {
                current = {name:(value.match(/^(.*?)\s*(?:\(\[|\d{2}\.\d{2}\.\d{4})/)?.[1] || value).trim(), token:value.normalize('NFC').toLocaleLowerCase(), scores:[]}; courses.push(current);
            } else if (current && !current.scores.length && cell.querySelector('b,strong') && /(?:РК|RK|МБ|АБ)\s*[12]/i.test(value)) current.scores = scores(value);
            // The exam and the final mark may sit in a cell of their own after the period totals: they join the course once.
            else if (current && cell.querySelector('b,strong') && /(?:Экз|Exam|Емтихан|Итог|Total)/i.test(value)) {
                scores(value).filter(isFinal).forEach(function (score) { if (!current.scores.some(function (k) { return k.label === score.label; })) current.scores.push(score); });
            }
        });
        return courses.filter(function (c) { return c.name; });
    }
    // Every graded cell of the journal (its title is the teacher's label, "семинар 2"; the journal names no topic), dated
    // by the header above it and the year of the course's teaching dates; the newest classes first.
    function recentWorks(doc) {
        var found = [], course = null, order = 0;
        doc.querySelectorAll('#l4 .ct, #l4 table.inner').forEach(function (node) {
            if (node.tagName !== 'TABLE') {
                var value = clean(node), range = value.match(/\d{2}\.(\d{2})\.(\d{4})\s*[-–]\s*\d{2}\.\d{2}\.(\d{4})/);
                if (range) course = {name:(value.match(/^(.*?)\s*(?:\(\[|\d{2}\.\d{2}\.\d{4})/)?.[1] || value).trim(), token:value.normalize('NFC').toLocaleLowerCase(), month:+range[1], from:range[2], to:range[3]};
                return;
            }
            if (!course || !course.name) return;
            var rows = common.ownRows(node), grid = [];
            rows.forEach(function (row, r) {
                if (!grid[r]) grid[r] = [];
                var column = 0;
                Array.from(row.cells).forEach(function (cell) {
                    while (grid[r][column]) column++;
                    for (var y = r; y < r + cell.rowSpan; y++) { if (!grid[y]) grid[y] = []; for (var x = column; x < column + cell.colSpan; x++) grid[y][x] = cell; }
                    column += cell.colSpan;
                });
            });
            rows.forEach(function (row, r) {
                (grid[r] || []).forEach(function (cell, c) {
                    var label = (cell.getAttribute('title') || '').replace(/\s+/g, ' ').trim(), score = clean(cell);
                    if (cell.tagName !== 'TD' || cell.parentElement !== row || grid[r][c - 1] === cell || !label || label.length > 80 || !/^\d{1,4}(?:[.,]\d{1,2})?$/.test(score)) return;
                    var head = null;
                    for (var y = r - 1; y >= 0 && !head; y--) if (grid[y] && grid[y][c] && grid[y][c].tagName === 'TH') head = grid[y][c];
                    var date = head ? clean(head).match(/(\d{1,2})\.(\d{1,2})/) : null;
                    if (!date) return;
                    var year = +date[2] >= course.month ? course.from : course.to;
                    found.push({course:course.name, token:course.token, date:date[1].padStart(2, '0') + '.' + date[2].padStart(2, '0'), sort:year + date[2].padStart(2, '0') + date[1].padStart(2, '0'), label:label, value:score, order:order++});
                });
            });
        });
        return found.sort(function (a, b) { return a.sort === b.sort ? b.order - a.order : a.sort < b.sort ? 1 : -1; }).slice(0, RECENT)
            .map(function (w) { return {course:w.course, token:w.token, date:w.date, sort:w.sort, label:w.label, value:w.value}; });
    }
    function requests(doc) {
        var table = Array.from(doc.querySelectorAll('#l4 table')).filter(function (t) { return !t.closest('#tools') && !t.querySelector('table') && t.rows.length; })
            .sort(function (a, b) { return b.rows.length - a.rows.length; })[0];
        if (!table) return [];
        // Columns by their headings (Услуга, Дата, Статус); the row id is the request number the site opens.
        var head = Array.from(table.rows).find(function (r) { return r.querySelector('th'); }), names = head ? Array.from(head.cells).map(clean) : [];
        var column = function (pattern) { return names.findIndex(function (n) { return pattern.test(n); }); };
        var serviceAt = column(/услуг|қызмет|service/i), dateAt = column(/дата|күні|date/i), statusAt = column(/статус|күй|status/i);
        return Array.from(table.rows).filter(function (r) { return !r.querySelector('th'); }).map(function (row) {
            var cells = Array.from(row.cells).map(clean), at = dateAt >= 0 ? dateAt : cells.findIndex(function (c) { return common.moment(c); });
            var stamp = common.stamps(cells[at])[0]; if (!stamp) return null;
            var part = function (n) { return String(n).padStart(2, '0'); }, day = stamp.at, clockText = part(day.getHours()) + ':' + part(day.getMinutes());
            var id = /^\d{1,12}$/.test(row.id) ? row.id : row.querySelector('input[type=checkbox][value]')?.value;
            return {service:cells[serviceAt >= 0 ? serviceAt : at - 1], date:part(day.getDate()) + '.' + part(day.getMonth() + 1) + '.' + day.getFullYear() + (stamp.timed ? ' ' + clockText : ''), sort:day.getFullYear() + part(day.getMonth() + 1) + part(day.getDate()) + clockText,
                status:cells[statusAt >= 0 ? statusAt : cells.length - 1], href:/^\d{1,12}$/.test(id || '') ? '/ssc/StatementPage?statementId=' + id : '/ssc/StatementList'};
        }).filter(Boolean).sort(function (a, b) { return a.sort < b.sort ? 1 : -1; });
    }
    function tone(status) {
        var v = status.toLocaleLowerCase();
        return /заверш|выполн|готов|выдан|аяқта|орында|дайын|complete|done|ready|issued/.test(v) ? 'done' : /отклон|отказ|аннул|бас тарт|reject|declin|cancel/.test(v) ? 'fail' :
            /обработ|рассмотр|нов|ожида|қаралу|өңде|process|review|pending|new/.test(v) ? 'wait' : '';
    }
    function pending() { return element('p', 'univer-app-pending', text().loading); }
    function panel(cls, title, href, linkText) {
        var box = element('section', 'univer-app-overview ' + cls); box.setAttribute('aria-label', title);
        var head = element('div', 'univer-app-overview-head'), h = element('h2', '', title), link = element('a', 'univer-app-overview-link', linkText);
        link.href = href; head.append(h, link); box.appendChild(head);
        var body = element('div', 'univer-app-overview-body'); body.appendChild(pending()); box.appendChild(body);
        return {box:box, body:body};
    }
    function settled(body, render) {
        if (window.__univerMotionUI) window.__univerMotionUI.change(body, render, 'content'); else render();
    }
    function fail(body) { settled(body, function () { body.replaceChildren(element('p', 'univer-app-overview-empty', text().failed)); }); }
    // Kazakh month names from our own list: whether Chromium 109 and old Android WebViews format 'kk' dates was never checked.
    function dayMonth(date) { return common.dayMonth(date, language, true); }
    function dayName(date) { return text().days[date.getDay()] + ', ' + dayMonth(date); }
    // A list drawn from the last visit that the site did not confirm says when it was read.
    function stale(body, at) {
        if (body.querySelector('.univer-app-overview-stale')) return;
        var date = new Date(at);
        body.appendChild(element('p', 'univer-app-overview-stale', text().stale.replace('{0}', dayMonth(date) + ', ' + clock(date.getHours() * 60 + date.getMinutes()))));
    }
    // A panel with one list: drawn at once from the last visit, then read from the site and redrawn only if it differs.
    function listed(box, name, url, valid, parse, render, load) {
        var epoch = generation, lang = language, old = saved(name, valid), shown = '';
        if (old) {
            try { render(box.body, old.list); shown = JSON.stringify(old.list); }
            catch (_) { shown = ''; box.body.replaceChildren(pending()); }
        }
        once(load || name, url).then(function (doc) {
            // The record keeps the language this panel was asked in, and a released page keeps nothing.
            if (epoch !== generation) return;
            // A reader may read one more page before it answers (the grades ask the attestation for the exam marks).
            return Promise.resolve(parse(doc)).then(function (list) {
                if (epoch !== generation) return;
                keep(name, {list:list}, valid, lang);
                if (JSON.stringify(list) !== shown) settled(box.body, function () { render(box.body, list); });
            });
        }, function () { if (epoch !== generation) return; if (shown) stale(box.body, old.at); else fail(box.body); }).catch(function () { });
    }
    // The classes of a period that ended before the day in question are over for good: they are not shown.
    function endedPeriod(lesson, now) {
        var period = common.period(lesson && lesson.parts && lesson.parts.period, now);
        return !!period && period.end < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    }
    // A class is held on a day only within its period; a class without readable dates is taken as held.
    function heldOn(lesson, day) {
        var period = common.period(lesson && lesson.parts && lesson.parts.period, day), at = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
        return !period || period.start <= at && at <= period.end;
    }
    // The dates of the week a schedule page shows, or null when it names none.
    function shownRange(doc) {
        var select = doc.getElementById('weekSelect'); if (!select) return null;
        var options = Array.from(select.options), current = options.find(function (o) { return o.selected || o.hasAttribute('selected'); }) || options[0];
        return current ? weekRange(current.value + ' ' + current.textContent) : null;
    }
    // Between terms the site answers with week 1, whose columns are not the days of today's week.
    function showsToday(doc, now) {
        var range = shownRange(doc), day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        return !range || range[0].getTime() <= day && day <= range[range.length - 1].getTime();
    }
    // Once the classes are over: the exams and consultations still to come, or the plain word that there are no classes
    // until the next semester (when nothing else is planned either).
    function renderComing(body, items, now) {
        if (!items || !items.length) { body.appendChild(element('p', 'univer-app-overview-empty', text().noMoreClasses)); return; }
        body.appendChild(element('p', 'univer-app-overview-next-day', text().examsAhead));
        var list = element('ol', 'univer-app-overview-lessons univer-app-overview-coming'), today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        items.forEach(function (item) {
            var li = element('li', 'univer-app-overview-lesson'), time = element('time', ''), when = clock(item.at.getHours() * 60 + item.at.getMinutes()), main = element('div', 'univer-app-overview-lesson-main');
            var away = Math.round((new Date(item.at.getFullYear(), item.at.getMonth(), item.at.getDate()).getTime() - today) / 86400000);
            // The day over the hour, each on its own line; read aloud as one moment.
            time.append(element('b', '', dayMonth(item.at)), element('span', '', when)); time.setAttribute('aria-label', dayMonth(item.at) + ', ' + when);
            main.append(element('b', 'univer-app-lesson-name', item.subject), element('span', 'univer-app-lesson-facts', [item.consult ? text().consult : item.midterm ? 'Midterm' : text().exam, item.place].filter(Boolean).join(' · ')));
            li.append(time, main, element('span', 'univer-app-overview-state', away < 1 ? text().today.toLocaleLowerCase() : away === 1 ? text().tomorrow : text().inDays(away)));
            if (!item.consult) li.dataset.kind = 'exam'; list.appendChild(li);
        });
        body.appendChild(list); var more = limit(list, 4); if (more) body.appendChild(more);
    }
    // The day panel's link leads where its content comes from: the timetable, or the exam schedule once only exams are left.
    function leadsTo(body, exams) {
        var link = body.parentElement && body.parentElement.querySelector('.univer-app-overview-head>a'); if (!link) return;
        var href = exams ? '/student/myexam/schedule/' : '/student/myschedule/'; if (link.getAttribute('href') !== href) link.setAttribute('href', href);
        common.setText(link, exams ? text().examPages : text().allSchedule);
    }
    function renderToday(body, lessons, upcoming, extras) {
        body.replaceChildren();
        var now = new Date(), at = now.getHours() * 60 + now.getMinutes(), day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        body.appendChild(element('p', 'univer-app-overview-caption', dayName(now)));
        leadsTo(body, false);
        lessons = (lessons || []).filter(function (l) { return !endedPeriod(l, now); });
        if (upcoming) {
            var coming = upcoming.lessons.filter(function (l) { return !endedPeriod(l, now); });
            upcoming = coming.length ? {date: upcoming.date, lessons: coming} : null;
        }
        if (!lessons.length || lessons.every(function (l) { return l.end <= at; })) {
            var finished = lessons.length;
            body.appendChild(element('p', 'univer-app-overview-empty', finished ? (language === 'en' ? 'Today’s classes have finished' : language === 'kz' ? 'Бүгінгі сабақтар аяқталды' : 'Сегодняшние пары закончились') : text().noClasses));
            if (!upcoming) { leadsTo(body, !!(extras && extras.length)); renderComing(body, extras, now); return; }
            // A day off still answers "what is next": the first classes after it, with their day.
            body.appendChild(element('p', 'univer-app-overview-next-day', text().nextClasses + ' · ' + dayName(upcoming.date)));
            lessons = upcoming.lessons; at = -1; day = new Date(upcoming.date.getFullYear(), upcoming.date.getMonth(), upcoming.date.getDate()).getTime();
        }
        var next = lessons.find(function (l) { return l.start > at; }), live = lessons.find(function (l) { return l.start <= at && at < l.end; });
        var moment = function (minutes) { return day + minutes * 60000; }, t = text();
        // "What now" in one line before the list: the class under way and what follows it, or when the next one starts.
        var lead = live || next;
        if (lead) {
            var up = element('div', 'univer-app-overview-upnext'); up.dataset.state = live ? 'now' : 'next'; up.setAttribute('role', 'status');
            up.appendChild(live ? counter(element('b'), t.upNow + ' · ', 'left', moment(live.end)) : counter(element('b'), t.upNext + ' ', 'until', moment(next.start)));
            var then = live ? lessons.find(function (l) { return l.start >= live.end; }) : null;
            var detail = live ? (then ? t.then + ': ' + then.parts.name + ', ' + clock(then.start) : t.last)
                : [next.parts.name, clock(next.start) + '–' + clock(next.end), next.parts.room ? t.room + ' ' + next.parts.room : ''].filter(Boolean).join(' · ');
            up.appendChild(element('span', '', detail));
            body.appendChild(up);
        }
        var list = element('ol', 'univer-app-overview-lessons');
        lessons.forEach(function (lesson) {
            var state = lesson.start <= at && at < lesson.end ? 'now' : lesson === next ? 'next' : lesson.end <= at ? 'done' : '';
            var li = element('li', 'univer-app-overview-lesson' + (state ? ' univer-app-overview-' + state : ''));
            var time = element('time', ''), main = element('div', 'univer-app-overview-lesson-main'), parts = lesson.parts;
            time.append(element('b', '', clock(lesson.start)), element('span', '', clock(lesson.end)));
            time.setAttribute('aria-label', clock(lesson.start) + '–' + clock(lesson.end));
            // The time leads; then what the class is, where it is and who teaches it, each on its own line.
            var title = element('a', 'univer-app-lesson-name', parts.name); title.href = '/student/umkd/';
            common.umkdHref(parts.name).then(function (href) { title.href = href; });
            main.appendChild(title);
            var facts = element('span', 'univer-app-lesson-facts');
            if (parts.type) { var type = element('span', 'univer-app-lesson-type', parts.type); type.dataset.kind = parts.kind; facts.appendChild(type); }
            if (parts.room) facts.appendChild(element('span', 'univer-app-lesson-room', text().room + ' ' + parts.room));
            if (parts.faculty) facts.appendChild(element('span', '', parts.faculty));
            if (facts.childElementCount) main.appendChild(facts);
            var people = [parts.teacher].concat(parts.rest).filter(Boolean).join(' · ');
            if (people) main.appendChild(element('span', 'univer-app-lesson-teacher', people));
            if (parts.period) li.title = parts.period;
            li.append(time, main);
            // The line above the list already counts down to the class under way or the next one; its row is only
            // highlighted, so the time is never said twice. A finished class keeps its quiet "Прошла".
            if (state === 'done') li.appendChild(element('span', 'univer-app-overview-state', t.done));
            // The whole row leads to the course's materials.
            li.addEventListener('click', function (event) { if (!event.target.closest('a,button')) title.click(); });
            list.appendChild(li);
        });
        body.appendChild(list); var more = limit(list, 4); if (more) body.appendChild(more);
    }
    // A journal link that opens the one course a row names (attendance.js reads the request once).
    function courseLink(name, token) {
        var link = element('a', 'univer-app-overview-course-link', name);
        link.href = '/student/attendance/full/';
        link.addEventListener('click', function () {
            try {
                sessionStorage.setItem('univer.desktop.attendance-course.v1:/student/attendance/full/', token);
                sessionStorage.setItem('univer.desktop.attendance-course.v1:/student/attendance/full', token);
            } catch (_) { }
        });
        return link;
    }
    // The newest grades, each with the topic and maximum of its class in the student's own syllabus when the journal page
    // has already found that syllabus (syllabus-tasks.js keeps it); the panel then says where the topics come from.
    function renderRecent(body, items) {
        body.replaceChildren();
        if (!items.length) { body.appendChild(element('p', 'univer-app-overview-empty', text().noGrades)); return; }
        var t = text(), syllabus = window.__univerSyllabusV1, list = element('ul', 'univer-app-overview-recent-list'), topics = false;
        items.forEach(function (item) {
            var li = element('li', ''), main = element('div', 'univer-app-overview-lesson-main'), entry = null;
            try { var href = syllabus && syllabus.courseByName(item.course, language), plan = href ? syllabus.workPlan(href) : null; entry = plan ? syllabus.matchWork(plan, item.label) : null; } catch (_) { entry = null; }
            main.append(courseLink(item.course, item.token), element('span', 'univer-app-overview-work-meta', item.label));
            if (entry) { var topic = element('p', 'univer-app-overview-work-topic', entry.topic); topic.title = entry.topic; main.appendChild(topic); topics = true; }
            var score = element('span', 'univer-app-work-score'); score.appendChild(element('b', '', item.value));
            if (entry && entry.score > 0) score.appendChild(element('small', '', t.outOf + ' ' + String(entry.score).replace('.', language === 'en' ? '.' : ',')));
            li.append(element('span', 'univer-app-work-date', item.date), main, score); list.appendChild(li);
        });
        body.appendChild(list); var more = limit(list, 5); if (more) body.appendChild(more);
        if (topics) body.appendChild(element('p', 'univer-app-overview-stale', t.recentNote));
    }
    /* The exam and the course total. The journal's totals name РК1 and РК2; the exam's mark, the site's own «Сумма» and
       its letter stand on /student/attestation/ (columns by heading: Дисциплина, РК1, РК2, ПА* or Экз, Сумма, Букв.; seen
       live on Android, 22 Dec 2026). Once a course has both midterms the attestation is read (one GET per visit) and a
       course whose exam column is above 0 gets final {exam, total, letter}. A failed read keeps the last visit's. */
    function amount(value) { var t = String(value == null ? '' : value).replace(/\*/g, '').trim().replace(',', '.'); return /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : NaN; }
    function shownScore(n) { return String(Math.round(n * 100) / 100).replace('.', language === 'en' ? '.' : ','); }
    function midterm(scores, digit) {
        var end = digit === 1 ? /1$/ : /2$/, found = scores.find(function (s) { return end.test(s.label) && !isFinal(s); });
        var value = found ? amount(found.value) : NaN;
        return value > 0 && value <= 100 && (!found.max || amount(found.max) === 100) ? value : NaN;
    }
    function bothMidterms(course) { return midterm(course.scores, 1) > 0 && midterm(course.scores, 2) > 0; }
    function nameKey(value) { return String(value || '').normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }
    function attestationRows(doc) {
        var kinds = [['name', /дисципл|пән|discipline|course/i], ['letter', common.heads.letter], ['total', /^(сумма|жиыны|барлығы|total|sum)/i],
            ['exam', common.heads.exam], ['first', common.heads.first], ['second', common.heads.second]], found = [];
        Array.from(doc.querySelectorAll('table')).slice(0, 60).some(function (table) {
            if (table.querySelector('table')) return false;
            var rows = Array.from(table.rows).slice(0, 200), head = rows.find(function (r) { return r.cells.length > 2 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); });
            if (!head) return false;
            var at = {};
            Array.from(head.cells).forEach(function (cell, i) { var label = clean(cell), kind = kinds.find(function (k) { return at[k[0]] === undefined && k[1].test(label); }); if (kind) at[kind[0]] = i; });
            if (at.name === undefined || at.exam === undefined) return false;
            rows.slice(rows.indexOf(head) + 1).forEach(function (r) {
                if (r.cells.length !== head.cells.length || r.querySelector('th')) return;
                var cell = function (key) { return at[key] === undefined ? '' : clean(r.cells[at[key]]).replace(/\*/g, ''); };
                if (cell('name')) found.push({key:nameKey(cell('name')), exam:amount(cell('exam')), total:amount(cell('total')), letter:cell('letter').toUpperCase(), first:amount(cell('first')), second:amount(cell('second'))});
            });
            return true;
        });
        return found;
    }
    // The attestation row of a journal course: the same name, else one name holding the other with the same midterms
    // («Физика» inside «Физика II» is another course unless its РК1 and РК2 agree).
    function rowOf(course, rows) {
        var key = nameKey(course.name), a = midterm(course.scores, 1), b = midterm(course.scores, 2); if (key.length < 3) return null;
        return rows.find(function (r) { return r.key === key; }) ||
            rows.find(function (r) { return Math.min(r.key.length, key.length) >= 6 && (r.key.indexOf(key) >= 0 || key.indexOf(r.key) >= 0) && a > 0 && b > 0 && r.first === a && r.second === b; }) || null;
    }
    // A period the journal still shows as 0 or empty while another source holds its mark («Иностранный язык» 0 and 0 in the
    // journal, 99 and 80 in the attestation, seen live 22 Dec 2026): the mark is taken from there, never the other way round.
    function unmarked(score, digit) { return new RegExp(digit + '$').test(score.label) && !isFinal(score) && (!score.max || amount(score.max) === 100) && !(amount(score.value) > 0); }
    function attest(course, rows) {
        var row = rowOf(course, rows); if (!row) return;
        if (common.examWaits(row.exam > 0 ? row.exam : 0, row.letter)) course.waits = true;
        [row.first, row.second].forEach(function (mark, i) {
            if (!(mark > 0 && mark <= 100)) return;
            course.scores.forEach(function (score) { if (unmarked(score, i + 1)) { score.value = shownScore(mark); course.attested = true; } });
        });
        if (!bothMidterms(course) || !(row.exam > 0 && row.exam <= 100) || !(row.total >= 0 && row.total <= 100)) return;
        course.final = {exam:shownScore(row.exam), total:shownScore(row.total), letter:LETTER.test(row.letter) ? row.letter : ''};
    }
    // The same for the journal page (attendance.js): its courses as {name, token, scores}, its term as the end of the
    // address («2026/1», empty on the current term); one GET per visit and term, nothing kept. Null when nothing was read.
    async function attested(courses, term, lang) {
        if (!active && lang) language = lang;
        if (!courses.some(bothMidterms) || !/^(?:\d{4}\/\d)?$/.test(term)) return null;
        var rows;
        try { rows = attestationRows(await once('attestation' + term, '/student/attestation/' + term)); } catch (_) { return null; }
        courses.forEach(function (course) { attest(course, rows); });
        return courses;
    }
    async function gradeList(doc) {
        var courses = courseScores(doc), rows = null;
        if (!courses.some(bothMidterms)) return courses;
        try { rows = attestationRows(await once('attestation', '/student/attestation/')); }
        catch (_) {
            var old = saved('grades', isCourses);
            if (old) courses.forEach(function (c) {
                var was = old.list.find(function (o) { return o.token === c.token; }); if (!was) return;
                if (was.final) c.final = was.final;
                if (was.waits) c.waits = true;
                c.scores.forEach(function (s) {
                    var before = was.scores.find(function (o) { return o.label === s.label; });
                    if (before && amount(before.value) > 0 && [1, 2].some(function (digit) { return unmarked(s, digit); })) s.value = before.value;
                });
            });
            return courses;
        }
        courses.forEach(function (c) { attest(c, rows); });
        return courses;
    }
    // A course's marks as the home page and the journal's summary show them. Once there is a final mark, one chip says it
    // with the site's letter and what it is made of goes to `parts`; before that there is a chip per control period.
    function marks(course, lang) {
        var t = text(lang), given = function (score) { return !isFinal(score) || !!score.value; };
        var shown = function (score) { return score.label + ' ' + String(score.value).replace('.', lang === 'en' ? '.' : ','); };
        // The exam and the final mark: the attestation's when it was read, else what the journal itself lists.
        var finals = course.final ? [{label:t.exam, max:'100', value:course.final.exam, kind:'exam'}, {label:t.total, max:'100', value:course.final.total, kind:'total', letter:course.final.letter}] :
            course.scores.filter(function (s) { return isFinal(s) && s.value; }).map(function (s) { return {label:s.label, max:s.max, value:s.value, kind:/^(итог|total)/i.test(s.label) ? 'total' : 'exam'}; });
        var periods = course.scores.filter(function (s) { return !isFinal(s); }), total = finals.find(function (s) { return s.kind === 'total'; });
        var chips = element('span', 'univer-app-overview-scores');
        if (!total) {
            periods.concat(finals).forEach(function (score) {
                var chip = common.scoreChip(score, lang, true); if (score.kind) chip.classList.add('univer-app-overview-score-final');
                chips.appendChild(chip);
            });
            return {chips:chips, parts:''};
        }
        var chip = common.scoreChip(total, lang, true); chip.classList.add('univer-app-overview-score-final', 'univer-app-overview-score-total');
        if (total.letter) {
            chip.appendChild(element('span', 'univer-app-overview-score-letter', total.letter)); chip.setAttribute('aria-label', (chip.getAttribute('aria-label') || shown(total)) + ', ' + t.letter + ' ' + total.letter);
            if (common.failed(total.letter)) { var bad = common.bandWords(lang).failed; chip.dataset.univerBand = 'low'; chip.title = bad; chip.setAttribute('aria-label', shown(total) + ', ' + t.letter + ' ' + total.letter + '. ' + bad); }
        }
        chips.appendChild(chip);
        return {chips:chips, parts:periods.filter(given).concat(finals.filter(function (s) { return s !== total; })).map(shown).join(' · ')};
    }
    // Under the student's GPA: why it is low while exams have no marks (the site counts such a course as 0, page-common.js).
    function gpaNote(courses) {
        var gpa = document.querySelector('.univer-app-gpa'), note = document.querySelector('.univer-app-overview-gpa-note'), count = courses.filter(function (c) { return c.waits; }).length;
        if (!gpa || !count) { note?.remove(); return; }
        if (!note) { note = element('p', 'univer-app-overview-gpa-note'); note.setAttribute('role', 'note'); owned.push(note); }
        var said = common.examWaitNote(count, language); if (note.textContent !== said) note.textContent = said;
        if (note.previousElementSibling !== gpa) gpa.after(note);
    }
    function renderGrades(body, courses) {
        body.replaceChildren(); gpaNote(courses);
        var t = text(), marked = function (score) { return !isFinal(score) || !!score.value; };
        var graded = courses.filter(function (c) { return c.scores.some(marked) || c.final; });
        if (!graded.length) { body.appendChild(element('p', 'univer-app-overview-empty', t.noGrades)); return; }
        var list = element('ul', 'univer-app-overview-courses');
        graded.forEach(function (course) {
            var li = element('li', ''), main = element('div', 'univer-app-overview-course-main'), shown = marks(course, language);
            main.appendChild(courseLink(course.name, course.token));
            if (shown.parts) main.appendChild(element('span', 'univer-app-overview-course-parts', shown.parts));
            li.append(main, shown.chips); list.appendChild(li);
        });
        body.appendChild(list); var more = limit(list, 5); if (more) body.appendChild(more);
    }
    function renderRequests(body, items) {
        body.replaceChildren();
        if (!items.length) { body.appendChild(element('p', 'univer-app-overview-empty', text().noRequests)); return; }
        var list = element('ul', 'univer-app-overview-requests');
        items.forEach(function (item) {
            // Each request opens the site's own request page.
            var sent = common.when(item.date, language) || item.date;
            var li = element('li', ''), link = element('a', 'univer-app-overview-request'), main = element('span', 'univer-app-overview-lesson-main'), status = element('span', 'univer-app-status', item.status);
            link.href = item.href; link.setAttribute('aria-label', text().open + ': ' + item.service + ', ' + sent + ', ' + item.status);
            main.append(element('b', '', item.service), element('span', '', sent));
            var t = tone(item.status); if (t) status.setAttribute('data-univer-tone', t);
            link.append(main, status); li.appendChild(link); list.appendChild(li);
        });
        body.appendChild(list); var more = limit(list, 4); if (more) body.appendChild(more);
    }
    // The week's independent work, drawn only from what the schedule page kept: the home page reads no syllabus itself.
    function renderWork(body, part) {
        body.replaceChildren();
        var t = text(), read = new Date(part.at), first = new Date(part.start), last = new Date(part.end - 86400000);
        // "16–22 ноября" within one month, "30 ноября – 6 декабря" across two.
        body.appendChild(element('p', 'univer-app-overview-caption', first.getMonth() === last.getMonth() ? first.getDate() + '–' + dayMonth(last) : dayMonth(first) + ' – ' + dayMonth(last)));
        var list = element('ul', 'univer-app-overview-work-list');
        part.list.forEach(function (item) {
            var li = element('li', ''), main = element('div', 'univer-app-overview-lesson-main'), course = element('a', 'univer-app-overview-course-link', item.course);
            course.href = item.href; main.appendChild(course);
            var score = item.score > 0 ? t.points + String(item.score).replace('.', language === 'en' ? '.' : ',') : '';
            var meta = [item.name, score].filter(Boolean).join(' · ');
            if (meta) main.appendChild(element('span', 'univer-app-overview-work-meta', meta));
            if (item.topic) { var topic = element('p', 'univer-app-overview-work-topic', item.topic); topic.title = item.topic; main.appendChild(topic); }
            li.appendChild(main); list.appendChild(li);
        });
        body.appendChild(list); var more = limit(list, 4); if (more) body.appendChild(more);
        body.appendChild(element('p', 'univer-app-overview-stale', t.workRead.replace('{0}', dayMonth(read) + ', ' + clock(read.getHours() * 60 + read.getMinutes()))));
    }
    // Shown only while the kept week lasts and when it has work in it; it goes when the week ends with the page open.
    function work(after) {
        var part = saved('work', isWork), now = Date.now();
        if (!part || now < part.start || now >= part.end || !part.list.length) return null;
        var box = panel('univer-app-overview-work', text().work, '/student/myschedule/', text().allSchedule); owned.push(box.box);
        try { renderWork(box.body, part); } catch (_) { box.box.remove(); return null; }
        after.after(box.box);
        return {box:box.box, end:part.end};
    }
    // The student's card, from this document only (no request, nothing kept). Seen on the live page (11 Dec 2026): the name is
    // beside the photo (`table.mt td.ct`, direct <b>, seen in ru/kk/en), else in the Russian greeting «Здравствуйте {ФИО}. Вы …», the
    // programme is the value beside «Специальность:» in the four-cell rows. Without either the card is not drawn.
    var GREETING = /^(?:Здравствуйте|Сәлеметсіз бе|Hello|Welcome)[,!]?\s+(.+?)\.\s+(?:Вы|Сіз|You)(?=\s)/i, SPECIALITY = /^(?:специальность|мамандығы|мамандық|speciality|specialty)\s*:?$/i;
    function studentCard() {
        var name = '', programme = '', greeting = null;
        // The language-free place first (seen live in ru, kk and en): the direct <b> beside the photo in `table.mt td.ct`.
        Array.from(document.querySelectorAll('#l4 table.mt td.ct')).some(function (cell) {
            if (!cell.querySelector(':scope > img')) return false;
            var b = Array.from(cell.children).find(function (c) { return c.tagName === 'B'; }), v = b && clean(b);
            if (v && v.length <= 120) { name = v; greeting = cell; }
            return !!name;
        });
        Array.from(document.querySelectorAll('#l4 tr')).forEach(function (row) {
            if (row.querySelector('tr')) return;
            Array.from(row.cells).forEach(function (cell, i) {
                var t = clean(cell);
                if (!name && t.length < 600) { var m = GREETING.exec(t); if (m && m[1].length <= 120) name = m[1]; }
                if (!programme && i % 2 === 0 && row.cells[i + 1] && SPECIALITY.test(t)) { var v = clean(row.cells[i + 1]); if (v && v.length <= 160) programme = v; }
            });
        });
        if (!name && !programme) return null;
        var box = element('section', 'univer-app-overview-card'), week = element('span', 'univer-app-overview-card-week'), count = element('span', 'univer-app-overview-card-count');
        if (name) box.appendChild(element('b', 'univer-app-overview-card-name', name));
        if (programme) box.appendChild(element('span', 'univer-app-overview-card-programme', programme));
        box.append(week, count);
        return {box:box, week:week, count:count, greeting:greeting};
    }
    // The site greets the student by name once more further down («Здравствуйте … Вы находитесь на главной странице вкладки»).
    // With the card above it only the cell's own links (the user manual) stay in sight. Inline and !important: the polish's
    // layered rules outrank any class here. release() gives the cell its own styles back.
    function shorten(cell) {
        var list = Array.from(cell.children).filter(function (n) { return n.matches('ul,ol') && n.querySelector('a[href]'); }); if (!list.length) return;
        Array.from(cell.children).forEach(function (n) { if (/^(?:B|BR|P|SPAN|FONT)$/.test(n.tagName) && !n.querySelector('a,button,input')) style(n, 'display', 'none'); });
        style(cell, 'font-size', '0'); list.forEach(function (n) { style(n, 'font-size', '14px'); style(n, 'margin', '0'); });
    }
    function style(node, name, value) {
        if (!styled.has(node)) styled.set(node, node.getAttribute('style'));
        node.style.setProperty(name, value, 'important');
    }
    function restyle() { styled.forEach(function (was, node) { if (was === null) node.removeAttribute('style'); else node.setAttribute('style', was); }); styled.clear(); }
    // The number the site prints in the week list of the schedule page («Неделя 15. 09.11.2026 - 15.11.2026»), for the week that
    // holds today; none when the page shows another week or the option has no number.
    function currentWeekNumber(doc, now) {
        var select = doc.getElementById('weekSelect'); if (!select) return 0;
        var options = Array.from(select.options), current = options.find(function (o) { return o.selected || o.hasAttribute('selected'); }) || options[0];
        var range = current && weekRange(current.value + ' ' + current.textContent), number = current && /^\s*(?:Неделя|Апта|Week)\s+(\d{1,2})\b/i.exec(current.textContent);
        if (!range || !number || !(now.getTime() >= range[0].getTime() && now.getTime() < range[range.length - 1].getTime() + 86400000)) return 0;
        return +number[1];
    }
    function bachelor() {
        if (document.querySelector('.univer-app-overview-grid')) return;
        // Every layout pass calls this; build only once the page offers a place for the summary.
        var anchor = document.querySelector('.univer-app-gpa') || document.querySelector('#l4 table.mt');
        if (!anchor) return;
        var grid = element('div', 'univer-app-overview-grid'); owned.push(grid);
        var today = panel('univer-app-overview-today', text().today, '/student/myschedule/', text().allSchedule);
        var grades = panel('univer-app-overview-grades', text().grades, '/student/attendance/full/', text().allGrades);
        grid.append(today.box, grades.box);
        if (anchor.classList.contains('univer-app-gpa')) anchor.after(grid); else anchor.before(grid);
        var recent = panel('univer-app-overview-recent', text().recent, '/student/attendance/full/', text().allGrades); owned.push(recent.box);
        grid.after(recent.box);
        var weekWork = work(recent.box);
        // The same cell the sections bar goes into (shortcuts.js quickBar), found the same way: this may run before that
        // module has marked it, and the outer cell would put the card above the whole inner table, bar included.
        var frame = document.querySelector('#l4>td.center') || document.querySelector('#l4>td');
        var card = studentCard(), host = document.querySelector('.univer-app-home-body') || frame?.querySelector(':scope>table.inner>tbody>tr>td.center') || frame;
        if (card && host) { owned.push(card.box); var bar = host.firstElementChild; if (bar && bar.classList.contains('univer-app-quick')) bar.after(card.box); else host.prepend(card.box); if (card.greeting) shorten(card.greeting); }
        // A day without classes is told by the panel below: a zero in the card adds nothing.
        function countClasses(lessons) { if (card) card.count.textContent = lessons && lessons.length ? text().classesToday + ': ' + lessons.length : ''; }
        function showWeek(number) { if (card) card.week.textContent = number ? text().weekLabel + ' ' + number : ''; }
        var epoch = generation, lang = language, signature = '', updating = false, loadedDay = new Date().toDateString(), scheduleDoc = null, keptDoc = null, keptMark = '', live = false;
        function show(lessons, upcoming, now, instant, extras) {
            var at = now.getHours() * 60 + now.getMinutes();
            countClasses(lessons);
            var key = now.toDateString() + JSON.stringify([lessons, upcoming, extras || [], (lessons || []).map(function (l) { return at < l.start ? 'next' : at < l.end ? 'now' : 'done'; })]);
            if (key === signature) { tickCounts(today.body); return; }
            signature = key;
            var expanded = today.body.querySelector('button[aria-expanded=true]'), focused = today.body.contains(document.activeElement);
            if (instant) renderToday(today.body, lessons, upcoming, extras); else settled(today.body, function () { renderToday(today.body, lessons, upcoming, extras); });
            var more = today.body.querySelector('button');
            if (expanded && more) more.click();
            if (focused && more) more.focus();
        }
        var over = function (lessons, at) { return !lessons || !lessons.length || lessons.every(function (l) { return l.end <= at; }); };
        // The week the site showed, by column, with the first classes of the following week once they were read.
        function keepWeek(doc, now, upcoming) {
            var shown = weekOf(doc, now); if (!shown) return;
            var start = shown.start, end = shown.end;
            var following = upcoming && upcoming.date.getTime() >= end ? {date:upcoming.date.getTime(), lessons:upcoming.lessons} : null, mark = start + '|' + !!following;
            if (doc === keptDoc && mark === keptMark) return;
            if (!following) { var old = saved('schedule', isWeek); if (old && old.start === start) following = old.following || null; }
            keptDoc = doc; keptMark = mark; keep('schedule', {start:start, end:end, days:shown.days, following:following}, isWeek, lang);
        }
        // This week's classes from the last visit, until the site's page arrives.
        var week = saved('schedule', isWeek), first = new Date();
        if (week && first.getTime() >= week.start && first.getTime() < week.end) {
            try {
                var column = first.getDay() === 0 ? 7 : first.getDay(), lessons = first.getDay() === 0 ? [] : (week.days[column - 1] || []).filter(function (l) { return heldOn(l, first); }), upcoming = null;
                if (over(lessons, first.getHours() * 60 + first.getMinutes())) {
                    for (var c = column + 1; !upcoming && c <= week.days.length; c++)
                        if (week.days[c - 1].length) upcoming = {date:new Date(first.getFullYear(), first.getMonth(), first.getDate() + c - first.getDay()), lessons:week.days[c - 1]};
                    if (!upcoming && week.following && week.following.date > first.getTime()) upcoming = {date:new Date(week.following.date), lessons:week.following.lessons};
                }
                show(lessons, upcoming, first, true);
            } catch (_) { signature = ''; today.body.replaceChildren(pending()); }
        }
        once('schedule', '/student/myschedule/').then(async function (doc) {
            scheduleDoc = doc;
            async function update() {
                // A hidden page waits, except for the first reading after a panel drawn from the last visit.
                if (updating || epoch !== generation || (live && signature && document.hidden)) return;
                updating = true;
                try {
                    var now = new Date();
                    if (weekWork && now.getTime() >= weekWork.end) { weekWork.box.remove(); weekWork = null; }
                    if (loadedDay !== now.toDateString()) {
                        try { scheduleDoc = await once('schedule-day:' + now.toDateString(), '/student/myschedule/'); loadedDay = now.toDateString(); }
                        catch (_) { if (epoch === generation && signature !== 'unavailable') { signature = 'unavailable'; fail(today.body); } return; }
                    }
                    // Classes outside their period, or of another week than today's, are left out before anything is decided from them.
                    var lessons = showsToday(scheduleDoc, now) ? (lessonsToday(scheduleDoc, now) || []).filter(function (l) { return heldOn(l, now); }) : [], upcoming = null, extras = [];
                    if (over(lessons, now.getHours() * 60 + now.getMinutes())) {
                        try {
                            upcoming = await nextClasses(scheduleDoc, now);
                        } catch (_) { upcoming = null; }
                        // Classes over: only the exams and consultations still to come are shown, or that there are none.
                        if (!upcoming) extras = await comingExams(now);
                    }
                    if (epoch !== generation) return;
                    keepWeek(scheduleDoc, now, upcoming);
                    showWeek(currentWeekNumber(scheduleDoc, now));
                    show(lessons, upcoming, now, false, extras); live = true;
                } finally { updating = false; }
            }
            await update();
            // A summary rebuilt after the site replaced the page content takes over the single refresh timer and the
            // wake-up listener. A hidden page skips its own updates, so the panel must read the time again on return.
            if (epoch === generation) {
                clearInterval(scheduleTimer);
                scheduleTimer = setInterval(update, 30000);
                if (scheduleVisibility) document.removeEventListener('visibilitychange', scheduleVisibility);
                scheduleVisibility = function () { if (!document.hidden) update(); };
                document.addEventListener('visibilitychange', scheduleVisibility);
            }
        }, function () { if (epoch === generation) fail(today.body); });
        listed(grades, 'grades', '/student/attendance/full/', isCourses, gradeList, renderGrades);
        listed(recent, 'recent', '/student/attendance/full/', isRecent, recentWorks, renderRecent, 'grades');
    }
    function desk() {
        if (document.querySelector('.univer-app-overview-requests-panel')) return;
        var anchor = document.querySelector('.univer-app-desk-cards') || document.querySelector('#l4 .univer-app-service-card')?.closest('.ts') || document.querySelector('.univer-app-credentials') || document.querySelector('.univer-app-ssc-nav');
        if (!anchor) return;
        var box = panel('univer-app-overview-requests-panel', text().requests, '/ssc/StatementList', text().allRequests); owned.push(box.box);
        anchor.after(box.box);
        listed(box, 'requests', '/ssc/StatementList', isRequests, requests, renderRequests);
    }
    /* The schedule page's export buttons (univer-layout.js draws them, the app builds the file). Only the student's own press
       counts. The page reads the shown week and its neighbour, keeps them as one JSON string and tells the app, which fetches
       the string with exportData(); a neighbour that cannot be read is named in `missing` and the app says so. A shown week
       that cannot be read still tells the app, with a string it refuses, so the press ends in its failure status; only a
       cancelled press (reload, the minute ran out, a newer press) leaves exportData() empty and the app silent. */
    var exportBusy = false, exportJson = '', exportTimer = 0, exportToken = 0;
    var EXPORT_VALUE = /^\/student\/myschedule\/\d{4}\/[12]\/\d{1,2}\.\d{1,2}\.\d{4}\/\d{1,2}\.\d{1,2}\.\d{4}\/?$/;
    function exportButtons(on) {
        exportBusy = on;
        Array.prototype.forEach.call(document.querySelectorAll('.univer-app-schedule-export button[data-univer-export]'), function (b) {
            // Busy, not disabled: a disabled button would drop the keyboard focus of the student who pressed it.
            if (on) { b.setAttribute('aria-busy', 'true'); b.setAttribute('aria-disabled', 'true'); } else { b.removeAttribute('aria-busy'); b.removeAttribute('aria-disabled'); }
        });
    }
    function exportDone() { exportToken++; exportJson = ''; clearTimeout(exportTimer); exportButtons(false); }
    // The site's number of the week from its option ("7 неделя …"), else its place in the list.
    function weekNumber(option, index) {
        var label = clean(option).replace(/\d{1,2}\.\d{1,2}\.\d{4}/g, ' '), found = parseInt((label.match(/\d{1,2}/) || [''])[0], 10);
        return found >= 1 && found <= 40 ? {number: found, labelled: true} : {number: index + 1, labelled: false};
    }
    function dayAfter(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime(); }
    // The schedule page, its semester tab or a week's own address (the app checks the same, SitePolicy.SchedulePage).
    function schedulePage(path) { return /^\/student\/myschedule(?:\/\d{4}\/[12](?:\/\d{1,2}\.\d{1,2}\.\d{4}\/\d{1,2}\.\d{1,2}\.\d{4})?)?\/?$/.test(path); }
    function weekDays(doc) { var days = []; for (var column = 1; column < columns(doc); column++) days.push(lessonsOn(doc, column) || []); return days; }
    function exportLessons(days) {
        return days.map(function (day) {
            return day.map(function (l) { return {start: l.start, end: l.end, name: l.parts.name || l.subject, type: l.parts.type || '', room: l.parts.room || '', teacher: l.parts.teacher || ''}; });
        });
    }
    // A week by GET. The site serves each week at its own address with only that week's classes, so the address names the
    // week: it must be the site's dated week address on this origin, nothing may redirect and the answer must come from
    // that very path. The page's `selected` option is not read (the site may mark the current week there).
    async function readWeek(option) {
        var value = option.value, url = new URL(value, location.origin);
        if (!EXPORT_VALUE.test(value) || url.origin !== location.origin) throw new Error('Address');
        var abort = new AbortController(), timeout = setTimeout(function () { abort.abort(); }, 15000);
        var late = new Promise(function (_, reject) { abort.signal.addEventListener('abort', function () { reject(new Error('read cancelled')); }, {once:true}); });
        late.catch(function () { }); // fetch may throw before the race starts
        controllers.add(abort);
        try {
            var response = await Promise.race([fetch(url.href, {credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: abort.signal}), late]);
            var final = new URL(response.url, location.origin);
            if (response.status !== 200 || final.origin !== location.origin || final.pathname !== url.pathname) throw new Error('Unavailable');
            var html = await Promise.race([common.boundedText(response, 4 * 1024 * 1024), late]);
            var doc = new DOMParser().parseFromString(html, 'text/html');
            if (doc.querySelector('#login_frm') || !doc.getElementById('weekSelect') || !doc.querySelector('table.schedule')) throw new Error('Unread');
            return weekDays(doc);
        } finally { clearTimeout(timeout); abort.abort(); controllers.delete(abort); }
    }
    async function prepare(kind, token) {
        var select = document.getElementById('weekSelect'), options = select ? Array.from(select.options) : [];
        var index = select ? select.selectedIndex : -1, shown = options[index], range = shown && weekRange(shown.value + ' ' + shown.textContent);
        var term = shown && /^\/student\/myschedule\/(\d{4})\/([12])\//.exec(shown.value);
        if (!range || !term || !EXPORT_VALUE.test(shown.value) || !document.querySelector('table.schedule')) throw new Error('No week');
        var ranges = options.map(function (o) { return weekRange(o.value + ' ' + o.textContent); });
        var start = range[0].getTime(), end = dayAfter(range[range.length - 1]), latest = end;
        ranges.forEach(function (r) { if (r) latest = Math.max(latest, dayAfter(r[r.length - 1])); });
        // The other week of the site's two-week cycle is the one right after the shown week, else the one right before it;
        // a week after a gap may be of the same parity, so it is not taken.
        var after = -1, before = -1;
        ranges.forEach(function (r, i) {
            if (!r || i === index) return;
            if (r[0].getTime() === end && after < 0) after = i;
            if (dayAfter(r[r.length - 1]) === start && before < 0) before = i;
        });
        var other = after >= 0 ? after : before, weeks = [], missing = [];
        var mine = weekNumber(shown, index);
        var otherOption = other >= 0 ? options[other] : null, otherRange = other >= 0 ? ranges[other] : null, otherNumber = other >= 0 ? weekNumber(otherOption, other) : null;
        // Read the shown week by GET too: after picking another week, selectedIndex moves before AJAX replaces the table.
        // Both reads start at once; an unread neighbour is null.
        var shownRead = readWeek(shown), otherRead = otherOption ? readWeek(otherOption).catch(function () { return null; }) : Promise.resolve(null);
        var read = await Promise.all([shownRead, otherRead]), shownDays = read[0], days = read[1];
        if (token !== exportToken) return;
        weeks.push({number: mine.number, labelled: mine.labelled, start: start, end: end, days: exportLessons(shownDays)});
        if (days) weeks.push({number: otherNumber.number, labelled: otherNumber.labelled, start: otherRange[0].getTime(), end: dayAfter(otherRange[otherRange.length - 1]), days: exportLessons(days)});
        else if (otherOption) missing.push(otherNumber.number);
        exportJson = JSON.stringify({term: term[1] + '/' + term[2], until: latest, weeks: weeks, missing: missing});
        __univerNative('univer-schedule:' + kind);
    }
    // The shown week could not be read: the app still hears of the press and, finding no pair in this answer
    // (SchedulePair.Parse refuses it), shows its failure status and frees the buttons.
    function exportFailed(kind, token) {
        if (token !== exportToken) return;
        exportJson = '{"failed":true}';
        try { __univerNative('univer-schedule:' + kind); } catch (_) { exportDone(); }
    }
    document.addEventListener('click', function (event) {
        var button = event.isTrusted && event.target && event.target.closest ? event.target.closest('.univer-app-schedule-export button[data-univer-export]') : null;
        if (!button || exportBusy || !schedulePage(location.pathname) || typeof __univerNative !== 'function') return;
        var kind = button.getAttribute('data-univer-export'); if (kind !== 'ics' && kind !== 'png') return;
        exportToken++; var token = exportToken; exportJson = ''; exportButtons(true);
        clearTimeout(exportTimer); exportTimer = setTimeout(function () { exportToken++; exportJson = ''; exportButtons(false); }, 60000);
        prepare(kind, token).catch(function () { exportFailed(kind, token); });
    }, true);
    /* The exam or midterm schedule page's list for the app's exam reminders (MainForm.Exams.cs asks for it and checks every
       field again): {v, kind, items:[{kind, subject, start:'yyyy-MM-ddTHH:mm' local, place}]}, or '' when the page is not
       one of the two or has no list yet. Consultations are not exams. A page whose only row says there is no schedule gives
       an empty list, so exams that left the site stop reminding. The page's own tables are only read. */
    function examRows(table) { return Array.prototype.filter.call(table.rows, function (row) { return row.closest('table') === table; }); }
    var examWhen = common.moment;
    function examColumns(list) {
        var host = list.closest('td'), head = host && Array.prototype.find.call(host.querySelectorAll('table'), function (table) {
            var rows = examRows(table);
            return table !== list && rows.length === 1 && rows[0].cells.length > 3 && Array.prototype.every.call(rows[0].cells, function (c) { return c.tagName === 'TH'; });
        });
        var labels = head ? Array.prototype.map.call(examRows(head)[0].cells, clean) : [];
        var find = function (pattern, fallback) { var i = labels.findIndex(function (l) { return pattern.test(l); }); return i >= 0 ? i : fallback; };
        return {name: find(/дисципл|пән|subject|discipline|course/i, 0), kind: find(/^(тип|түрі|type)$/i, 2), place: find(/аудитор|room|auditor/i, 3)};
    }
    function examPlace(text) {
        var at = common.placeOf(text);
        return at ? [at.building, at.room].filter(Boolean).join(' · ') : text;
    }
    // The exam or midterm page's rows: every dated row, consultations marked (`consult`), or null when the page has no list.
    function examPage(doc, midterm) {
        var list = doc.getElementById('scheduleList'); if (!list) return null;
        var columns = examColumns(list), rows = examRows(list), current = null, items = [];
        rows.forEach(function (row) {
            var cells = Array.prototype.slice.call(row.cells);
            if (cells.length === 1 && cells[0].tagName === 'TH') { current = examWhen(clean(cells[0])) || current; return; }
            if (cells.length < 4 || cells.some(function (c) { return c.tagName === 'TH'; })) return;
            var at = examWhen(row.id) || current; if (!at) return;
            var cell = function (i) { return i >= 0 && cells[i] ? clean(cells[i]) : ''; };
            var notes = cells[columns.kind] ? Array.prototype.map.call(cells[columns.kind].querySelectorAll('i,em'), clean).join(' ') : '';
            var kindText = cell(columns.kind).replace(notes, '').trim();
            var subject = cell(columns.name).slice(0, 200); if (!subject) return;
            items.push({at: at, subject: subject, place: examPlace(cell(columns.place)).slice(0, 200), midterm: !!midterm, consult: /^(консультац|кеңес|consult)/i.test(kindText)});
        });
        return {items: items, rows: rows, kind: midterm ? 'midterm' : 'exam'};
    }
    function exams() {
        try {
            var midterm = /^\/student\/mymidterm\/schedule\/?$/i.test(location.pathname);
            if (!midterm && !/^\/student\/myexam\/schedule\/?$/i.test(location.pathname)) return '';
            var page = examPage(document, midterm); if (!page) return '';
            // Consultations are not exams: they stay out of the reminders.
            var items = page.items.filter(function (item) { return !item.consult; }), rows = page.rows, kind = page.kind;
            if (!items.length && !(rows.length === 1 && rows[0].cells.length === 1 && rows[0].cells[0].tagName !== 'TH' && !examWhen(clean(rows[0])))) return '';
            var now = Date.now(), two = function (n) { return String(n).padStart(2, '0'); };
            return JSON.stringify({v: 1, kind: kind, items: items.filter(function (item) { return item.at.getTime() > now; }).sort(function (a, b) { return a.at - b.at; }).slice(0, 60).map(function (item) {
                var d = item.at;
                return {kind: kind, subject: item.subject, start: d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()), place: item.place};
            })});
        } catch (_) { return ''; }
    }
    // The schedule page: when every class in the shown week belongs to a period that has ended, a note stands above the
    // table with the exams and consultations still to come (or that there are no classes until the next semester).
    // The site's own table is left as it is.
    function scheduleNotice() {
        var table = document.querySelector('table.schedule'); if (!table) return;
        var view = document.querySelector('#l4 .univer-app-schedule'), place = view || table, shown = document.querySelector('.univer-app-schedule-ended');
        if (shown) { if (shown.nextElementSibling !== place) place.before(shown); return; }
        var now = new Date(), week = [];
        for (var column = 1; column < columns(document); column++) week = week.concat(lessonsOn(document, column) || []);
        if (!week.length || !week.every(function (l) { return endedPeriod(l, now); })) return;
        var last = new Date(Math.max.apply(null, week.map(function (l) { return common.period(l.parts.period, now).end; })));
        var box = panel('univer-app-schedule-ended', text().classesOver.replace('{0}', dayMonth(last)), '/student/myexam/schedule/', text().examPages); owned.push(box.box);
        place.before(box.box);
        var fill = function (items) { if (box.box.isConnected) settled(box.body, function () { box.body.replaceChildren(element('p', 'univer-app-overview-caption', text().classesOverNote)); renderComing(box.body, items, now); }); };
        comingExams(now).then(fill, function () { fill([]); });
    }
    // Exams and consultations still to come, from both schedule pages (GET, read once per visit), for the day panel once the
    // classes are over. Dated from today on, the soonest first.
    async function comingExams(now) {
        var from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), found = [];
        for (var page of [['exam-page', '/student/myexam/schedule/', false], ['midterm-page', '/student/mymidterm/schedule/', true]]) {
            try { var read = examPage(await once(page[0], page[1]), page[2]); if (read) found = found.concat(read.items); } catch (_) {}
        }
        return found.filter(function (item) { return item.at.getTime() >= from; }).sort(function (a, b) { return a.at - b.at; }).slice(0, 30);
    }
    window.__univerOverviewV1 = {
        apply: function (lang) {
            if (lang !== language) { language = lang || 'ru'; if (active) this.release(); }
            active = true;
            if (/^\/student\/bachelor\/?$/i.test(location.pathname)) bachelor();
            else if (/^\/ssc\/?$/i.test(location.pathname)) desk();
            else if (/^\/student\/myschedule\/?$/i.test(location.pathname)) scheduleNotice();
        },
        release: function () { active = false; generation++; restyle(); inflight.forEach(function (load) { if (loads.get(load.key) === load) loads.delete(load.key); }); inflight.clear(); controllers.forEach(function (abort) { abort.abort(); }); controllers.clear(); clearInterval(scheduleTimer); if (scheduleVisibility) { document.removeEventListener('visibilitychange', scheduleVisibility); scheduleVisibility = null; } owned.forEach(function (node) { window.__univerMotionUI?.stop(node); node.remove(); }); owned = []; },
        // The schedule page's list of this week's independent work, kept for the home page (syllabus-tasks.js).
        keepWork: function (lang, part) {
            if (['ru', 'kz', 'en'].indexOf(lang) < 0 || !part || !Array.isArray(part.list)) return;
            var list = part.list.map(function (w) { return w && {course:w.course, href:w.href, name:w.name, topic:w.topic, score:w.score}; });
            keep('work', {start:part.start, end:part.end, list:list}, isWork, lang);
        },
        // The current week for the Windows app's own copy (MainForm.Schedule.cs), which checks every field again: the schedule
        // page's table while it shows this week, elsewhere the home page's last reading of it (this account's, any language).
        // A JSON string, or '' when there is no current week to give.
        week: function () {
            try {
                var now = new Date(), shown = /^\/student\/myschedule\/?$/i.test(location.pathname) ? weekOf(document, now) : null;
                if (!shown) {
                    var all = kept(), part = all && all.schedule;
                    if (part && Number.isFinite(part.at) && isWeek(part) && now.getTime() >= part.start && now.getTime() < part.end) shown = part;
                }
                if (!shown) return '';
                return JSON.stringify({start:shown.start, end:shown.end, days:shown.days.map(function (day) {
                    return day.map(function (l) { return {start:l.start, end:l.end, name:l.parts.name || l.subject, type:l.parts.type, room:l.parts.room, teacher:l.parts.teacher}; });
                })});
            } catch (_) { return ''; }
        },
        // The week export the student pressed: the prepared JSON string once, then empty. exported() ends the busy state.
        // The exam or midterm list for the exam reminders (see exams() above): a JSON string, or ''.
        exams: exams,
        // The course totals the home page's grades panel last read from the journal, for the app's offline screen
        // (MainForm.LastGrades.cs, which checks every field again): this account's kept reading in any language, a JSON string
        // {v, at, courses:[{name, scores:[{label, max, value}]}]} with the scores that have a value, or ''. No request is
        // made; the extension keeps nothing (__univerOverviewKeep === false), so it gives ''.
        grades: function () {
            try {
                var all = kept(), part = all && all.grades;
                if (!part || !Number.isFinite(part.at) || part.at > Date.now() + 60000 || !isCourses(part)) return '';
                var courses = part.list.map(function (c) {
                    return {name:c.name.slice(0, 200), scores:c.scores.filter(function (s) { return s.value; }).slice(0, 10).map(function (s) { return {label:s.label, max:s.max, value:s.value}; })};
                }).filter(function (c) { return c.name && c.scores.length; }).slice(0, 60);
                return courses.length ? JSON.stringify({v:1, at:part.at, courses:courses}) : '';
            } catch (_) { return ''; }
        },
        exportData: function () { var data = exportJson; exportJson = ''; return data; },
        exported: function () { exportDone(); },
        // Test hooks: the same readers on a supplied document.
        // A site page read once per visit (GET, same origin), shared with the tab-page helpers.
        page: function (url) { return once(url, url); },
        lessonsToday: lessonsToday, courseScores: courseScores, requests: requests, nextClasses: nextClasses, renderToday: renderToday, renderGrades: renderGrades, gradeList: gradeList, attestationRows: attestationRows, attested: attested, marks: marks
    };
})();
