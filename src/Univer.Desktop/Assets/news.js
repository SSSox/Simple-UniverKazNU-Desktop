/* News filters belong to the whole result list; source rows and site handlers stay intact. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerNewsV1) return;
    var common = window.__univerCommonV1, setText = common.setText;
    var key = 'univer.desktop.news-filter.v1', countKey = 'univer.desktop.news-page-count.v1', MAX_CACHED_PAGES = 60, state = null, language = 'ru', timer = null;
    var folds = new Map(), foldSources = new WeakMap(), expanded = new WeakMap(), foldObserver = null, foldTimer = null, foldSequence = 0;
    var filter = {query:'', from:'', to:'', important:false, page:1};
    try {
        var saved = JSON.parse(sessionStorage.getItem(key));
        if (saved && typeof saved.query === 'string' && saved.query.length <= 300 &&
            [saved.from, saved.to].every(v => typeof v === 'string' && (!v || /^\d{4}-\d{2}-\d{2}$/.test(v))))
            filter = {query:saved.query, from:saved.from, to:saved.to, important:saved.important === true, page:Math.max(1, Math.min(1000, +saved.page || 1))};
    } catch (_) { /* Storage may be unavailable; filtering still works in this document. */ }
    function text() {
        return language === 'en' ? {period:'Period', anyDate:'Any date', week:'Past week', month:'Past month', half:'Past 6 months', search:'Search news…', from:'From', to:'To', important:'Important only', shown:'Shown', of:'of', all:'Search all pages', reset:'Reset', searching:'Searching…', page:'Page', go:'Go', previous:'Previous page', next:'Next page', none:'No news match these filters', failed:'Search is incomplete. Retry to check the remaining pages.', retry:'Continue search', invalid:'The start date must not be after the end date.'} :
            language === 'kz' ? {period:'Кезең', anyDate:'Кез келген күн', week:'Соңғы апта', month:'Соңғы ай', half:'Соңғы 6 ай', search:'Жаңалықтарды іздеу…', from:'Бастап', to:'Дейін', important:'Тек маңызды', shown:'Көрсетілді', of:'/', all:'Барлық беттерден іздеу', reset:'Тазалау', searching:'Іздеу…', page:'Бет', go:'Өту', previous:'Алдыңғы бет', next:'Келесі бет', none:'Бұл сүзгілерге сәйкес жаңалықтар жоқ', failed:'Іздеу аяқталмады. Қалған беттерді тексеру үшін қайталаңыз.', retry:'Іздеуді жалғастыру', invalid:'Басталу күні аяқталу күнінен кейін болмауы керек.'} :
            {period:'Период', anyDate:'Любая дата', week:'За неделю', month:'За месяц', half:'За полгода', search:'Поиск по новостям…', from:'С', to:'По', important:'Только важные', shown:'Показано', of:'из', all:'Искать на всех страницах', reset:'Сбросить', searching:'Поиск…', page:'Страница', go:'Перейти', previous:'Предыдущая страница', next:'Следующая страница', none:'По этим условиям новостей нет', failed:'Поиск не завершён. Повторите, чтобы проверить остальные страницы.', retry:'Продолжить поиск', invalid:'Дата «С» должна быть не позже даты «По».'};
    }
    function clean(node) {
        // Search and signatures use the complete article, excluding our disclosure control.
        if (node?.matches?.('tr.news')) return Array.from(node.cells).map(cell => clean(cell.querySelector(':scope > .univer-app-news-body') || cell)).join(' ');
        return (node?.textContent || '').replace(/\s+/g, ' ').trim();
    }
    function foldText() {
        return language === 'en' ? {expand:'Show the full article', collapse:'Collapse'} :
            language === 'kz' ? {expand:'Толық көрсету', collapse:'Жасыру'} : {expand:'Показать полностью', collapse:'Свернуть'};
    }
    // Reads first, writes after: a batch of rows costs one layout, not one per row.
    function measureFold(record) {
        var width = record.body.getBoundingClientRect().width; // Hidden search/source pages have no useful geometry.
        return width ? record.body.scrollHeight > 280 : null;
    }
    function paintFold(record, long) {
        if (long === null) return;
        var open = record.closing || expanded.get(record.source) === true;
        var collapsed = String(long && !open);
        if (record.body.getAttribute('data-collapsed') !== collapsed) record.body.setAttribute('data-collapsed',collapsed);
        if (record.button.hidden === long) record.button.hidden = !long;
        var value = String(!long || open);
        if (record.button.getAttribute('aria-expanded') !== value) { record.button.setAttribute('aria-expanded',value); scheduleDock(true); }
        setText(record.button,long ? (open ? foldText().collapse : foldText().expand) : '');
    }
    function updateFold(record) { paintFold(record, measureFold(record)); }
    // An open article's «Свернуть» rides the window's bottom edge (CSS position:sticky) while the article's end is below the
    // screen. Riding, it fills the card's row up to the assistant's button (with the round «Наверх» above it) or, without
    // the assistant, up to «Наверх» while that shows, and the article fades into the card above it; standing in its own
    // place it takes the whole row. The mark is a data attribute, outside the adapter observer's filter; the row's sizes
    // are style properties written inside quiet(). All reads first, then all writes.
    var DOCK = 'data-univer-docked', DOCK_OPEN = '#l4 .univer-app-news button.univer-app-news-toggle[aria-expanded="true"]:not([hidden])';
    var DOCK_GAP = 12, DOCK_MIN = 160, DOCK_FOLLOW = 600, dockFrame = 0, dockUntil = 0;
    function rides(button) {
        var body = button.previousElementSibling;
        if (!body || !button.getClientRects().length) return false;
        return body.getBoundingClientRect().bottom > button.getBoundingClientRect().top + 1;
    }
    function dockFit(button) {
        var parent = button.parentElement, card = (button.closest('tr.news') || parent).getBoundingClientRect();
        var box = parent.getBoundingClientRect(), style = getComputedStyle(parent);
        var left = box.left + (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.paddingLeft) || 0);
        var right = box.right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0);
        var chat = document.getElementById('kc-launch'), near = null, room = 0;
        if (chat && chat.getClientRects().length && getComputedStyle(chat).visibility !== 'hidden') near = chat.getBoundingClientRect();
        if (!near || !(near.width > 0)) {
            var top = document.getElementById('univer-app-top'), arrow = top && top.shadowRoot && top.shadowRoot.querySelector('button.top.on');
            near = arrow ? arrow.getBoundingClientRect() : null;
        }
        if (near && near.width > 0 && near.left < right) room = Math.ceil(right - near.left + DOCK_GAP);
        return {room:Math.max(0, Math.min(room, right - left - DOCK_MIN)), left:Math.max(0, Math.round(left - card.left)), right:Math.max(0, Math.round(card.right - right))};
    }
    function dock() {
        dockFrame = 0;
        if (!document.defaultView) return;
        var on = !!state && document.documentElement.classList.contains('univer-mobile');
        var open = on ? Array.from(document.querySelectorAll(DOCK_OPEN)) : [];
        var stale = Array.from(document.querySelectorAll('button.univer-app-news-toggle[' + DOCK + ']')).filter(button => open.indexOf(button) < 0);
        var states = open.map(button => { var riding = rides(button); return {riding, fit:riding ? dockFit(button) : null}; });
        var write = () => {
            stale.forEach(button => { button.removeAttribute(DOCK); ['room','left','right'].forEach(name => button.style.removeProperty('--u-dock-' + name)); });
            open.forEach((button, i) => {
                var state = states[i], value = String(state.riding);
                if (state.fit) Object.keys(state.fit).forEach(name => {
                    var px = state.fit[name] + 'px';
                    if (button.style.getPropertyValue('--u-dock-' + name) !== px) button.style.setProperty('--u-dock-' + name, px);
                });
                if (button.getAttribute(DOCK) !== value) button.setAttribute(DOCK, value);
            });
        };
        var mobile = window.__univerMobileV1;
        if (mobile && mobile.quiet) mobile.quiet(write); else write();
        if (Date.now() < dockUntil) dockFrame = (window.requestAnimationFrame || setTimeout)(dock);
    }
    function scheduleDock(follow) {
        if (follow === true) dockUntil = Math.max(dockUntil, Date.now() + DOCK_FOLLOW);
        if (!dockFrame) dockFrame = (window.requestAnimationFrame || setTimeout)(dock);
    }
    function dockScroll() { scheduleDock(false); }
    function dockFollow() { scheduleDock(true); }
    function unfold(record) {
        window.__univerMotionUI?.stop(record.body);
        foldObserver?.unobserve(record.body); record.button.remove();
        if (record.body.parentNode) record.body.replaceWith(...record.body.childNodes);
    }
    function refreshFolds() {
        if (!state) return;
        folds.forEach((record,row) => {
            if (!record.body.isConnected || (!state.table.contains(row) && !state.results.contains(row))) { unfold(record); folds.delete(row); }
        });
        var batch = [];
        [state.table,state.results].forEach(root => root.querySelectorAll('tr.news').forEach(row => {
            var record = folds.get(row), cell = row.cells[1]; if (!cell) return;
            if (!record) {
                var body = document.createElement('div'); body.className = 'univer-app-news-body'; body.id = 'univer-news-body-' + (++foldSequence);
                body.append(...cell.childNodes);
                var button = document.createElement('button'); button.type = 'button'; button.className = 'univer-app-news-toggle'; button.hidden = true;
                button.setAttribute('aria-controls',body.id); cell.append(body,button);
                record = {body,button,row,source:foldSources.get(row) || row}; folds.set(row,record);
                button.addEventListener('click',event => {
                    event.stopPropagation(); var wasOpen = expanded.get(record.source) === true;
                    var motion = window.__univerMotionUI;
                    expanded.set(record.source,!wasOpen);
                    if (wasOpen) {
                        // Keep the preview cap and its padding change out of layout until the fold reaches the target.
                        var finish = function () { record.closing = false; updateFold(record); };
                        var preview = event.detail > 0 && parseFloat(getComputedStyle(body).getPropertyValue('--u-news-preview'));
                        if (preview && motion?.shut) {
                            record.closing = true;
                            if (motion.shut(body, preview, function () { if (record.closing) finish(); }, {follow:row})) return;
                        } else { motion?.stop(body); finish(); }
                        if (row.getBoundingClientRect().top < 80) row.scrollIntoView?.({block:'start', behavior:'auto'});
                    } else {
                        var before = body.getBoundingClientRect().height;
                        record.closing = false; motion?.stop(body); updateFold(record);
                        if (event.detail > 0) motion?.resize(body, before);
                    }
                });
                // A keyboard user reaching a link below the preview gets the full article before continuing.
                body.addEventListener('focusin',() => { record.closing = false; window.__univerMotionUI?.stop(body); expanded.set(record.source,true); updateFold(record); });
                body.addEventListener('load',scheduleFolds,true);
                foldObserver?.observe(body);
            }
            batch.push(record);
        }));
        var longs = batch.map(measureFold);
        batch.forEach((record,i) => paintFold(record,longs[i]));
    }
    function scheduleFolds() {
        if (!state || foldTimer !== null) return;
        foldTimer = setTimeout(() => { foldTimer = null; refreshFolds(); },0);
    }
    function fold(value) { return value.toLocaleLowerCase().replace(/ё/g, 'е'); }
    function pageNumber() { return +(location.pathname.match(/^\/news\/student\/(\d+)/)?.[1] || 1); }
    function href(page) { return page > 1 ? '/news/student/' + page : '/news/student'; }
    function active() { return !!(filter.query.trim() || filter.from || filter.to || filter.important); }
    function valid() { return !(filter.from && filter.to && filter.from > filter.to); }
    function date(row) {
        var box = row.cells[0]?.querySelector('.date'), day = +clean(box?.querySelector('.day'));
        var parts = clean(box).match(/(\d{1,2})\.(\d{4})\s*$/);
        return day && parts ? parts[2] + '-' + parts[1].padStart(2, '0') + '-' + String(day).padStart(2, '0') : '';
    }
    function matchesEntry(entry) {
        var q = filter.query.trim();
        return (!filter.from || (entry.date && entry.date >= filter.from)) && (!filter.to || (entry.date && entry.date <= filter.to)) &&
            (!filter.important || entry.important) &&
            (!q || fold(q).split(/\s+/).every(word => entry.text.includes(word)));
    }
    function matches(row) {
        return matchesEntry({date:date(row), important:/важное|маңызды|important/i.test(clean(row.cells[0])), text:fold(clean(row))});
    }
    function save() { try { if (active()) sessionStorage.setItem(key, JSON.stringify(filter)); else sessionStorage.removeItem(key); } catch (_) {} }
    function hasNext(doc, page) {
        return Array.from(doc.querySelectorAll('td.tb a[href]')).some(a => {
            var match = new URL(a.href, location.href).pathname.match(/^\/(?:my\/news|news\/student)\/(\d+)\/?$/);
            return match && +match[1] > page;
        });
    }
    // Fetched HTML is inert. Only passive, sanitized copies are inserted into the result list.
    function safeRow(row) {
        var clone = row.cloneNode(true);
        clone.querySelectorAll('.univer-app-news-toggle').forEach(n => n.remove());
        clone.querySelectorAll('.univer-app-news-body').forEach(n => n.replaceWith(...n.childNodes));
        clone.querySelectorAll('script,style,iframe,frame,object,embed,form,input,button,svg,math,link,meta').forEach(n => n.remove());
        [clone, ...clone.querySelectorAll('*')].forEach(node => {
            if (!/^(TR|TD|TH|DIV|P|SPAN|A|IMG|BR|B|STRONG|I|EM|U|S|SUB|SUP|UL|OL|LI|TABLE|TBODY|THEAD|TFOOT|H[1-6]|BLOCKQUOTE|HR|PRE|CODE)$/.test(node.tagName)) { node.replaceWith(...node.childNodes); return; }
            Array.from(node.attributes).forEach(attribute => {
                if (!/^(class|colspan|rowspan|alt|title|href|src)$/.test(attribute.name)) node.removeAttribute(attribute.name);
            });
            ['href', 'src'].forEach(name => {
                if (!node.hasAttribute(name)) return;
                try {
                    var url = new URL(node.getAttribute(name), location.origin);
                    if (url.protocol !== 'https:' || url.username || url.password || (name === 'src' && url.origin !== location.origin)) node.removeAttribute(name);
                    else node.setAttribute(name, url.href);
                } catch (_) { node.removeAttribute(name); }
            });
        });
        clone.hidden = false;
        return clone;
    }
    // Lightweight passive tree for cached pages: drops the parsed Document and live <tr> nodes immediately.
    function packNode(node) {
        if (node.nodeType === 3) return node.nodeValue || '';
        if (node.nodeType !== 1) return null;
        var item = {t:node.tagName.toLowerCase()};
        if (node.attributes.length) {
            item.a = [];
            for (var i = 0; i < node.attributes.length; i++) item.a.push([node.attributes[i].name, node.attributes[i].value]);
        }
        if (node.childNodes.length) {
            item.c = [];
            for (var j = 0; j < node.childNodes.length; j++) {
                var child = packNode(node.childNodes[j]);
                if (child !== null) item.c.push(child);
            }
        }
        return item;
    }
    function buildNode(spec) {
        if (typeof spec === 'string') return document.createTextNode(spec);
        var node = document.createElement(spec.t);
        if (spec.a) spec.a.forEach(pair => node.setAttribute(pair[0], pair[1]));
        if (spec.c) spec.c.forEach(child => node.appendChild(buildNode(child)));
        return node;
    }
    function packRow(row) {
        return {date:date(row), important:/важное|маңызды|important/i.test(clean(row.cells[0])), text:fold(clean(row)), hidden:!!row.hidden, tree:packNode(safeRow(row))};
    }
    function liveRow(row) {
        return {live:row, date:date(row), important:/важное|маңызды|important/i.test(clean(row.cells[0])), text:fold(clean(row))};
    }
    function hasMatch(items) {
        return active() && valid() && items.some(entry => !entry.hidden && matchesEntry(entry));
    }
    function pruneCache(record) {
        if (record.pages.size <= MAX_CACHED_PAGES) return;
        var current = pageNumber();
        for (var k of record.pages.keys()) {
            if (record.pages.size <= MAX_CACHED_PAGES) break;
            if (k === current || hasMatch(record.pages.get(k))) continue;
            record.pages.delete(k); record.more.delete(k);
        }
    }
    function cachePage(record, p, items, more) {
        record.pages.delete(p); record.pages.set(p, items);
        if (more !== undefined) { record.more.delete(p); record.more.set(p, more); }
        pruneCache(record);
    }
    function pager(current, count, filtered, exact) {
        var nav = document.createElement('nav'), t = text(); nav.className = 'univer-app-news-pager'; nav.setAttribute('aria-label', t.page);
        if (count <= 1) nav.hidden = true;
        var add = function (p) {
            var a = document.createElement('a'); a.textContent = String(p); a.href = filtered ? '#news-results-' + p : href(p);
            if (p === current) { a.setAttribute('aria-current', 'page'); a.className = 'univer-app-news-current'; }
            if (filtered) a.addEventListener('click', e => { e.preventDefault(); filter.page = p; save(); render(); state.bar.scrollIntoView?.({block:'start'}); });
            nav.appendChild(a);
        };
        // One step back and forward around the numbers: the long feed can be paged through without typing a number.
        var step = function (p, label, cls) {
            var reachable = p >= 1 && (!exact || p <= count), a = document.createElement(reachable ? 'a' : 'span');
            a.className = 'univer-app-news-step ' + cls; a.setAttribute('aria-label', label); a.title = label;
            if (!reachable) { a.setAttribute('aria-disabled', 'true'); return a; }
            a.href = filtered ? '#news-results-' + p : href(p);
            if (filtered) a.addEventListener('click', e => { e.preventDefault(); filter.page = p; save(); render(); state.bar.scrollIntoView?.({block:'start'}); });
            return a;
        };
        nav.appendChild(step(current - 1, t.previous, 'univer-app-news-previous'));
        var pages = new Set([1, count]);
        for (var first = 1; first <= Math.min(5, count); first++) pages.add(first);
        for (var p = Math.max(1, current - 2); p <= Math.min(count, current + 2); p++) pages.add(p);
        var previous = 0;
        Array.from(pages).sort((a,b) => a-b).forEach(p => {
            if (previous && p > previous + 1) { var gap = document.createElement('span'); gap.className = 'univer-app-news-gap'; gap.textContent = '…'; nav.appendChild(gap); }
            add(p); previous = p;
        });
        // An unconfirmed count may still grow, so the step forward stays while the site reports a following page.
        nav.appendChild(step(current < count || !exact ? current + 1 : 0, t.next, 'univer-app-news-next'));
        var form = document.createElement('form'); form.className = 'univer-app-news-jump';
        var caption = document.createElement('span'); caption.className = 'univer-app-news-jump-label'; caption.textContent = t.page;
        var number = document.createElement('input'); number.type = 'number'; number.min = '1'; if (exact) number.max = String(count); number.value = String(current); number.setAttribute('aria-label', t.page);
        var go = document.createElement('button'); go.type = 'submit'; go.textContent = t.go;
        form.append(caption, number, go); nav.appendChild(form);
        // A few pages are reached by their numbers; the field only helps in a long feed.
        form.hidden = exact && count <= 7;
        form.addEventListener('submit', e => {
            e.preventDefault(); var target = Math.min(exact ? count : 4096, Math.max(1, parseInt(number.value, 10) || 1));
            if (filtered) { filter.page = target; save(); render(); } else location.assign(href(target));
        });
        return nav;
    }
    function replacePagers(current, count, filtered, exact = true) {
        var signature = [current, count, filtered, exact, language].join(':');
        if (state.pagerSignature === signature) return;
        // Keyboard focus inside a pager moves to the same place in its rebuilt copy: the current page link or the jump field.
        var focused = document.activeElement, old = focused?.closest?.('.univer-app-news-pager');
        var top = old ? old.classList.contains('univer-app-news-pager-top') : false, part = focused?.closest?.('.univer-app-news-jump') ? (focused.tagName === 'INPUT' ? 'input' : 'button') : 'a[aria-current=page]';
        document.querySelectorAll('.univer-app-news-pager').forEach(n => n.remove());
        state.pagerSignature = signature;
        var upper = pager(current, count, filtered, exact), lower = pager(current, count, filtered, exact);
        upper.classList.add('univer-app-news-pager-top'); state.bar.after(upper); state.anchor.after(lower);
        if (old) (top ? upper : lower).querySelector(part)?.focus?.({preventScroll:true});
    }
    function render() {
        if (!state) return;
        var t = text(), rows = Array.from(state.table.querySelectorAll('tr.news')), shown = 0;
        rows.forEach(row => {
            if (!state.hidden.has(row)) state.hidden.set(row, row.hidden);
            var visible = !state.hidden.get(row) && (!active() || (valid() && matches(row)));
            if (row.hidden === visible) row.hidden = !visible;
            if (visible) shown++;
        });
        state.reset.hidden = !active(); state.line.hidden = !active();
        var from = state.from.value, to = state.to.value, short = v => v.slice(8, 10) + '.' + v.slice(5, 7);
        setText(state.periodName, from || to ? (from ? short(from) : '…') + ' – ' + (to ? short(to) : '…') : t.period);
        state.period.classList.toggle('univer-app-news-period-on', !!(from || to));
        state.all.hidden = !active() || state.running || !state.searched || state.complete || !valid();
        setText(state.all, state.next > 1 ? t.retry : t.all);
        if (!active()) {
            state.table.removeAttribute('data-univer-news-source'); state.results.hidden = true;
            setText(state.counter, t.shown + ' ' + rows.length);
            replacePagers(pageNumber(), state.total || state.known, false, !!state.total);
            refreshFolds();
            return;
        }
        var found = [];
        state.pages.forEach((items, p) => items.forEach((entry, i) => {
            var isHidden = entry.live ? (state.hidden.has(entry.live) ? state.hidden.get(entry.live) : entry.live.hidden) : entry.hidden;
            if (!isHidden && valid() && matchesEntry(entry)) found.push({entry:entry, page:p, index:i});
        }));
        found.sort((a,b) => a.page-b.page || a.index-b.index);
        var count = Math.max(1, Math.ceil(found.length / state.pageSize));
        // A restored page is retained while earlier pages are still being fetched.
        if (!state.running && state.searched) filter.page = Math.min(filter.page, count);
        var current = Math.min(filter.page, count);
        state.table.setAttribute('data-univer-news-source', 'true'); state.results.hidden = false;
        // Progressive search rebuilds the results every fetched page; keyboard focus stays on the same control of the same news.
        var focused = document.activeElement, keep = null, shownRow = focused && state.results.contains(focused) ? focused.closest('tr.news') : null;
        if (shownRow && foldSources.get(shownRow)) keep = {source:foldSources.get(shownRow), index:Array.from(shownRow.querySelectorAll('a,button,summary,[tabindex]')).indexOf(focused)};
        state.results.replaceChildren();
        var status = document.createElement('p'); status.className = 'univer-app-news-status'; status.setAttribute('role', 'status');
        status.textContent = !valid() ? t.invalid : state.running ? t.searching : !state.complete ? t.failed : found.length ? '' : t.none;
        status.hidden = !status.textContent; state.results.appendChild(status);
        var table = document.createElement('table'); table.className = 'univer-app-news'; table.dataset.univerResults = 'true';
        var body = document.createElement('tbody'); table.appendChild(body);
        var slice = found.slice((current-1) * state.pageSize, current * state.pageSize);
        slice.forEach(hit => {
            var source = hit.entry.live || hit.entry;
            var row = hit.entry.live ? safeRow(hit.entry.live) : buildNode(hit.entry.tree);
            foldSources.set(row, source); body.appendChild(row);
            if (keep && keep.source === source) keep.row = row;
        }); state.results.appendChild(table);
        setText(state.counter, t.shown + ' ' + slice.length + ' ' + t.of + ' ' + found.length + (state.running || !state.complete ? '+' : ''));
        replacePagers(current, count, true); save(); refreshFolds();
        if (keep && keep.row && keep.index >= 0) keep.row.querySelectorAll('a,button,summary,[tabindex]')[keep.index]?.focus?.({preventScroll:true});
    }
    function cancel() { clearTimeout(timer); if (state) { state.generation++; state.controller?.abort(); state.running = false; } }
    function changed() {
        cancel(); filter.page = 1;
        filter.query = state.query.value.slice(0,300); filter.from = state.from.value; filter.to = state.to.value; filter.important = state.important.getAttribute('aria-pressed') === 'true';
        state.next = 1; state.complete = pageNumber()===1 && !hasNext(document,1); state.searched=false;
        if (!active()) pruneCache(state);
        save(); render();
        if (active() && valid()) timer = setTimeout(() => search(), 200);
        else if (!active() && !state.total) timer = setTimeout(discoverPages, 400);
    }
    async function readPage(p, record, generation, pack) {
        var controller = new AbortController(); record.controller = controller;
        var timeout = setTimeout(() => controller.abort(), 10000);
        try {
            var response = await fetch(href(p), {credentials:'same-origin', cache:'no-store', redirect:'error', signal:controller.signal});
            var url = new URL(response.url, location.origin);
            if (response.status !== 200 || url.origin !== location.origin || url.pathname.replace(/\/$/,'') !== href(p) || +response.headers?.get('content-length') > 4*1024*1024) throw new Error('Unexpected news response');
            var html = await common.boundedText(response, 4 * 1024 * 1024);
            if (state !== record || record.generation !== generation) throw new Error('Stale news response');
            var doc = new DOMParser().parseFromString(html, 'text/html'), rows = Array.from(doc.querySelectorAll('tr.news'));
            if (doc.querySelector('#login_frm') || (!rows.length && !doc.querySelector('td.tb'))) throw new Error('News unavailable');
            var displayed=Array.from(doc.querySelectorAll('td.tb')).map(cell=>{var copy=cell.cloneNode(true);copy.querySelectorAll('a').forEach(a=>a.remove());return clean(copy);}).join(' ').match(/(?:Страница|Page|Бет)\s*(\d+)/i);
            if (displayed && +displayed[1]!==p) throw new Error('News page was clamped');
            return pack ? {items:rows.map(packRow), more:hasNext(doc,p)} : {count:rows.length, more:hasNext(doc,p)};
        } finally { clearTimeout(timeout); controller.abort(); }
    }
    async function discoverPages() {
        if (!state || active() || state.total || typeof fetch !== 'function') return;
        var record=state, generation=record.generation, low=pageNumber(), high=0, probe=Math.max(5,low*2);
        // The pager shows only a next arrow, so bounded exponential/binary GET probes find the last page; only the count is kept.
        try {
            for (var attempts=0; attempts<24; attempts++) {
                var result=await readPage(probe,record,generation,false);
                if (result.count) {
                    low=probe; record.known=Math.max(record.known,probe);
                    if (!result.more) { high=low; break; }
                } else high=probe-1;
                if (high && high<=low) break;
                if (!high && probe>=4096) return;
                probe=high ? Math.ceil((low+high)/2) : Math.min(4096,probe*2);
                render();
            }
            if (high===low && state===record && record.generation===generation) {
                record.total=low;
                try { sessionStorage.setItem(countKey,JSON.stringify({count:low,time:Date.now()})); } catch (_) {}
                render();
            }
        } catch (_) { /* Keep confirmed links and an unrestricted direct jump when counting is unavailable. */ }
    }
    async function search() {
        cancel(); if (!state || !active() || !valid()) return;
        var record = state, generation = record.generation; record.running = true; render();
        // At most 30 read-only GETs per batch; a failed/limited search is explicitly incomplete.
        for (var fetched = 0; fetched < 30 && !record.complete; fetched++) {
            var p = record.next;
            if (p === pageNumber()) { record.next++; if (!hasNext(document, p)) record.complete = true; continue; }
            if (record.pages.has(p)) {
                var cached = record.pages.get(p); record.pages.delete(p); record.pages.set(p, cached); record.next++;
                if (!record.more.get(p) || (filter.from && cached.length && cached.every(entry => entry.date && entry.date < filter.from))) record.complete=true;
                continue;
            }
            try {
                var result = await readPage(p,record,generation,true), items=result.items, more=result.more;
                cachePage(record, p, items, more); record.pageSize = Math.max(record.pageSize, items.length); record.next++;
                if (!items.length || !more) record.complete = true;
                // News are newest first. Stop only after an entire dated page precedes the lower bound.
                if (filter.from && items.length && items.every(entry => entry.date && entry.date < filter.from)) record.complete = true;
                render();
            } catch (_) { break; }
        }
        if (state !== record || record.generation !== generation) return;
        if (record.complete) pruneCache(record);
        record.running = false; record.searched=true; render();
    }
    function apply(lang) {
        language = lang;
        // The site streams its bottom pager after the news rows. A partial document is not a one-page feed.
        if (document.readyState === 'loading') return;
        if (!/^\/news\/student(?:\/\d+)?\/?$/.test(location.pathname)) return;
        var table = document.querySelector('table.univer-app-news:not([data-univer-results])'); if (!table) return;
        if (state && state.table !== table) release();
        if (!state) {
            var bar = document.createElement('div'); bar.className = 'univer-app-news-tools'; bar.setAttribute('role','search');
            var input = function (type, cls, value) { var n = document.createElement('input'); n.type = type; n.className = 'univer-app-news-' + cls; n.value = value; return n; };
            var query = input('search','query',filter.query), from = input('date','from',filter.from), to = input('date','to',filter.to); query.maxLength = 300;
            var button = function (cls) { var n = document.createElement('button'); n.type = 'button'; n.className = 'univer-app-news-' + cls; return n; };
            var important = button('important'), reset = button('reset'), all = button('all'); important.setAttribute('aria-pressed',String(filter.important));
            var dateLabel = function (control) { var label = document.createElement('label'); label.className = 'univer-app-news-date'; label.append(document.createElement('span'), control); return label; };
            var counter = document.createElement('span'); counter.className = 'univer-app-news-count'; counter.setAttribute('role','status');
            // Dates are the rarest filter, so they live behind one button with the usual ranges first.
            var period = document.createElement('details'), periodName = document.createElement('summary'), periodBox = document.createElement('div'), presets = document.createElement('div');
            period.className = 'univer-app-news-period'; periodBox.className = 'univer-app-news-period-box'; presets.className = 'univer-app-news-presets';
            periodBox.append(presets,dateLabel(from),dateLabel(to)); period.append(periodName,periodBox);
            var line = document.createElement('div'); line.className = 'univer-app-news-state'; line.hidden = true; line.append(counter,all,reset);
            bar.append(query,period,important,line);
            var results = document.createElement('section'); results.className = 'univer-app-news-results'; results.hidden = true;
            var anchor = table.closest('.univer-app-table-scroll') || table; anchor.before(bar,results);
            var rows = Array.from(table.querySelectorAll('tr.news'));
            state = {table,anchor,bar,query,from,to,important,reset,all,counter,results,period,periodName,presets,line,hidden:new Map(),pages:new Map([[pageNumber(),rows.map(liveRow)]]),more:new Map(),next:1,complete:pageNumber()===1&&!hasNext(document,1),running:false,searched:false,generation:0,pageSize:Math.max(1,rows.length)};
            if (typeof ResizeObserver === 'function') foldObserver = new ResizeObserver(() => { scheduleFolds(); scheduleDock(false); });
            window.addEventListener('resize',scheduleFolds);
            window.addEventListener('scroll',dockScroll,{passive:true}); window.addEventListener('resize',dockFollow);
            state.known=pageNumber()+(hasNext(document,pageNumber())?1:0); state.total=hasNext(document,pageNumber())?0:pageNumber();
            try { var cached=JSON.parse(sessionStorage.getItem(countKey)); if (!state.total && cached && Number.isInteger(cached.count) && cached.count>=state.known && cached.count<=4096 && Date.now()-cached.time>=0 && Date.now()-cached.time<600000) state.total=cached.count; } catch (_) {}
            [query,from,to].forEach(n => n.addEventListener('input',changed));
            important.addEventListener('click',() => { important.setAttribute('aria-pressed',String(important.getAttribute('aria-pressed')!=='true')); changed(); });
            reset.addEventListener('click',() => { query.value=from.value=to.value=''; important.setAttribute('aria-pressed','false'); changed(); });
            all.addEventListener('click',search);
            [['anyDate',0],['week',7],['month',31],['half',183]].forEach(item => {
                var preset = button('preset'); preset.dataset.key = item[0];
                preset.addEventListener('click',() => {
                    var day = new Date(Date.now() - item[1] * 86400000), iso = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2,'0') + '-' + String(day.getDate()).padStart(2,'0');
                    from.value = item[1] ? iso : ''; to.value = ''; period.open = false; changed();
                });
                presets.appendChild(preset);
            });
            // The list hangs from the button's right edge; a button that wrapped to the left opens it the other way.
            period.addEventListener('toggle',() => {
                if (!period.open) return;
                periodBox.classList.remove('univer-app-news-period-start');
                if (periodBox.getBoundingClientRect().left < 8) periodBox.classList.add('univer-app-news-period-start');
                window.__univerMotionUI?.reveal(periodBox,'popup');
            });
            state.closePeriod = event => { if (period.open && !period.contains(event.target)) period.open = false; };
            document.addEventListener('pointerdown',state.closePeriod,true);
            if (active()) timer = setTimeout(search,200);
            else if (!state.total) timer = setTimeout(discoverPages,400);
        }
        var t = text(); if (state.query.placeholder!==t.search) state.query.placeholder=t.search; if (state.query.getAttribute('aria-label')!==t.search) state.query.setAttribute('aria-label',t.search);
        var captions = state.bar.querySelectorAll('.univer-app-news-date>span'); setText(captions[0],t.from); setText(captions[1],t.to);
        setText(state.important,t.important); setText(state.reset,t.reset);
        Array.from(state.presets.children).forEach(preset => setText(preset,t[preset.dataset.key]));
        document.querySelectorAll('#l4 td.tb').forEach(cell => { if (cell.querySelector('a[href*="/my/news/"]') || /^(Страница|Page|Бет)\s*\d+/i.test(clean(cell))) { if (!cell.classList.contains('univer-app-news-pager-source')) cell.classList.add('univer-app-news-pager-source'); } });
        // Native polling calls apply repeatedly; only rerender on actual language/content changes.
        var signature = language + '|' + Array.from(table.querySelectorAll('tr.news')).map(clean).join('|');
        if (state.signature !== signature) {
            state.signature = signature; cachePage(state, pageNumber(), Array.from(table.querySelectorAll('tr.news')).map(liveRow)); render();
            // Later size changes arrive through the resize listener and the observer; an unchanged page needs no pass.
            scheduleFolds();
        }
    }
    function release() {
        cancel(); if (!state) return;
        clearTimeout(foldTimer); foldTimer = null; window.removeEventListener('resize',scheduleFolds);
        window.removeEventListener('scroll',dockScroll); window.removeEventListener('resize',dockFollow);
        if (dockFrame) { (window.requestAnimationFrame ? cancelAnimationFrame : clearTimeout)(dockFrame); dockFrame = 0; }
        document.querySelectorAll('button.univer-app-news-toggle[' + DOCK + ']').forEach(button => button.removeAttribute(DOCK));
        foldObserver?.disconnect(); foldObserver = null;
        folds.forEach(unfold); folds.clear(); foldSources = new WeakMap(); expanded = new WeakMap();
        state.hidden.forEach((hidden,row) => { row.hidden=hidden; }); state.table.removeAttribute('data-univer-news-source');
        document.removeEventListener('pointerdown',state.closePeriod,true);
        state.bar.remove(); state.results.remove(); document.querySelectorAll('.univer-app-news-pager').forEach(n=>n.remove());
        document.querySelectorAll('.univer-app-news-pager-source').forEach(n=>n.classList.remove('univer-app-news-pager-source')); state=null;
    }
    window.__univerNewsV1 = {apply,release,dock};
})();
