/* GPA calculator (/my/calculatorgpa/): the rows come from the current attestation when the page opens (a final letter,
   or the current score's letter by the page's own scale while there is none), one compact line per course with its share
   and a «Remove» button, empty rows out of sight behind «Add a course», the credits behind the total, the scale folded.
   The total is always the site's own calculateGPA: values are set on its inputs and a change event makes it count.
   Nothing is kept; release() removes what was added and leaves the student's entries. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerGpaV1) return;
    var common = window.__univerCommonV1, clean = common.clean;
    var language = 'ru', style = null, added = [], folded = null, rows = new Map(), wired = null, reading = null, own = false, status = null;
    var inline = new Map(), opened = new WeakSet(), autoTried = false, touched = false;
    function words() {
        return language === 'en' ? {fill:'Update from attestation', reading:'Reading the attestation…', score:'Score', scoreLabel:'Score 0–100 for ', remove:'Remove', removeLabel:'Remove the row: ', add:'Add a course',
            scale:'Grading scale', share:'share', noCredits:'Not counted: enter the credits', noGrade:'Not counted: choose a grade or enter a score', siteSkipsF:'The site’s calculator does not count F (0)',
            notListed:' is not in the site’s list: the row is not counted', badScore:'A score is a whole number from 0 to 100', current:'no final grade yet', byScores:function (from) { return 'By current scores' + (from ? ': ' + from : ''); }, noTotal:'No final grade and no scores yet: choose a grade or enter a score',
            waiting:function (n) { return ' ' + n + (n === 1 ? ' has' : ' have') + ' no final grade yet: the letter follows the current score.'; },
            filled:function (n) { return 'Filled in ' + n + (n === 1 ? ' course' : ' courses') + ' from the current attestation. Change any grade to see what happens.'; },
            left:function (n, m) { return ' ' + n + ' did not fit: the calculator has ' + m + ' rows.'; },
            none:'The current attestation lists no courses.', signedOut:'Could not read the attestation: sign in on the site again.', failed:'Could not read the attestation. Try again later.',
            credits:function (n, c) { return 'of ' + shown(c) + (c === 1 ? ' credit' : ' credits'); }} :
            language === 'kz' ? {fill:'Аттестациядан жаңарту', reading:'Аттестация оқылып жатыр…', score:'Балл', scoreLabel:'0–100 балл: ', remove:'Алып тастау', removeLabel:'Жолды алып тастау: ', add:'Пән қосу',
            scale:'Бағалау шкаласы', share:'үлесі', noCredits:'Есептелмейді: кредитті көрсетіңіз', noGrade:'Есептелмейді: бағаны таңдаңыз немесе балл енгізіңіз', siteSkipsF:'Сайт калькуляторы F (0) бағасын есептемейді',
            notListed:' сайт тізімінде жоқ: жол есептелмейді', badScore:'Балл — 0-ден 100-ге дейінгі бүтін сан', current:'қорытынды әлі жоқ', byScores:function (from) { return 'Ағымдағы балдар бойынша' + (from ? ': ' + from : ''); }, noTotal:'Қорытынды баға да, балл да әлі жоқ: бағаны таңдаңыз немесе балл енгізіңіз',
            waiting:function (n) { return ' ' + n + ' пәннің қорытынды бағасы әлі жоқ: әріп ағымдағы балл бойынша қойылды.'; },
            filled:function (n) { return 'Ағымдағы аттестациядан ' + n + ' пән толтырылды. Не болатынын көру үшін кез келген бағаны өзгертіңіз.'; },
            left:function (n, m) { return ' ' + n + ' пән сыймады: калькуляторда ' + m + ' жол бар.'; },
            none:'Ағымдағы аттестацияда пән жоқ.', signedOut:'Аттестация оқылмады: сайтқа қайта кіріңіз.', failed:'Аттестация оқылмады. Кейінірек қайталаңыз.',
            credits:function (n, c) { return shown(c) + ' кредиттен'; }} :
            {fill:'Обновить из аттестации', reading:'Читаю аттестацию…', score:'Балл', scoreLabel:'Балл 0–100: ', remove:'Убрать', removeLabel:'Убрать строку: ', add:'Добавить дисциплину',
            scale:'Шкала оценок', share:'вклад', noCredits:'Не считается: укажите кредиты', noGrade:'Не считается: выберите оценку или введите балл', siteSkipsF:'Калькулятор сайта не считает F (0)',
            notListed:' нет в списке сайта: строка не считается', badScore:'Балл — целое число от 0 до 100', current:'итога ещё нет', byScores:function (from) { return 'По текущим баллам' + (from ? ': ' + from : ''); }, noTotal:'Ни итога, ни баллов ещё нет: выберите оценку или введите балл',
            waiting:function (n) { return ' Итога ещё нет у ' + n + ' ' + plural(n, 'дисциплины', 'дисциплин', 'дисциплин') + ': буква поставлена по текущим баллам.'; },
            filled:function (n) { return 'Заполнено из текущей аттестации: ' + n + ' ' + plural(n, 'дисциплина', 'дисциплины', 'дисциплин') + '. Меняйте любую оценку, чтобы посмотреть, что получится.'; },
            left:function (n, m) { return ' Не поместилось: ' + n + ' (в калькуляторе ' + m + ' строк).'; },
            none:'В текущей аттестации нет дисциплин.', signedOut:'Не удалось прочитать аттестацию: войдите на сайт заново.', failed:'Не удалось прочитать аттестацию. Попробуйте позже.',
            credits:function (n, c) { return 'из ' + shown(c) + ' ' + (c % 1 || c % 10 === 1 && c % 100 !== 11 ? 'кредита' : 'кредитов'); }};
    }
    function plural(n, one, few, many) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; }
    // The site's own reading of a number: "3,67" and "3.67" alike.
    function number(value) {
        var s = String(value == null ? '' : value).replace(/ /g, '').trim().replace(',', '.').replace(/[^0-9.\-]/g, '');
        return s === '' ? NaN : Number(s);
    }
    function shown(value) { var s = String(Math.round(value * 100) / 100); return language === 'en' ? s : s.replace('.', ','); }
    function letterKey(text) { return String(text || '').replace(/\s+/g, '').toUpperCase(); }
    function weight(select) { var option = select.options[select.selectedIndex]; return option && option.value !== '' ? number(option.getAttribute('data-gpa') ?? option.value) : NaN; }
    function letterOf(select) { var option = select.options[select.selectedIndex], m = option && /\(([^)]+)\)/.exec(option.textContent); return m ? m[1].trim() : ''; }
    function create(tag, name, text) { var node = document.createElement(tag); node.className = name; if (text != null) node.textContent = text; return node; }
    function write(node, text) { if (node.textContent !== text) node.textContent = text; }
    // Hidden by an inline !important display, the one rule the layout's and polish's layered !important cannot outrank.
    function hide(node, on) {
        if (on) {
            if (inline.has(node)) return;
            inline.set(node, node.getAttribute('style'));
            node.style.setProperty('display', 'none', 'important');
        } else if (inline.has(node)) {
            // The attribute comes back as it was written, not as the browser would serialise it again.
            var was = inline.get(node); inline.delete(node);
            if (was === null) node.removeAttribute('style'); else node.setAttribute('style', was);
        }
    }
    // The total is a strip across the table's width at the window's bottom edge: the polish's small floating box covered the
    // course names under it. Inline for the same reason as hide().
    function dock(bar) {
        if (!bar || bar.contains(wired.table) || inline.has(bar)) return;
        inline.set(bar, bar.getAttribute('style'));
        [['width', '100%'], ['bottom', '0'], ['border-radius', '12px']].forEach(function (rule) { bar.style.setProperty(rule[0], rule[1], 'important'); });
    }
    // The letter scale printed beside the calculator: letter, weight and a "lo-hi" score range per row.
    function readScale() {
        var found = null;
        document.querySelectorAll('#l4 table').forEach(function (table) {
            if (found || table.id === 'gpa-table' || table.querySelector('table')) return;
            var list = [];
            Array.from(table.rows).forEach(function (row) {
                if (row.cells.length < 3) return;
                var range = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(clean(row.cells[2])), value = number(clean(row.cells[1]));
                if (range && isFinite(value)) list.push({letter:clean(row.cells[0]), weight:value, lo:+range[1], hi:+range[2]});
            });
            if (list.length >= 5) found = {table:table, list:list};
        });
        return found;
    }
    function siteRows(table) { return Array.from(table.rows).filter(function (row) { return row.querySelector('.credit-input') && row.querySelector('.mark-select') && row.cells.length === 3; }); }
    function optionFor(select, value) { return Array.from(select.options).findIndex(function (o) { return o.value !== '' && Math.abs(number(o.getAttribute('data-gpa') ?? o.value) - value) < 0.005; }); }
    // Values go in through the inputs' own properties and an event, so the site's handler counts them as typed ones.
    function set(control, value) { own = true; try { if (control.tagName === 'SELECT') control.selectedIndex = value; else control.value = value; control.dispatchEvent(new Event('input', {bubbles:true})); control.dispatchEvent(new Event('change', {bubbles:true})); } finally { own = false; } }
    function scoreOf(record) {
        var raw = record.score.value.trim(); if (raw === '') return {empty:true};
        var value = Number(raw);
        if (!/^\d{1,3}$/.test(raw) || value > 100) return {bad:true};
        var scale = record.scale.find(function (s) { return value >= s.lo && value <= s.hi; });
        return scale ? {value:value, scale:scale} : {bad:true};
    }
    // The letter a score stands for, chosen in the site's own list; a letter the list lacks (FX) leaves the row out.
    function pick(record) {
        var found = scoreOf(record);
        if (found.empty || found.bad) { record.missing = ''; return; }
        var index = optionFor(record.select, found.scale.weight);
        record.missing = index < 0 ? found.scale.letter + ' (' + shown(found.scale.weight) + ')' : '';
        record.select.selectedIndex = index < 0 ? 0 : index;
    }
    function fromScore(record) {
        record.unfinished = false; record.current = false;
        var before = record.select.selectedIndex; pick(record);
        if (record.select.selectedIndex !== before) { var at = record.select.selectedIndex; record.select.selectedIndex = before; set(record.select, at); }
    }
    function filledRow(record) { return record.name.value.trim() !== '' || record.credit.value.trim() !== '' || record.select.selectedIndex > 0 || record.score.value.trim() !== ''; }
    function ordered() { return wired ? siteRows(wired.table).map(function (row) { return rows.get(row); }).filter(Boolean) : Array.from(rows.values()); }
    // Each row's note and the credits behind the site's total; the counting rule is the site's (credits > 0, weight > 0).
    function refresh() {
        if (!wired) return;
        var w = words(), credits = 0, counted = 0, list = ordered(), shownAny = false;
        // One line a course only while the layout draws the rows as a table (wide); narrow cards keep their own stacking.
        var line = !!list[0] && getComputedStyle(list[0].row).display === 'table-row';
        if (line !== wired.table.hasAttribute('data-univer-gpa-line')) { if (line) wired.table.setAttribute('data-univer-gpa-line', ''); else wired.table.removeAttribute('data-univer-gpa-line'); }
        list.forEach(function (record, i) {
            var c = number(record.credit.value), g = weight(record.select), found = scoreOf(record), note = '', state = '', hint = '', filled = filledRow(record);
            if (filled) {
                if (found.bad) { note = w.badScore; state = 'off'; }
                else if (record.missing) { note = record.missing + w.notListed; state = 'off'; }
                else if (!(c > 0)) { note = w.noCredits; state = 'off'; }
                else if (record.unfinished && record.select.selectedIndex <= 0) { note = w.noTotal; state = 'wait'; }
                else if (!(g >= 0)) { note = w.noGrade; state = 'off'; }
                else if (g === 0) { note = w.siteSkipsF; state = 'off'; }
                else { note = w.share + ' ' + shown(g) + ' × ' + shown(c) + ' = ' + shown(g * c); state = 'on'; credits += c; counted++; }
                if (record.current && state !== 'wait') { note = w.current + ' · ' + note; hint = w.byScores(record.current === true ? '' : record.current); if (state === 'on') state = 'current'; }
            }
            // The contribution stays in one piece: a narrow row breaks before it, not inside the sum;
            // a one-line row has it on a line of its own, without the dot.
            if (record.note.textContent !== note) { var cut = state === 'current' ? note.indexOf(' · ') : 0; if (cut) { var dot = create('span', 'univer-app-gpa-dot'), sum = create('span', 'univer-app-gpa-sum'); dot.textContent = ' · '; sum.textContent = note.slice(cut + 3); record.note.replaceChildren(note.slice(0, cut), dot, sum); } else write(record.note, note); }
            if (record.note.title !== hint) { if (hint) record.note.title = hint; else record.note.removeAttribute('title'); }
            if (record.note.dataset.state !== state) record.note.dataset.state = state;
            record.remove.hidden = !filled;
            // A course from the attestation reads as text; a row the student fills keeps the site's input.
            var text = record.fromSite && record.name.value.trim() !== '';
            write(record.label, text ? record.name.value.trim() : ''); hide(record.label, !text); hide(record.name, text);
            if (text && record.label.title !== record.name.value.trim()) record.label.title = record.name.value.trim();
            var visible = filled || opened.has(record.row);
            hide(record.row, !visible); shownAny = shownAny || visible;
            var label = w.removeLabel + (record.name.value.trim() || '#' + (i + 1));
            if (record.remove.getAttribute('aria-label') !== label) record.remove.setAttribute('aria-label', label);
            var scoreLabel = w.scoreLabel + record.name.value.trim();
            if (record.score.getAttribute('aria-label') !== scoreLabel) record.score.setAttribute('aria-label', scoreLabel);
        });
        // With nothing filled the first row stays, so the calculator is never an empty box.
        if (!shownAny && list[0]) hide(list[0].row, false);
        wired.add.hidden = !list.some(function (record) { return inline.has(record.row); }) && !hiddenByPolish();
        var total = counted ? w.credits(counted, Math.round(credits * 100) / 100) : '';
        write(wired.credits, total); wired.credits.hidden = !total;
    }
    function hiddenByPolish() { return !!wired && siteRows(wired.table).some(function (row) { return row.hasAttribute('data-up-hidden'); }); }
    // «Remove» takes the row's values out and moves the rows below up, so the empty one ends last.
    function removeRow(record) {
        var list = ordered(), at = list.indexOf(record);
        for (var i = at; i < list.length; i++) {
            var next = list[i + 1], row = list[i];
            row.name.value = next ? next.name.value : ''; row.credit.value = next ? next.credit.value : ''; row.score.value = next ? next.score.value : '';
            row.select.selectedIndex = next ? next.select.selectedIndex : 0;
            ['unfinished', 'current', 'fromSite'].forEach(function (key) { row[key] = next ? next[key] : false; }); row.missing = next ? next.missing : '';
        }
        set(list[0].credit, list[0].credit.value);
        refresh();
        // The focus stays where the removed row was, or moves to the last row left, never to a hidden button.
        var stay = filledRow(record) ? record : list.filter(filledRow).pop();
        (stay ? stay.remove : wired.add).focus({preventScroll:true});
    }
    // «Add a course» shows the next empty row (asking polish for one it keeps hidden) with its name field focused.
    function addRow() {
        var next = ordered().find(function (record) { return !filledRow(record) && inline.has(record.row); });
        if (!next) {
            var spare = siteRows(wired.table).find(function (row) { return row.hasAttribute('data-up-hidden'); }), button = wired.polishAdd();
            if (!spare || !button) return;
            button.click(); next = rows.get(spare);
            if (!next || spare.hasAttribute('data-up-hidden')) return;
        }
        next.fromSite = false; opened.add(next.row); refresh();
        next.name.focus();
    }
    function wireRow(row, scale) {
        var record = rows.get(row);
        if (record && record.score.isConnected) { record.scale = scale; return; }
        var cells = row.cells, w = words();
        record = {row:row, name:cells[0].querySelector('input[type=text],input:not([type])'), credit:row.querySelector('.credit-input'), select:row.querySelector('.mark-select'), scale:scale, unfinished:false, current:false, fromSite:false, missing:''};
        if (!record.name) record.name = cells[0].querySelector('input') || create('input', '');
        record.label = create('span', 'univer-app-gpa-name'); hide(record.label, true); cells[0].appendChild(record.label); added.push(record.label);
        var extra = create('div', 'univer-app-gpa-extra');
        record.score = create('input', 'univer-app-gpa-score'); record.score.type = 'number'; record.score.min = '0'; record.score.max = '100'; record.score.step = '1'; record.score.inputMode = 'numeric'; record.score.placeholder = w.score;
        record.note = create('span', 'univer-app-gpa-note'); record.note.setAttribute('aria-live', 'polite');
        record.remove = create('button', 'univer-app-gpa-remove', w.remove); record.remove.type = 'button'; record.remove.hidden = true;
        record.score.addEventListener('input', function () { fromScore(record); refresh(); });
        record.remove.addEventListener('click', function () { removeRow(record); });
        extra.append(record.score, record.note, record.remove); cells[2].appendChild(extra); added.push(extra);
        rows.set(row, record);
    }
    // The current attestation (GET, no redirect): course, credits, the final letter and, while the exam is not in, the
    // midterm scores set so far («Сумма» counts the missing exam as 0, so before the session it is nearly always below 50).
    function attestation(html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (doc.querySelector('#login_frm')) return {signedOut:true};
        var kinds = [['name', /дисципл|пән|discipline|course/i], ['credit', common.heads.credit], ['letter', common.heads.letter], ['gpa', common.heads.gpa], ['exam', common.heads.exam], ['first', common.heads.first], ['second', common.heads.second]];
        var result = null;
        doc.querySelectorAll('table').forEach(function (table) {
            if (result || table.querySelector('table')) return;
            var all = Array.from(table.rows), head = all.find(function (r) { return r.cells.length > 2 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); });
            if (!head) return;
            var at = {}, labels = {}; Array.from(head.cells).forEach(function (cell, i) { var label = clean(cell), found = kinds.find(function (k) { return at[k[0]] === undefined && k[1].test(label); }); if (found) { at[found[0]] = i; labels[found[0]] = label; } });
            if (at.name === undefined || at.credit === undefined || at.letter === undefined) return;
            result = all.slice(all.indexOf(head) + 1).filter(function (r) { return r.cells.length === head.cells.length; }).map(function (r) {
                var exam = at.exam === undefined ? '' : clean(r.cells[at.exam]).replace(/\*/g, '');
                // A midterm counts once it has a score; one still at 0 is taken as not set.
                var marks = ['first', 'second'].map(function (key) { return at[key] === undefined ? null : {label:labels[key], value:number(clean(r.cells[at[key]]).replace(/\*/g, ''))}; })
                    .filter(function (m) { return m && m.value > 0 && m.value <= 100; });
                var sum = marks.reduce(function (n, m) { return n + m.value; }, 0);
                return {name:clean(r.cells[at.name]), credit:number(clean(r.cells[at.credit])), letter:clean(r.cells[at.letter]), gpa:at.gpa === undefined ? NaN : number(clean(r.cells[at.gpa])),
                    open:at.exam !== undefined && !(number(exam) > 0), score:marks.length ? Math.round(sum / marks.length) : NaN, from:marks.map(function (m) { return m.label + ' ' + shown(m.value); }).join(', ')};
            }).filter(function (c) { return c.name && c.credit > 0; });
        });
        return {courses:result || []};
    }
    function fill(courses, scale) {
        var list = ordered(), byLetter = new Map(scale.map(function (s) { return [letterKey(s.letter), s.weight]; }));
        list.forEach(function (record, i) {
            var course = courses[i];
            record.name.value = course ? course.name : ''; record.credit.value = course ? String(course.credit) : ''; record.score.value = ''; record.missing = '';
            record.fromSite = !!course; record.current = false; record.select.selectedIndex = 0;
            if (!course) { record.unfinished = false; return; }
            var letter = letterKey(course.letter), value = byLetter.has(letter) ? byLetter.get(letter) : course.gpa;
            // A mid-term F only says the exam is not in yet: the letter of the midterms set so far stands in, marked as such.
            record.unfinished = course.open && /^FX?$/.test(letter);
            if (record.unfinished) {
                if (!isFinite(course.score)) return;
                record.score.value = String(course.score); record.current = course.from || true; pick(record);
                return;
            }
            var index = isFinite(value) ? optionFor(record.select, value) : -1;
            if (index < 0) record.missing = course.letter + (isFinite(value) ? ' (' + shown(value) + ')' : '');
            record.select.selectedIndex = Math.max(0, index);
        });
        set(list[0].credit, list[0].credit.value);
        refresh();
        return {left:Math.max(0, courses.length - list.length), waiting:list.filter(function (r) { return r.current; }).length};
    }
    // auto: the read made when the page opens; it fills nothing once the student has typed or chosen anything.
    async function read(button, scale, auto) {
        if (reading) return;
        var w = words(), abort = new AbortController(), timer = setTimeout(function () { abort.abort(); }, 15000);
        var late = new Promise(function (_, reject) { abort.signal.addEventListener('abort', function () { reject(new Error('read cancelled')); }, {once:true}); });
        late.catch(function () { }); // fetch may throw before the race starts
        reading = abort; button.setAttribute('aria-busy', 'true'); write(status, w.reading); status.dataset.state = '';
        var said = '', state = 'error';
        try {
            var response = await Promise.race([fetch('/student/attestation/', {credentials:'same-origin', cache:'no-store', redirect:'error', signal:abort.signal}), late]);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            var html = await Promise.race([common.boundedText(response, 4 * 1024 * 1024), late]);
            if (reading !== abort) return;
            var found = attestation(html); w = words();
            if (auto && (touched || ordered().some(filledRow))) { said = ''; state = ''; }
            else if (found.signedOut) said = w.signedOut;
            else if (!found.courses.length) said = w.none;
            else { var put = fill(found.courses, scale); said = w.filled(found.courses.length - put.left) + (put.waiting ? w.waiting(put.waiting) : '') + (put.left ? w.left(put.left, rows.size) : ''); state = 'done'; }
        } catch (error) { if (reading !== abort) return; said = words().failed; }
        finally { clearTimeout(timer); abort.abort(); if (reading === abort) { reading = null; button.removeAttribute('aria-busy'); } }
        if (status && status.isConnected) { write(status, said); status.dataset.state = state; }
    }
    function css() {
        var P = ':root:root:root.univer-mobile #l4', B = 'box-sizing:border-box!important;min-height:32px!important;margin:0!important;border-radius:8px!important;font:inherit!important;';
        // Wide: one line a course (name, credits, then letter, score, share and Remove in the grade cell).
        var L = P + ' #gpa-table[data-univer-gpa-line]';
        return L + ' tr.univer-app-card-row>td:first-child{width:38%!important}' + L + ' tr.univer-app-card-row>td:nth-child(2){width:80px!important}' +
                L + ' tr.univer-app-card-row>td{padding-top:6px!important;padding-bottom:6px!important;vertical-align:middle!important}' +
                L + ' tr.univer-app-card-row>td:last-child{display:flex!important;align-items:center!important;gap:8px!important}' +
                L + ' tr.univer-app-card-row>td:last-child>.mark-select{flex:0 0 120px!important;width:120px!important}' +
                L + ' .univer-app-gpa-extra{flex:1 1 auto!important;flex-wrap:nowrap!important;margin:0!important;min-width:0!important}' +
                L + ' .univer-app-gpa-note{order:0!important;flex:1 1 auto!important;min-width:0!important;text-align:end!important}' + L + ' .univer-app-gpa-note[data-state=on]{white-space:nowrap!important}' +
            P + ' .univer-app-gpa-tools{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:8px 12px!important;margin:0 0 12px!important}' +
            P + ' :is(.univer-app-gpa-fill,.univer-app-gpa-scale-toggle,.univer-app-gpa-add){display:inline-flex!important;align-items:center!important;gap:6px!important;box-sizing:border-box!important;width:auto!important;min-height:var(--u-control,40px)!important;margin:0!important;padding:6px 14px!important;border:1px solid var(--u-brand-line)!important;border-radius:10px!important;background:var(--u-surface)!important;color:var(--u-brand)!important;font:inherit!important;font-weight:600!important;cursor:pointer!important}' +
            P + ' .univer-app-gpa-add{margin-top:12px!important}' + P + ' .univer-app-gpa-add[hidden]{display:none!important}' +
            P + ' .univer-app-gpa-fill[aria-busy=true]{opacity:.7!important;cursor:progress!important}' +
            P + ' .univer-app-gpa-status{color:var(--u-muted)!important;font-size:var(--u-fs-meta,13px)!important}' + P + ' .univer-app-gpa-status[data-state=error]{color:var(--u-danger)!important}' +
            P + ' .univer-app-gpa-name{display:block!important;overflow:hidden!important;color:var(--u-ink)!important;font-weight:500!important;text-overflow:ellipsis!important;white-space:nowrap!important}' +
            P + ' .univer-app-gpa-extra{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:6px 10px!important;margin-top:6px!important}' +
            P + ' .univer-app-gpa-score{' + B + 'width:72px!important;padding:4px 8px!important;border:1px solid var(--u-line-strong)!important;background:var(--u-surface)!important;color:var(--u-ink)!important}' +
            P + ' .univer-app-gpa-note{order:3!important;flex:1 1 100%!important;color:var(--u-muted)!important;font-size:var(--u-fs-meta,13px)!important;font-variant-numeric:tabular-nums!important}' +
            P + ' .univer-app-gpa-sum{display:inline-block!important;white-space:nowrap!important}' + L + ' .univer-app-gpa-dot{display:none!important}' + L + ' .univer-app-gpa-sum{display:block!important}' + P + ' .univer-app-gpa-note[data-state=on]{color:var(--u-ink)!important}' + P + ' .univer-app-gpa-note[data-state=off]{color:var(--u-danger)!important}' +
            P + ' .univer-app-gpa-remove{' + B + 'flex:none!important;white-space:nowrap!important;margin-inline-start:auto!important;padding:2px 10px!important;border:1px solid var(--u-line)!important;background:transparent!important;color:var(--u-muted)!important;font-size:var(--u-fs-meta,13px)!important;cursor:pointer!important}' +
            P + ' .univer-app-gpa-note:empty,' + P + ' .univer-app-gpa-remove[hidden],' + P + ' .univer-app-gpa-credits[hidden],' + P + ' .univer-app-gpa-score[hidden],' + P + ' table[data-univer-gpa-folded]{display:none!important}' +
            P + ' .univer-app-gpa-credits{color:var(--u-muted)!important;font-size:var(--u-fs-body,15px)!important;font-weight:500!important}' +
            P + ' .univer-app-gpa-scale-toggle{margin:12px 0!important}' + P + ' .univer-app-gpa-scale-toggle::after{content:""!important;width:8px!important;height:8px!important;border:solid currentColor!important;border-width:0 2px 2px 0!important;transform:rotate(45deg) translateY(-2px)!important;transition:transform .15s}' +
            P + ' .univer-app-gpa-scale-toggle[aria-expanded=true]::after{transform:rotate(-135deg) translate(-2px,0)!important}' +
            '@media (hover:hover){' + P + ' :is(.univer-app-gpa-fill,.univer-app-gpa-scale-toggle,.univer-app-gpa-add):hover{border-color:var(--u-brand)!important;background:var(--u-brand-soft)!important}' + P + ' .univer-app-gpa-remove:hover{color:var(--u-danger)!important;border-color:var(--u-danger)!important}}';
    }
    function apply(lang) {
        language = lang || 'ru';
        if (document.readyState === 'loading' || !/^\/my\/calculatorgpa\/?$/i.test(location.pathname)) return;
        var table = document.getElementById('gpa-table'), result = document.getElementById('resultCell');
        if (!table || !result) return;
        var scale = readScale(), w = words();
        if (!style || !style.isConnected) { style = document.createElement('style'); style.id = 'univer-gpa-style'; style.textContent = css(); (document.head || document.documentElement).appendChild(style); }
        siteRows(table).forEach(function (row) { wireRow(row, scale ? scale.list : []); });
        rows.forEach(function (record, row) { if (!row.isConnected) rows.delete(row); });
        if (!wired || wired.table !== table || !wired.tools.isConnected) {
            if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); [wired.tools, wired.credits, wired.add].forEach(function (n) { n.remove(); }); }
            var tools = create('div', 'univer-app-gpa-tools'), fillButton = create('button', 'univer-app-gpa-fill', w.fill), add = create('button', 'univer-app-gpa-add', w.add);
            fillButton.type = 'button'; add.type = 'button'; status = create('span', 'univer-app-gpa-status'); status.setAttribute('role', 'status');
            fillButton.addEventListener('click', function (event) { if (event.isTrusted && rows.size) read(fillButton, readScale()?.list || [], false); });
            add.addEventListener('click', addRow);
            tools.append(fillButton, status); table.before(tools); table.after(add); added.push(tools, add);
            var credits = create('span', 'univer-app-gpa-credits'); credits.hidden = true; result.after(credits); added.push(credits);
            var changed = function (event) {
                var record = rows.get(event.target.closest('tr'));
                if (event.isTrusted) touched = true;
                if (record && !own && event.target === record.select) { record.unfinished = false; record.current = false; record.missing = ''; var found = scoreOf(record); if (found.scale && !(Math.abs(found.scale.weight - weight(record.select)) < 0.005)) record.score.value = ''; }
                setTimeout(refresh, 0);
            };
            table.addEventListener('change', changed); table.addEventListener('input', changed);
            wired = {table:table, tools:tools, fill:fillButton, add:add, credits:credits, changed:changed,
                polishAdd:function () { return Array.from(table.parentNode.children).find(function (n) { return n.classList.contains('up-add'); }) || null; }};
        }
        dock(result.parentElement);
        // Polish's own «Add a course» shows spare rows by its own count; this calculator's button below the table does it.
        var polishAdd = wired.polishAdd(); if (polishAdd) hide(polishAdd, true);
        if (wired.fill.hidden !== !scale) wired.fill.hidden = !scale;
        rows.forEach(function (record) { if (record.score.hidden !== !scale) record.score.hidden = !scale; });
        write(wired.fill, w.fill); write(wired.add, w.add);
        if (scale && (!folded || folded.table !== scale.table || !folded.button.isConnected)) {
            var toggle = create('button', 'univer-app-gpa-scale-toggle', w.scale); toggle.type = 'button'; toggle.setAttribute('aria-expanded', 'false');
            toggle.addEventListener('click', function () { var open = folded.table.hasAttribute('data-univer-gpa-folded'); if (open) folded.table.removeAttribute('data-univer-gpa-folded'); else folded.table.setAttribute('data-univer-gpa-folded', ''); toggle.setAttribute('aria-expanded', String(open)); });
            scale.table.setAttribute('data-univer-gpa-folded', ''); scale.table.before(toggle); added.push(toggle);
            folded = {table:scale.table, button:toggle};
        }
        if (folded) write(folded.button, w.scale);
        rows.forEach(function (record) { if (record.score.placeholder !== w.score) record.score.placeholder = w.score; write(record.remove, w.remove); });
        refresh();
        // The page opens filled from the attestation, unless the student has already started.
        if (!autoTried && scale && rows.size && !touched && !ordered().some(filledRow)) { autoTried = true; read(wired.fill, scale.list, true); }
    }
    function release() {
        if (reading) { reading.abort(); reading = null; }
        if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired.table.removeAttribute('data-univer-gpa-line'); wired = null; }
        if (folded) { folded.table.removeAttribute('data-univer-gpa-folded'); folded = null; }
        Array.from(inline.keys()).forEach(function (node) { hide(node, false); });
        added.forEach(function (node) { node.remove(); }); added = [];
        rows.clear(); status = null; autoTried = false;
        style?.remove(); style = null;
    }
    window.__univerGpaV1 = {apply:apply, release:release};
})();
