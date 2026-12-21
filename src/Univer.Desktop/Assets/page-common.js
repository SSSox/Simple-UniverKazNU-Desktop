/* Text and table helpers shared by the page adapters. It runs first in the page bundle; each adapter takes the
   helpers once, when it starts. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerCommonV1) return;
    function decoderFor(encoding) {
        if (encoding && typeof encoding.decode === 'function') return encoding;
        if (!encoding) return new TextDecoder();
        try { return new TextDecoder(encoding); } catch (_) { return new TextDecoder('utf-8'); }
    }
    // Enforce the byte limit while receiving chunked pages, before they can fill the renderer's heap.
    async function boundedText(response, limit, charset) {
        if (+response.headers?.get('content-length') > limit) throw new Error('Oversized response');
        if (!response.body?.getReader) {
            if (typeof response.arrayBuffer === 'function' && (charset || typeof response.text !== 'function')) {
                var bytes = await response.arrayBuffer();
                if (bytes.byteLength > limit) throw new Error('Oversized response');
                return decoderFor(charset).decode(bytes);
            }
            var text = await response.text();
            if (new Blob([text]).size > limit) throw new Error('Oversized response');
            return text;
        }
        var reader = response.body.getReader(), decoder = decoderFor(charset), size = 0, parts = [], ended = false;
        try {
            for (;;) {
                var next = await reader.read();
                if (next.done) { ended = true; break; }
                size += next.value.byteLength;
                if (size > limit) throw new Error('Oversized response');
                parts.push(decoder.decode(next.value, {stream:true}));
            }
            parts.push(decoder.decode());
            return parts.join('');
        } finally {
            if (!ended) reader.cancel().catch(function () {});
            reader.releaseLock();
        }
    }
    function fold(value) { return String(value).normalize('NFC').toLocaleLowerCase().replace(/ё/g, 'е'); }
    // The site writes a class as "Name(type)", then the teacher, "Faculty / Ауд.: 309" and "Период с … по …".
    function lesson(texts) {
        var head = (texts[0] || '').match(/^(.*\S)\s*\(([^()]*(?:лекц|семинар|практ|лаборат|срс|сро|дәріс|зертхана|lecture|seminar|practice|lab)[^()]*)\)\s*$/i);
        var parts = {name:head ? head[1] : texts[0] || '', type:'', kind:'', room:'', faculty:'', teacher:'', period:'', rest:[]};
        if (head) {
            parts.type = head[2].charAt(0).toLocaleUpperCase() + head[2].slice(1);
            parts.kind = /лекц|дәріс|lecture/i.test(head[2]) ? 'lecture' : /семинар|seminar/i.test(head[2]) ? 'seminar' : 'other';
        }
        texts.slice(1).forEach(function (text) {
            var room = text.match(/^(?:(.*?)\s*\/\s*)?(?:ауд(?:итория)?\.?|дәрісхана|room)\s*:?\s*(.+)$/i);
            if (/^(период|кезең|period)(\s|:|$)/i.test(text)) parts.period = text;
            else if (room) { parts.faculty = (room[1] || '').trim(); parts.room = room[2].trim(); }
            else if (!parts.teacher) parts.teacher = text;
            else parts.rest.push(text);
        });
        return parts;
    }
    var umkd = null, umkdAbort = null;
    // The observed course list: rows are tr.link[id], and the site's dblclick handler opens /student/umkd/ + id + /year/term.
    // Read once per page; a fetched page's scripts are parsed as text and never run.
    function umkdCourses(again) {
        if (umkd && !again) return umkd;
        var abort = new AbortController(), timer = setTimeout(function () { abort.abort(); }, 15000);
        var cancelled = new Promise(function (_, reject) {
            abort.signal.addEventListener('abort', function () { reject(new Error('Course list read cancelled')); }, {once:true});
        });
        cancelled.catch(function () {}); // fetch may throw before the race starts
        umkdAbort = abort;
        var load = (async function () {
            try {
                var request = fetch('/student/umkd/', {credentials:'same-origin', cache:'no-store', redirect:'error', signal:abort.signal});
                var response = await Promise.race([cancelled, request]), final = new URL(response.url, location.origin);
                if (response.status !== 200 || final.origin !== location.origin || /^\/user\/login/i.test(final.pathname)) throw new Error('Unavailable');
                var html = await Promise.race([cancelled, boundedText(response, 4 * 1024 * 1024)]);
                var doc = new DOMParser().parseFromString(html, 'text/html');
                var term = Array.from(doc.scripts).map(function (s) { return s.textContent; }).join('\n').match(/["']\/student\/umkd\/["']\s*\+\s*this\.id\s*\+\s*["'](\/\d{4}\/[12])["']/);
                if (!term) throw new Error('Semester unavailable');
                return Array.from(doc.querySelectorAll('#l4 table.inner tr.link[id]')).filter(function (r) { return /^\d+$/.test(r.id) && r.cells.length === 3; })
                    .map(function (r) { return {name:(r.cells[1].textContent || '').replace(/\s+/g, ' ').trim(), href:'/student/umkd/' + r.id + term[1]}; });
            } finally {
                clearTimeout(timer); abort.abort();
                if (umkdAbort === abort) umkdAbort = null;
            }
        })();
        // One attempt per page: a failed read leaves the links on the course list instead of asking again for every class.
        // Only the user's own "retry" or "refresh" (again) reads the list once more.
        umkd = load; load.catch(function () { });
        return load;
    }
    function cancelUmkdCourses() {
        if (!umkdAbort) return;
        umkdAbort.abort(); umkdAbort = null; umkd = null;
    }
    // Where a course's materials are; the list itself when the course is not in the current semester.
    function umkdHref(name) {
        var key = fold(name);
        return umkdCourses().then(function (list) {
            var found = list.find(function (c) { return fold(c.name) === key; }) || list.find(function (c) { return key.startsWith(fold(c.name)) || fold(c.name).startsWith(key); });
            return found ? found.href : '/student/umkd/';
        }, function () { return '/student/umkd/'; });
    }
    // A score's band, as the owner set them for a score out of 100: below 50 is a shortfall (недобор), 50–69 satisfactory,
    // 70–89 good, 90 and above excellent. `next` is the mark above the score and `left` how far it is. A score on another
    // scale, an empty cell or a word gets no band: nothing is guessed.
    var MARKS = [50, 70, 90], BANDS = ['low', 'fair', 'good', 'top'];
    function number(value) { var text = String(value == null ? '' : value).trim(); return /^-?\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN; }
    // The level the student (or a parent) aims at: «Удовлетворительно», «Хорошо» or «Отлично», chosen on the grades page.
    // With one, what is left is counted to its mark instead of the next one, and a score at or above it has nothing left.
    // Kept in the site's localStorage (it goes with the profile on logout); the browser extension keeps it only while
    // the page lives (__univerGoalKeep === false).
    var GOAL_KEY = 'univer.desktop.grade-goal.v1', GOALS = ['fair', 'good', 'top'], aim = null, aimRead = false, aimHeard = [];
    function goal() {
        if (!aimRead) {
            aimRead = true;
            if (window.__univerGoalKeep !== false) try { var kept = localStorage.getItem(GOAL_KEY); if (GOALS.indexOf(kept) >= 0) aim = kept; } catch (_) { }
        }
        return aim;
    }
    function setGoal(name) {
        var next = GOALS.indexOf(name) >= 0 ? name : null;
        if (next === goal()) return;
        aim = next;
        if (window.__univerGoalKeep !== false) try { if (aim) localStorage.setItem(GOAL_KEY, aim); else localStorage.removeItem(GOAL_KEY); } catch (_) { }
        aimHeard.slice().forEach(function (heard) { try { heard(aim); } catch (_) { } });
    }
    function onGoal(heard) { if (typeof heard === 'function' && aimHeard.indexOf(heard) < 0) aimHeard.push(heard); }
    function goalMark(name) { var index = GOALS.indexOf(name); return index < 0 ? null : MARKS[index]; }
    function band(value, max) {
        var score = number(value);
        if (!isFinite(score) || number(max) !== 100) return null;
        score = Math.max(0, Math.min(100, score));
        var index = MARKS.filter(function (mark) { return score >= mark; }).length, wanted = goal(), mark = goalMark(wanted);
        var next = mark ? (score < mark ? mark : null) : MARKS[index] || null;
        // Rounded up to a tenth: 49.95 is 0.1 short of 50, never "0 left" under a band that is not yet reached.
        var gap = next ? Math.round((next - score) * 1000) / 1000 : 0;
        return { band: BANDS[index], score: score, next: next, left: next ? Math.ceil(gap * 10 - 1e-9) / 10 : 0, goal: wanted, reached: !!mark && !next };
    }
    // Kazakh puts the dative ending on the mark itself.
    var BAND_WORDS = {
        ru: { low: 'Недобор', fair: 'Удовлетворительно', good: 'Хорошо', top: 'Отлично', goal: 'Цель', noGoal: 'Нет', reached: 'Цель достигнута', left: function (n, mark) { return 'ещё ' + n + ' до ' + mark; } },
        kz: { low: 'Жеткіліксіз', fair: 'Қанағаттанарлық', good: 'Жақсы', top: 'Өте жақсы', goal: 'Мақсат', noGoal: 'Жоқ', reached: 'Мақсатқа жетті', left: function (n, mark) { return mark + ({ 50: '-ге', 70: '-ке', 90: '-ға' }[mark] || '') + ' дейін ' + n + ' балл'; } },
        en: { low: 'Insufficient', fair: 'Satisfactory', good: 'Good', top: 'Excellent', goal: 'Goal', noGoal: 'None', reached: 'Goal reached', left: function (n, mark) { return n + (n === '1' ? ' point' : ' points') + ' to ' + mark; } }
    };
    var RANGES = { low: '0–49', fair: '50–69', good: '70–89', top: '90–100' };
    function figure(value, lang) { var text = String(value); return lang === 'en' ? text : text.replace('.', ','); }
    function bandWords(lang) { return BAND_WORDS[lang] || BAND_WORDS.ru; }
    // What the band says in a few words: what is left to the next mark (to the goal's, when one is chosen), that the goal
    // is reached, or the band's name at the top.
    function bandNote(found, lang) { var words = bandWords(lang); return found.next ? words.left(figure(found.left, lang), found.next) : found.reached ? words.reached : words.top; }
    // The goal switch: «Нет» and the three levels, one pressed. Each place that shows it styles it itself (the grades page,
    // the summary's own shadow root).
    function goalPicker(lang) {
        var words = bandWords(lang), box = document.createElement('div'), caption = document.createElement('span');
        box.className = 'univer-app-goal'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', words.goal);
        caption.className = 'univer-app-goal-caption'; caption.textContent = words.goal; caption.setAttribute('aria-hidden', 'true'); box.appendChild(caption);
        [null].concat(GOALS).forEach(function (name) {
            var button = document.createElement('button'), mark = goalMark(name);
            button.type = 'button'; button.dataset.goal = name || 'none'; button.textContent = name ? words[name] : words.noGoal;
            if (mark) button.title = words[name] + ': ' + RANGES[name];
            button.setAttribute('aria-pressed', String(goal() === name));
            button.addEventListener('click', function () { setGoal(name); });
            box.appendChild(button);
        });
        return box;
    }
    // What the exam must bring for each mark. The journal heading names the course formula, «([РК1 + РК2 + Экз] (100))»,
    // without weights; the student's own printed syllabus gives the exam's share of 100 («Итоговый контроль (экзамен) 40»),
    // the rest is split evenly between РК1 and РК2, as the site's own «Сумма» on the grades page counts them (0.3 + 0.3
    // with an exam of 40, checked on nine courses on 13 Dec 2026). Any other formula, a missing РК or share: no answer.
    var FORMULA = /\(\s*\[\s*(?:РК|АБ|RK)\s*1\s*\+\s*(?:РК|АБ|RK)\s*2\s*\+\s*(?:Экз|Емтих(?:ан)?|Exam)\s*\]\s*\(\s*100\s*\)\s*\)/i;
    function examFormula(heading) { return FORMULA.test(String(heading || '')); }
    var EXAM_FLOOR = 50;
    function examNeed(rk1, rk2, share) {
        var a = number(rk1), b = number(rk2), w = number(share);
        if (!(a > 0 && a <= 100 && b > 0 && b <= 100 && w >= 1 && w <= 99 && w === Math.round(w))) return null;
        // In tenths, so the sums stay whole: total = S/20·(100−w)/100 + x·w/100 ≥ mark ⇔ 20·w·x ≥ 2000·mark − S·(100−w).
        var tenths = Math.round(a * 10) + Math.round(b * 10);
        return MARKS.map(function (mark) {
            var x = Math.ceil((2000 * mark - tenths * (100 - w)) / (20 * w) - 1e-9);
            // The exam itself needs at least EXAM_FLOOR (the owner's words, 13 Dec 2026): a mark the midterms nearly or
            // fully carry still asks that much, so no answer is below it and nothing is "already there" without the exam.
            return { mark: mark, band: BANDS[MARKS.indexOf(mark) + 1], need: x > 100 ? null : Math.max(x, EXAM_FLOOR), state: x > 100 ? 'out' : x < EXAM_FLOOR ? 'floor' : 'need' };
        });
    }
    var EXAM_WORDS = {
        ru: { title: 'Сколько нужно на экзамене', out: 'не набрать', need: function (n) { return n + ' из 100'; }, how: function (w, half) { return 'По формуле курса и вашему силлабусу: РК1 и РК2 — по ' + half + ' %, экзамен — ' + w + ' %. На самом экзамене нужно не меньше 50 из 100, поэтому ответ не бывает меньше 50. Другие правила сдачи здесь не учтены.'; } },
        kz: { title: 'Емтиханда қанша керек', out: 'жету мүмкін емес', need: function (n) { return '100-ден ' + n; }, how: function (w, half) { return 'Пән формуласы мен силлабусыңыз бойынша: АБ1 мен АБ2 — әрқайсысы ' + half + ' %, емтихан — ' + w + ' %. Емтиханның өзінде 100-ден кемінде 50 керек, сондықтан мұнда 50-ден аз болмайды. Тапсырудың басқа ережелері мұнда ескерілмеген.'; } },
        en: { title: 'What the exam needs', out: 'out of reach', need: function (n) { return n + ' of 100'; }, how: function (w, half) { return 'By the course formula and your syllabus: RK1 and RK2 ' + half + '% each, the exam ' + w + '%. The exam itself needs at least 50 of 100, so no answer here is below 50. Other passing rules are not counted here.'; } }
    };
    function examWords(lang) { return EXAM_WORDS[lang] || EXAM_WORDS.ru; }
    function examHow(share, lang) { return examWords(lang).how(share, figure((100 - share) / 2, lang)); }
    function examSays(item, lang) { var w = examWords(lang); return item.state === 'out' ? w.out : w.need(item.need); }
    function goalPressed(box) { Array.prototype.forEach.call(box.querySelectorAll('button[data-goal]'), function (button) { button.setAttribute('aria-pressed', String((goal() || 'none') === button.dataset.goal)); }); }
    // One score tile (label, value, a bar of its share of the maximum), the same on the home page and the grades page.
    // A score out of 100 also takes its band's colour and says what is left to the next mark.
    // Compact (the home card): one line a course, the band in colour and the bar, its words in the label and tooltip only.
    function scoreChip(item, lang, compact) {
        var chip = document.createElement('span'), found = band(item.value, item.max), words = bandWords(lang);
        chip.className = 'univer-app-overview-score'; chip.setAttribute('role', 'group');
        var said = item.label + ': ' + (item.value || '–') + (item.max ? ' / ' + item.max : '');
        var label = document.createElement('span'), value = document.createElement('span');
        label.className = 'univer-app-overview-score-label'; label.textContent = item.label;
        value.className = 'univer-app-overview-score-value'; value.textContent = item.value || '–';
        chip.append(label, value);
        var ratio = item.max && item.value ? number(item.value) / number(item.max) : NaN;
        if (isFinite(ratio)) { var bar = document.createElement('span'); bar.className = 'univer-app-overview-score-bar'; bar.style.setProperty('--univer-score', Math.round(Math.max(0, Math.min(1, ratio)) * 100) + '%'); bar.style.setProperty('--univer-score-part', String(Math.round(Math.max(0, Math.min(1, ratio)) * 100) / 100)); chip.appendChild(bar); }
        if (found) {
            var note = bandNote(found, lang);
            if (!compact) { var next = document.createElement('span'); next.className = 'univer-app-overview-score-next'; next.textContent = note; chip.appendChild(next); }
            chip.dataset.univerBand = found.band;
            var more = found.next || found.reached;
            chip.title = words[found.band] + ': ' + RANGES[found.band] + (more ? '. ' + note.charAt(0).toLocaleUpperCase() + note.slice(1) : '');
            said += '. ' + words[found.band] + (more ? ', ' + note.charAt(0).toLocaleLowerCase() + note.slice(1) : '');
        }
        chip.setAttribute('aria-label', said);
        Array.from(chip.children).forEach(function (child) { child.setAttribute('aria-hidden', 'true'); });
        return chip;
    }
    window.__univerCommonV1 = Object.freeze({
        band: band,
        goal: goal,
        goalMark: goalMark,
        onGoal: onGoal,
        goalPicker: goalPicker,
        goalPressed: goalPressed,
        bandWords: bandWords,
        bandNote: bandNote,
        bandRange: function (name) { return RANGES[name] || ''; },
        figure: figure,
        examFormula: examFormula,
        examNeed: examNeed,
        examWords: examWords,
        examSays: examSays,
        examHow: examHow,
        scoreChip: scoreChip,
        lesson: lesson,
        umkdHref: umkdHref,
        umkdCourses: umkdCourses,
        pendingUmkdCourses: function () { return umkdAbort ? umkd : null; },
        cancelUmkdCourses: cancelUmkdCourses,
        boundedText: boundedText,
        // An element's text with runs of white space collapsed.
        clean: function (node) { return (node?.textContent || '').replace(/\s+/g, ' ').trim(); },
        // Text for matching a search: composed, lower case, "ё" read as "е".
        fold: fold,
        // The rows of a table without the rows of tables nested in its cells.
        ownRows: function (table) { return Array.from(table.rows).filter(function (row) { return row.closest('table') === table; }); },
        // Writes text only when it changed, so observers of the page see no needless mutation.
        setText: function (node, text) { if (node.textContent !== text) node.textContent = text; }
    });
})();
