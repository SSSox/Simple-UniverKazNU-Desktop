/* GPA calculator (/my/calculatorgpa/): fill the rows from the current attestation, a 0–100 score that picks the letter
   from the page's own scale, each row's share and a «Remove» button, the credits behind the total, and the scale folded.
   The total is always the site's own calculateGPA: values are set on its inputs and a change event makes it count.
   Nothing is kept; release() removes what was added and leaves the student's entries. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerGpaV1) return;
    var common = window.__univerCommonV1, clean = common.clean;
    var language = 'ru', style = null, added = [], folded = null, rows = new Map(), wired = null, reading = null, own = false, status = null;
    function words() {
        return language === 'en' ? {fill:'Fill in from attestation', reading:'Reading the attestation…', score:'Score', scoreLabel:'Score 0–100 for ', remove:'Remove', removeLabel:'Remove the row: ',
            scale:'Grading scale', share:'share', noCredits:'Not counted: enter the credits', noGrade:'Not counted: choose a grade or enter a score', siteSkipsF:'The site’s calculator does not count F (0)',
            notListed:' is not in the site’s list: the row is not counted', badScore:'A score is a whole number from 0 to 100', unfinished:'No final grade yet', waiting:function (n) { return ' ' + n + (n === 1 ? ' has' : ' have') + ' no final grade yet: choose a letter or enter a score.'; },
            filled:function (n) { return 'Filled in ' + n + (n === 1 ? ' course' : ' courses') + ' from the current attestation. Change any grade to see what happens.'; },
            left:function (n, m) { return ' ' + n + ' did not fit: the calculator has ' + m + ' rows.'; },
            none:'The current attestation lists no courses.', signedOut:'Could not read the attestation: sign in on the site again.', failed:'Could not read the attestation. Try again later.',
            credits:function (n, c) { return 'of ' + shown(c) + (c === 1 ? ' credit' : ' credits'); }} :
            language === 'kz' ? {fill:'Аттестациядан толтыру', reading:'Аттестация оқылып жатыр…', score:'Балл', scoreLabel:'0–100 балл: ', remove:'Алып тастау', removeLabel:'Жолды алып тастау: ',
            scale:'Бағалау шкаласы', share:'үлесі', noCredits:'Есептелмейді: кредитті көрсетіңіз', noGrade:'Есептелмейді: бағаны таңдаңыз немесе балл енгізіңіз', siteSkipsF:'Сайт калькуляторы F (0) бағасын есептемейді',
            notListed:' сайт тізімінде жоқ: жол есептелмейді', badScore:'Балл — 0-ден 100-ге дейінгі бүтін сан', unfinished:'Қорытынды баға әлі жоқ', waiting:function (n) { return ' ' + n + ' пәннің қорытынды бағасы әлі жоқ: әріпті таңдаңыз немесе балл енгізіңіз.'; },
            filled:function (n) { return 'Ағымдағы аттестациядан ' + n + ' пән толтырылды. Не болатынын көру үшін кез келген бағаны өзгертіңіз.'; },
            left:function (n, m) { return ' ' + n + ' пән сыймады: калькуляторда ' + m + ' жол бар.'; },
            none:'Ағымдағы аттестацияда пән жоқ.', signedOut:'Аттестация оқылмады: сайтқа қайта кіріңіз.', failed:'Аттестация оқылмады. Кейінірек қайталаңыз.',
            credits:function (n, c) { return shown(c) + ' кредиттен'; }} :
            {fill:'Заполнить из аттестации', reading:'Читаю аттестацию…', score:'Балл', scoreLabel:'Балл 0–100: ', remove:'Убрать', removeLabel:'Убрать строку: ',
            scale:'Шкала оценок', share:'вклад', noCredits:'Не считается: укажите кредиты', noGrade:'Не считается: выберите оценку или введите балл', siteSkipsF:'Калькулятор сайта не считает F (0)',
            notListed:' нет в списке сайта: строка не считается', badScore:'Балл — целое число от 0 до 100', unfinished:'Итоговой оценки ещё нет', waiting:function (n) { return ' Итоговой оценки ещё нет у ' + n + ' ' + plural(n, 'дисциплины', 'дисциплин', 'дисциплин') + ': выберите букву или введите балл.'; },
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
    function fromScore(record) {
        var found = scoreOf(record); record.unfinished = false;
        if (found.empty || found.bad) { record.missing = ''; return; }
        var index = optionFor(record.select, found.scale.weight);
        record.missing = index < 0 ? found.scale.letter + ' (' + shown(found.scale.weight) + ')' : '';
        var target = index < 0 ? 0 : index;
        if (record.select.selectedIndex !== target) set(record.select, target);
    }
    function filledRow(record) { return record.name.value.trim() !== '' || record.credit.value.trim() !== '' || record.select.selectedIndex > 0 || record.score.value.trim() !== ''; }
    // Each row's note and the credits behind the site's total; the counting rule is the site's (credits > 0, weight > 0).
    function refresh() {
        if (!wired) return;
        var w = words(), credits = 0, counted = 0;
        rows.forEach(function (record) {
            var c = number(record.credit.value), g = weight(record.select), found = scoreOf(record), note = '', state = '';
            if (filledRow(record)) {
                if (found.bad) { note = w.badScore; state = 'off'; }
                else if (record.missing) { note = record.missing + w.notListed; state = 'off'; }
                else if (!(c > 0)) { note = w.noCredits; state = 'off'; }
                else if (record.unfinished && record.select.selectedIndex <= 0) { note = w.unfinished; state = 'wait'; }
                else if (!(g >= 0)) { note = w.noGrade; state = 'off'; }
                else if (g === 0) { note = w.siteSkipsF; state = 'off'; }
                else { note = (letterOf(record.select) ? letterOf(record.select) + ' · ' : '') + w.share + ' ' + shown(g) + ' × ' + shown(c) + ' = ' + shown(g * c); state = 'on'; credits += c; counted++; }
            }
            write(record.note, note);
            if (record.note.dataset.state !== state) record.note.dataset.state = state;
            record.remove.hidden = !filledRow(record);
            var label = w.removeLabel + (record.name.value.trim() || (rows.size > 1 ? '#' + (Array.from(rows.keys()).indexOf(record.row) + 1) : ''));
            if (record.remove.getAttribute('aria-label') !== label) record.remove.setAttribute('aria-label', label);
            var scoreLabel = w.scoreLabel + (record.name.value.trim() || '');
            if (record.score.getAttribute('aria-label') !== scoreLabel) record.score.setAttribute('aria-label', scoreLabel);
        });
        var text = counted ? w.credits(counted, Math.round(credits * 100) / 100) : '';
        write(wired.credits, text); wired.credits.hidden = !text;
    }
    // «Remove» takes the row's values out and moves the rows below up, so the empty one ends last.
    function ordered() { return wired ? siteRows(wired.table).map(function (row) { return rows.get(row); }).filter(Boolean) : Array.from(rows.values()); }
    function removeRow(record) {
        var list = ordered(), at = list.indexOf(record);
        for (var i = at; i < list.length; i++) {
            var next = list[i + 1], row = list[i];
            row.name.value = next ? next.name.value : ''; row.credit.value = next ? next.credit.value : ''; row.score.value = next ? next.score.value : '';
            row.select.selectedIndex = next ? next.select.selectedIndex : 0; row.unfinished = next ? next.unfinished : false; row.missing = next ? next.missing : '';
        }
        set(list[0].credit, list[0].credit.value);
        refresh();
        // The focus stays where the removed row was, or moves to the last row left, never to a hidden button.
        var stay = filledRow(record) ? record : list.filter(filledRow).pop();
        (stay ? stay.remove : list[0].name).focus({preventScroll:true});
    }
    function wireRow(row, scale) {
        var record = rows.get(row);
        if (record && record.score.isConnected) { record.scale = scale; return; }
        var cells = row.cells, w = words();
        record = {row:row, name:cells[0].querySelector('input[type=text],input:not([type])'), credit:row.querySelector('.credit-input'), select:row.querySelector('.mark-select'), scale:scale, unfinished:false, missing:''};
        if (!record.name) record.name = cells[0].querySelector('input') || create('input', '');
        var extra = create('div', 'univer-app-gpa-extra');
        record.score = create('input', 'univer-app-gpa-score'); record.score.type = 'number'; record.score.min = '0'; record.score.max = '100'; record.score.step = '1'; record.score.inputMode = 'numeric'; record.score.placeholder = w.score;
        record.note = create('span', 'univer-app-gpa-note'); record.note.setAttribute('aria-live', 'polite');
        record.remove = create('button', 'univer-app-gpa-remove', w.remove); record.remove.type = 'button'; record.remove.hidden = true;
        record.score.addEventListener('input', function () { fromScore(record); refresh(); });
        record.remove.addEventListener('click', function () { removeRow(record); });
        extra.append(record.score, record.note, record.remove); cells[2].appendChild(extra); added.push(extra);
        rows.set(row, record);
    }
    // The current attestation (GET, no redirect): course, credits, and the letter only when the course has a final mark.
    function attestation(html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (doc.querySelector('#login_frm')) return {signedOut:true};
        var kinds = [['name', /дисципл|пән|discipline|course/i], ['credit', /^(кред|credit)/i], ['letter', /^(букв|әріп|letter)/i], ['gpa', /^gpa\b/i], ['exam', /^(па|экз|қб|емт|итог|final|exam)/i]];
        var result = null;
        doc.querySelectorAll('table').forEach(function (table) {
            if (result || table.querySelector('table')) return;
            var all = Array.from(table.rows), head = all.find(function (r) { return r.cells.length > 2 && Array.from(r.cells).every(function (c) { return c.tagName === 'TH'; }); });
            if (!head) return;
            var at = {}; Array.from(head.cells).forEach(function (cell, i) { var label = clean(cell), found = kinds.find(function (k) { return at[k[0]] === undefined && k[1].test(label); }); if (found) at[found[0]] = i; });
            if (at.name === undefined || at.credit === undefined || at.letter === undefined) return;
            result = all.slice(all.indexOf(head) + 1).filter(function (r) { return r.cells.length === head.cells.length; }).map(function (r) {
                var exam = at.exam === undefined ? '' : clean(r.cells[at.exam]).replace(/\*/g, '');
                return {name:clean(r.cells[at.name]), credit:number(clean(r.cells[at.credit])), letter:clean(r.cells[at.letter]), gpa:at.gpa === undefined ? NaN : number(clean(r.cells[at.gpa])), open:at.exam !== undefined && !(number(exam) > 0)};
            }).filter(function (c) { return c.name && c.credit > 0; });
        });
        return {courses:result || []};
    }
    function fill(courses, scale) {
        var list = ordered(), byLetter = new Map(scale.map(function (s) { return [letterKey(s.letter), s.weight]; }));
        list.forEach(function (record, i) {
            var course = courses[i];
            record.name.value = course ? course.name : ''; record.credit.value = course ? String(course.credit) : ''; record.score.value = ''; record.missing = '';
            var letter = course ? letterKey(course.letter) : '', value = byLetter.has(letter) ? byLetter.get(letter) : course ? course.gpa : NaN;
            // A mid-term F only says the exam is not in yet: the row waits for the student's letter.
            record.unfinished = !!course && course.open && /^FX?$/.test(letter);
            var index = !course || record.unfinished || !isFinite(value) ? 0 : optionFor(record.select, value);
            if (course && index < 0 && !record.unfinished) record.missing = course.letter + (isFinite(value) ? ' (' + shown(value) + ')' : '');
            record.select.selectedIndex = Math.max(0, index);
        });
        set(list[0].credit, list[0].credit.value);
        refresh();
        return {left:Math.max(0, courses.length - list.length), waiting:list.filter(function (r) { return r.unfinished; }).length};
    }
    async function read(button, scale) {
        if (reading) return;
        var w = words(), abort = new AbortController(), timer = setTimeout(function () { abort.abort(); }, 15000);
        reading = abort; button.setAttribute('aria-busy', 'true'); write(status, w.reading); status.dataset.state = '';
        var said = '', state = 'error';
        try {
            var response = await fetch('/student/attestation/', {credentials:'same-origin', cache:'no-store', redirect:'error', signal:abort.signal});
            if (!response.ok) throw new Error('HTTP ' + response.status);
            var html = await response.text();
            if (reading !== abort) return;
            var found = attestation(html); w = words();
            if (found.signedOut) said = w.signedOut;
            else if (!found.courses.length) said = w.none;
            else { var put = fill(found.courses, scale); said = w.filled(found.courses.length - put.left) + (put.waiting ? w.waiting(put.waiting) : '') + (put.left ? w.left(put.left, rows.size) : ''); state = 'done'; }
        } catch (error) { if (reading !== abort) return; said = words().failed; }
        finally { clearTimeout(timer); if (reading === abort) { reading = null; button.removeAttribute('aria-busy'); } }
        if (status && status.isConnected) { write(status, said); status.dataset.state = state; }
    }
    function css() {
        var P = ':root:root:root.univer-mobile #l4';
        // The course name gets the widest column: the grade cell's score, note and button wrap under the list instead.
        return '@media (min-width:720px){' + P + ' #gpa-table tr.univer-app-card-row>td:first-child{width:40%!important}' + P + ' #gpa-table tr.univer-app-card-row>td:nth-child(2){width:16%!important}}' +
            P + ' .univer-app-gpa-tools{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:8px 12px!important;margin:0 0 12px!important}' +
            P + ' .univer-app-gpa-fill,' + P + ' .univer-app-gpa-scale-toggle{display:inline-flex!important;align-items:center!important;gap:6px!important;box-sizing:border-box!important;width:auto!important;min-height:var(--u-control,40px)!important;margin:0!important;padding:6px 14px!important;border:1px solid var(--u-brand-line)!important;border-radius:10px!important;background:var(--u-surface)!important;color:var(--u-brand)!important;font:inherit!important;font-weight:600!important;cursor:pointer!important}' +
            P + ' .univer-app-gpa-fill[aria-busy=true]{opacity:.7!important;cursor:progress!important}' +
            P + ' .univer-app-gpa-status{color:var(--u-muted)!important;font-size:var(--u-fs-meta,13px)!important}' + P + ' .univer-app-gpa-status[data-state=error]{color:var(--u-danger)!important}' +
            P + ' .univer-app-gpa-extra{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:6px 10px!important;margin-top:6px!important}' +
            P + ' .univer-app-gpa-score{box-sizing:border-box!important;width:88px!important;min-height:32px!important;margin:0!important;padding:4px 8px!important;border:1px solid var(--u-line-strong)!important;border-radius:8px!important;background:var(--u-surface)!important;color:var(--u-ink)!important;font:inherit!important}' +
            P + ' .univer-app-gpa-note{order:3!important;flex:1 1 100%!important;color:var(--u-muted)!important;font-size:var(--u-fs-meta,13px)!important;font-variant-numeric:tabular-nums!important}' +
            P + ' .univer-app-gpa-note[data-state=on]{color:var(--u-ink)!important}' + P + ' .univer-app-gpa-note[data-state=off]{color:var(--u-danger)!important}' +
            P + ' .univer-app-gpa-remove{min-height:32px!important;margin:0 0 0 auto!important;padding:2px 10px!important;border:1px solid var(--u-line)!important;border-radius:8px!important;background:transparent!important;color:var(--u-muted)!important;font:inherit!important;font-size:var(--u-fs-meta,13px)!important;cursor:pointer!important}' +
            P + ' .univer-app-gpa-note:empty,' + P + ' .univer-app-gpa-remove[hidden],' + P + ' .univer-app-gpa-credits[hidden],' + P + ' table[data-univer-gpa-folded]{display:none!important}' +
            P + ' .univer-app-gpa-credits{color:var(--u-muted)!important;font-size:var(--u-fs-body,15px)!important;font-weight:500!important}' +
            P + ' .univer-app-gpa-scale-toggle{margin:12px 0!important}' + P + ' .univer-app-gpa-scale-toggle::after{content:""!important;width:8px!important;height:8px!important;border:solid currentColor!important;border-width:0 2px 2px 0!important;transform:rotate(45deg) translateY(-2px)!important;transition:transform .15s!important}' +
            P + ' .univer-app-gpa-scale-toggle[aria-expanded=true]::after{transform:rotate(-135deg) translate(-2px,0)!important}' +
            '@media (hover:hover){' + P + ' :is(.univer-app-gpa-fill,.univer-app-gpa-scale-toggle):hover{border-color:var(--u-brand)!important;background:var(--u-brand-soft)!important}' + P + ' .univer-app-gpa-remove:hover{color:var(--u-danger)!important;border-color:var(--u-danger)!important}}';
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
            if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired.tools.remove(); wired.credits.remove(); }
            var tools = create('div', 'univer-app-gpa-tools'), fillButton = create('button', 'univer-app-gpa-fill', w.fill);
            fillButton.type = 'button'; status = create('span', 'univer-app-gpa-status'); status.setAttribute('role', 'status');
            fillButton.addEventListener('click', function (event) { if (event.isTrusted && rows.size) read(fillButton, readScale()?.list || []); });
            tools.append(fillButton, status); table.before(tools); added.push(tools);
            var credits = create('span', 'univer-app-gpa-credits'); credits.hidden = true; result.after(credits); added.push(credits);
            var changed = function (event) {
                var record = rows.get(event.target.closest('tr'));
                if (record && !own && event.target === record.select) { record.unfinished = false; record.missing = ''; var found = scoreOf(record); if (found.scale && !(Math.abs(found.scale.weight - weight(record.select)) < 0.005)) record.score.value = ''; }
                setTimeout(refresh, 0);
            };
            table.addEventListener('change', changed); table.addEventListener('input', changed);
            wired = {table:table, tools:tools, fill:fillButton, credits:credits, changed:changed};
        }
        if (wired.fill.hidden !== !scale) wired.fill.hidden = !scale;
        rows.forEach(function (record) { if (record.score.hidden !== !scale) record.score.hidden = !scale; });
        write(wired.fill, w.fill);
        if (scale && (!folded || folded.table !== scale.table || !folded.button.isConnected)) {
            var toggle = create('button', 'univer-app-gpa-scale-toggle', w.scale); toggle.type = 'button'; toggle.setAttribute('aria-expanded', 'false');
            toggle.addEventListener('click', function () { var open = folded.table.hasAttribute('data-univer-gpa-folded'); if (open) folded.table.removeAttribute('data-univer-gpa-folded'); else folded.table.setAttribute('data-univer-gpa-folded', ''); toggle.setAttribute('aria-expanded', String(open)); });
            scale.table.setAttribute('data-univer-gpa-folded', ''); scale.table.before(toggle); added.push(toggle);
            folded = {table:scale.table, button:toggle};
        }
        if (folded) write(folded.button, w.scale);
        rows.forEach(function (record) { if (record.score.placeholder !== w.score) record.score.placeholder = w.score; write(record.remove, w.remove); });
        refresh();
    }
    function release() {
        if (reading) { reading.abort(); reading = null; }
        if (wired) { wired.table.removeEventListener('change', wired.changed); wired.table.removeEventListener('input', wired.changed); wired = null; }
        if (folded) { folded.table.removeAttribute('data-univer-gpa-folded'); folded = null; }
        added.forEach(function (node) { node.remove(); }); added = [];
        rows.clear(); status = null;
        style?.remove(); style = null;
    }
    window.__univerGpaV1 = {apply:apply, release:release};
})();
