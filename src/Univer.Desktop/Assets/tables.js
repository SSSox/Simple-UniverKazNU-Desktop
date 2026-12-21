/* Wide tables in the reading layout: a table wider than its column is drawn smaller to fit (down to MIN_FIT, past that it
   still scrolls), two fingers or Ctrl+wheel (a touchpad pinch) zoom it in place, and a clearly shrunk one gets an
   "Expand" icon in its top right corner, which moves the same node (links, sorting, handlers kept) into a full-window
   view and back (a double click on the table too), flying between the two places. In the app Ctrl+wheel zooms the whole
   window: while the pointer is over a fitted table the page says so ("univer-table-wheel:1", Core/PageWheel.cs) and the
   wheel comes here. univer-layout.js calls unfit/fit inside measure(); writes outside a pass go through quiet(). */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerTablesV1) return;
    // A table fitted below SHRUNK offers the full-window view; in place it zooms from its fit up to PAGE_MAX.
    var MIN_FIT = 0.4, SHRUNK = 0.8, PAGE_MAX = 3, MIN_ZOOM = 0.25, MAX_ZOOM = 4;
    var EASE = 'cubic-bezier(.22,1,.36,1)', OPEN_MS = 360, CLOSE_MS = 300;
    // Card lists, the grades table, forms, documents and the journal's lesson grid (laid out by attendance.js) are never zoomed.
    var SKIP = '.univer-app-cards,.univer-app-courses,.univer-app-materials,.univer-app-document-layout,.univer-app-pairs,.univer-app-nav-table,' +
        '.univer-app-grades,.univer-app-form-table,.univer-app-news,.univer-app-list,[data-univer-journal] table';
    var language = 'ru', viewer = null, fitted = new Map(), fits = new Map(), chosen = new Map(), pinchBoxes = new Set(), pinch = null, tools = new Set();
    var leaving = null, claimed = false;
    function labels() {
        return language === 'en' ? {expand:'Expand the table', close:'Close', bigger:'Zoom in', smaller:'Zoom out', fit:'Fit width', table:'Table', zoom:'Zoom'} :
            language === 'kz' ? {expand:'Кестені ашу', close:'Жабу', bigger:'Үлкейту', smaller:'Кішірейту', fit:'Ені бойынша', table:'Кесте', zoom:'Масштаб'} :
            {expand:'Развернуть таблицу', close:'Закрыть', bigger:'Крупнее', smaller:'Мельче', fit:'По ширине', table:'Таблица', zoom:'Масштаб'};
    }
    function clean(node) { return (node && node.textContent || '').replace(/\s+/g, ' ').trim(); }
    function quiet(action) {
        if (window.__univerMobileV1 && window.__univerMobileV1.quiet) window.__univerMobileV1.quiet(action); else action();
    }
    function zoomable(box) {
        var table = box && box.firstElementChild;
        if (!table || table.tagName !== 'TABLE' || box.children.length !== 1 || table.matches(SKIP)) return null;
        var root = document.documentElement;
        if (root.classList.contains('univer-app-schedule-page') || root.dataset.univerPage === 'attestation') return null;
        // A box inside another table's box is left alone, unless the outer one only holds a document's layout table (a print sheet).
        for (var outer = box.parentElement && box.parentElement.closest('.univer-app-table-scroll,.univer-app-table-viewer'); outer; outer = outer.parentElement && outer.parentElement.closest('.univer-app-table-scroll,.univer-app-table-viewer')) {
            var held = outer.firstElementChild; if (!held || !held.classList.contains('univer-app-document-layout')) return null;
        }
        return table.querySelector('input:not([type=hidden]),select,textarea,button') ? null : table;
    }
    function boxTable(box) { var table = box && box.firstElementChild; return table && table.tagName === 'TABLE' ? table : null; }
    // Inside measure(), before the widths are read: every table gets its own zoom back, so it is measured at its size.
    function unfit() {
        fitted.forEach(function (zoom, table) {
            if (!table.isConnected) { fitted.delete(table); fits.delete(table); chosen.delete(table); return; }
            table.style.zoom = zoom; table.classList.remove('univer-app-table-fitted');
        });
        fitted.clear();
    }
    // The most cells a row of the table has: each keeps a 1 px border whatever the zoom.
    function columns(table) {
        var most = 0;
        for (var i = 0; i < table.rows.length && i < 50; i++) most = Math.max(most, table.rows[i].cells.length);
        return most + 1;
    }
    // Inside measure(), after the widths were read (size = the box's client and scroll width, null when it does not
    // overflow): fits each zoomable table and says, per box, whether it still scrolls and whether the full view helps.
    function fit(boxes, sizes) {
        return boxes.map(function (box, i) {
            var table = zoomable(box), size = sizes[i];
            if (!table || !size) { if (table) { fits.delete(table); chosen.delete(table); } return {scrolls:!!size, expand:false}; }
            // Borders do not shrink with the zoom: W·z + n·(1 − z) ≤ client. A table the site zoomed itself was measured
            // at that zoom; the fit replaces it.
            var own = parseFloat(table.style.zoom) || 1, borders = Math.min(columns(table), size.client / 2);
            var ratio = (size.client - borders) / Math.max(1, size.scroll - borders);
            var zoom = Math.max(MIN_FIT, Math.floor(ratio * own * 1000) / 1000);
            fitted.set(table, table.style.zoom); fits.set(table, zoom);
            // A zoom the student chose stays through later passes.
            setFit(table, chosen.has(table) ? Math.max(zoom, chosen.get(table)) : zoom);
            table.classList.add('univer-app-table-fitted');
            pinchable(box);
            return {scrolls:ratio < MIN_FIT || chosen.has(table), expand:zoom < SHRUNK};
        });
    }
    function setFit(table, zoom) { table.style.zoom = String(zoom); }
    // The "Expand" icon: a zero-height row right before the box, so the button sits over the table's top right corner
    // and never scrolls with the table. Rows of boxes that no longer need it are removed.
    function corner(boxes, states) {
        var text = labels(), keep = new Set();
        boxes.forEach(function (box, i) {
            if (!states[i] || !states[i].expand || !box.isConnected) return;
            var row = box.__univerTableTools;
            if (!row || !row.isConnected || row.nextElementSibling !== box) {
                row = document.createElement('div'); row.className = 'univer-app-table-tools';
                var open = document.createElement('button'); open.type = 'button'; open.className = 'univer-app-table-open';
                open.addEventListener('click', function () { var table = boxTable(box); if (table) openViewer(table); });
                row.appendChild(open); box.before(row); box.__univerTableTools = row;
            }
            var button = row.firstElementChild;
            if (button.getAttribute('aria-label') !== text.expand) { button.setAttribute('aria-label', text.expand); button.title = text.expand; }
            keep.add(row); tools.add(row);
        });
        tools.forEach(function (row) { if (!keep.has(row)) { row.remove(); tools.delete(row); } });
    }
    // Two fingers or Ctrl+wheel on a fitted table zoom it in place, between its fit and PAGE_MAX, around that point.
    function pinchable(box) {
        if (pinchBoxes.has(box)) return;
        pinchBoxes.add(box);
        box.addEventListener('touchstart', pagePinchStart, {passive:false});
        box.addEventListener('touchmove', pagePinchMove, {passive:false});
        box.addEventListener('touchend', pagePinchEnd);
        box.addEventListener('touchcancel', pagePinchEnd);
        box.addEventListener('wheel', pageWheel, {passive:false});
        box.addEventListener('dblclick', pageDoubleClick);
        box.addEventListener('pointerover', pointerOver);
        box.addEventListener('pointerleave', pointerLeave);
    }
    // The app's mouse hook lets Ctrl+wheel through only while this page holds it (any frame of the shown page may say so).
    function claim(on) {
        if (on === claimed) return;
        claimed = on;
        if (on) window.addEventListener('wheel', stray, {passive:false}); else window.removeEventListener('wheel', stray, {passive:false});
        if (typeof __univerNative === 'function') { try { __univerNative('univer-table-wheel:' + (on ? 1 : 0)); } catch (_) { } }
    }
    function pointerOver(event) { var table = boxTable(event.currentTarget); claim(!!table && fits.has(table) && !leaving); }
    function pointerLeave() { if (!viewer) claim(false); }
    // A Ctrl+wheel no table took while the page held the wheel (the pointer left unseen): never Chromium's own page zoom;
    // the next one zooms the app again.
    function stray(event) {
        if (!event.ctrlKey || event.defaultPrevented || viewer) return;
        event.preventDefault(); claim(false);
    }
    function pageDoubleClick(event) {
        var table = boxTable(event.currentTarget);
        if (!table || !fits.has(table) || viewer || event.target.closest('a,button,input,select,textarea,label,[contenteditable]')) return;
        var selection = window.getSelection && window.getSelection();
        if (selection) selection.removeAllRanges();
        openViewer(table);
    }
    function distance(touches) { return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY); }
    function pagePinchStart(event) {
        var box = event.currentTarget, table = boxTable(box);
        if (event.targetTouches.length !== 2 || !table || !fits.has(table) || viewer) return;
        event.preventDefault();
        pinch = {box:box, table:table, distance:Math.max(1, distance(event.targetTouches)), zoom:parseFloat(table.style.zoom) || 1, frame:0};
    }
    function pagePinchMove(event) {
        var p = pinch;
        var touches = event.targetTouches;
        if (!p || event.currentTarget !== p.box || touches.length !== 2) return;
        event.preventDefault();
        var zoom = p.zoom * distance(touches) / p.distance;
        var x = (touches[0].clientX + touches[1].clientX) / 2, y = (touches[0].clientY + touches[1].clientY) / 2;
        if (p.frame) cancelAnimationFrame(p.frame);
        p.frame = requestAnimationFrame(function () { p.frame = 0; if (pinch === p) zoomInPlace(p.box, p.table, zoom, x, y); });
    }
    function pagePinchEnd(event) {
        if (pinch && event.targetTouches.length < 2) { if (pinch.frame) cancelAnimationFrame(pinch.frame); pinch = null; }
    }
    // A touchpad pinch reaches the page as a wheel with ctrlKey. Over a fitted table it zooms the table, not the page.
    function pageWheel(event) {
        var box = event.currentTarget, table = boxTable(box);
        if (!event.ctrlKey || !table || !fits.has(table) || viewer) return;
        event.preventDefault();
        var zoom = (parseFloat(table.style.zoom) || 1) * Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) / 200);
        zoomInPlace(box, table, zoom, event.clientX, event.clientY);
    }
    function zoomInPlace(box, table, zoom, x, y) {
        var old = parseFloat(table.style.zoom) || 1, least = fits.get(table) || MIN_FIT;
        zoom = Math.round(Math.max(least, Math.min(PAGE_MAX, zoom)) * 1000) / 1000;
        if (!table.isConnected || Math.abs(zoom - old) < 0.002) return;
        var rect = box.getBoundingClientRect(), top = table.getBoundingClientRect().top;
        var fx = x - rect.left, cx = (box.scrollLeft + fx) / old, dy = y - top;
        quiet(function () {
            setFit(table, zoom);
            if (zoom <= least + 0.002) chosen.delete(table); else chosen.set(table, zoom);
        });
        box.scrollLeft = cx * zoom - fx;
        // The row under the fingers stays under them: the page moves by what the table grew above that point.
        window.scrollBy(0, dy * (zoom / old - 1));
    }
    // The nearest short text before the table (a heading, a section row), else "Table".
    function title(table) {
        if (table.caption && clean(table.caption)) return clean(table.caption).slice(0, 80);
        var node = table.parentElement;
        for (var depth = 0; node && depth < 5; depth++, node = node.parentElement) {
            for (var previous = node.previousElementSibling, step = 0; previous && step < 3; previous = previous.previousElementSibling, step++) {
                if (previous.matches('.univer-app-scroll-hint,.univer-app-table-tools,script,style') || !previous.getClientRects().length) continue;
                var text = clean(previous);
                if (text.length >= 3 && text.length <= 80) return text;
                if (text) break;
            }
        }
        return labels().table;
    }
    function button(name, label, icon) {
        var item = document.createElement('button');
        item.type = 'button'; item.className = 'univer-app-table-viewer-' + name;
        item.setAttribute('aria-label', label); item.title = label; item.textContent = icon;
        return item;
    }
    function natural() {
        var zoom = viewer.stage.style.zoom;
        viewer.stage.style.zoom = '1';
        var width = viewer.stage.offsetWidth;
        viewer.stage.style.zoom = zoom;
        return width;
    }
    function fitZoom() {
        var borders = columns(viewer.table), available = viewer.scroller.clientWidth - 32;
        return Math.max(MIN_ZOOM, Math.min(1, Math.floor((available - borders) / Math.max(1, natural() - borders) * 1000) / 1000));
    }
    // Zooms around a point of the scroller (its centre by default), so what is under the pointer stays there.
    function setZoom(zoom, fittedToWidth, fx, fy) {
        var v = viewer, old = v.zoom;
        zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
        if (fx === undefined) { fx = v.scroller.clientWidth / 2; fy = v.scroller.clientHeight / 2; }
        var cx = (v.scroller.scrollLeft + fx) / old, cy = (v.scroller.scrollTop + fy) / old;
        v.zoom = zoom; v.fitted = !!fittedToWidth;
        v.stage.style.zoom = String(zoom);
        v.scroller.scrollLeft = cx * zoom - fx; v.scroller.scrollTop = cy * zoom - fy;
        var text = Math.round(zoom * 100) + '%';
        if (v.level.textContent !== text) v.level.textContent = text;
        v.smaller.disabled = zoom <= MIN_ZOOM + 0.001; v.bigger.disabled = zoom >= MAX_ZOOM - 0.001;
        v.fit.setAttribute('aria-pressed', String(v.fitted));
    }
    function point(touches) {
        var rect = viewer.scroller.getBoundingClientRect(), x = 0, y = 0;
        for (var i = 0; i < touches.length; i++) { x += touches[i].clientX; y += touches[i].clientY; }
        return {x:x / touches.length - rect.left, y:y / touches.length - rect.top};
    }
    function touchStart(event) {
        var v = viewer;
        if (!v || event.targetTouches.length !== 2) return;
        var at = point(event.targetTouches);
        v.pinch = {distance:Math.max(1, distance(event.targetTouches)), zoom:v.zoom, x:at.x, y:at.y};
        event.preventDefault();
    }
    function touchMove(event) {
        var v = viewer;
        if (!v || !v.pinch || event.targetTouches.length !== 2) return;
        event.preventDefault();
        var at = point(event.targetTouches), zoom = v.pinch.zoom * distance(event.targetTouches) / v.pinch.distance;
        if (v.frame) cancelAnimationFrame(v.frame);
        v.frame = requestAnimationFrame(function () { v.frame = 0; if (viewer === v) setZoom(zoom, false, at.x, at.y); });
    }
    function touchEnd(event) {
        var v = viewer;
        if (v && v.pinch && event.targetTouches.length < 2) v.pinch = null;
    }
    function viewerWheel(event) {
        var v = viewer;
        if (!v || !event.ctrlKey) return;
        event.preventDefault();
        var rect = v.scroller.getBoundingClientRect();
        setZoom(v.zoom * Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) / 200), false, event.clientX - rect.left, event.clientY - rect.top);
    }
    // A double click switches between the whole table and its real size at that point.
    function viewerDoubleClick(event) {
        var v = viewer;
        if (!v || event.target.closest('a,button,input,select,textarea,label')) return;
        var rect = v.scroller.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
        if (v.fitted && v.zoom < 0.99) setZoom(1, false, x, y); else setZoom(fitZoom(), true, x, y);
    }
    function keydown(event) {
        if (!viewer) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeViewer(); }
        else if (event.key === 'Tab') {
            // Focus stays inside the view while it is open.
            var items = Array.from(viewer.overlay.querySelectorAll('button:not(:disabled),a[href],[tabindex="0"]')).filter(function (node) { return node.getClientRects().length; });
            if (!items.length) return;
            var first = items[0], last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
    }
    function resize() { if (viewer && viewer.fitted) setZoom(fitZoom(), true); }
    function moving() {
        return window.__univerMotion !== false && typeof Element.prototype.animate === 'function' &&
            !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    // The table flies between `from` (its place on the page) and the view: the stage is moved and scaled about the table's
    // top left corner so the two boxes meet, while the view's backdrop and bar fade. Scroll positions of the view are kept
    // by the stage's own offset, since the scroller stops clipping for the flight.
    function fly(v, from, opening, done) {
        var left = v.scroller.scrollLeft, top = v.scroller.scrollTop;
        quiet(function () { v.scroller.style.overflow = 'visible'; if (!opening) v.overlay.style.pointerEvents = 'none'; });
        var to = v.table.getBoundingClientRect(), stage = v.stage.getBoundingClientRect(), shade = getComputedStyle(v.overlay).backgroundColor;
        var end = function () {
            quiet(function () { v.scroller.style.overflow = ''; v.stage.style.transformOrigin = ''; });
            v.scroller.scrollLeft = left; v.scroller.scrollTop = top;
            if (done) done();
        };
        if (!from || !from.width || !from.height || !to.width) { end(); return; }
        quiet(function () { v.stage.style.transformOrigin = (to.left - stage.left) + 'px ' + (to.top - stage.top) + 'px'; });
        var page = {transform:'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scale(' + (from.width / to.width) + ')'};
        var view = {transform:'translate(' + (-left) + 'px,' + (-top) + 'px)'};
        var clear = {backgroundColor:'rgba(0,0,0,0)'}, filled = {backgroundColor:shade};
        var hidden = {opacity:0, transform:'translateY(-12px)'}, shown = {opacity:1, transform:'none'};
        var timing = {duration:opening ? OPEN_MS : CLOSE_MS, easing:EASE, fill:'forwards'};
        var pair = function (a, b) { return opening ? [a, b] : [b, a]; };
        var parts = [v.stage.animate(pair(page, view), timing), v.overlay.animate(pair(clear, filled), timing), v.bar.animate(pair(hidden, shown), timing)];
        v.flight = {parts:parts, end:end};
        parts[0].onfinish = function () { settle(v); };
    }
    // Ends a flight at once, in its final state.
    function settle(v) {
        var flight = v && v.flight;
        if (!flight) return;
        v.flight = null;
        flight.parts.forEach(function (part) { part.cancel(); });
        flight.end();
    }
    function openViewer(table) {
        if (leaving) settle(leaving);
        if (viewer || !table || !table.isConnected || !document.documentElement.classList.contains('univer-mobile')) return false;
        var text = labels(), name = title(table), from = table.getBoundingClientRect();
        var overlay = document.createElement('div');
        overlay.className = 'univer-app-table-viewer'; overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', name);
        var bar = document.createElement('div'); bar.className = 'univer-app-table-viewer-bar';
        var heading = document.createElement('div'); heading.className = 'univer-app-table-viewer-title'; heading.textContent = name;
        var smaller = button('smaller', text.smaller, '−'), bigger = button('bigger', text.bigger, '+');
        var level = document.createElement('span'); level.className = 'univer-app-table-viewer-level';
        level.setAttribute('aria-live', 'polite'); level.setAttribute('aria-label', text.zoom);
        var fitButton = button('fit', text.fit, text.fit), closeButton = button('close', text.close, '✕');
        var group = document.createElement('div'); group.className = 'univer-app-table-viewer-tools';
        group.append(smaller, level, bigger, fitButton, closeButton);
        bar.append(heading, group);
        var scroller = document.createElement('div'); scroller.className = 'univer-app-table-viewer-scroll'; scroller.tabIndex = 0;
        // The stage is a table box too, so the table keeps the look it has on the page.
        var stage = document.createElement('div'); stage.className = 'univer-app-table-scroll univer-app-table-viewer-stage';
        // The table's place keeps its size while it is away, so the page under the view does not move.
        var home = document.createElement('div'); home.className = 'univer-app-table-home';
        var zoom = fitted.has(table) ? fitted.get(table) : table.style.zoom;
        quiet(function () {
            if (fitted.has(table)) { fitted.delete(table); table.classList.remove('univer-app-table-fitted'); }
            table.style.zoom = zoom;
            home.style.width = from.width + 'px'; home.style.height = from.height + 'px';
            table.before(home); stage.appendChild(table); scroller.appendChild(stage); overlay.append(bar, scroller);
            document.body.appendChild(overlay);
            document.documentElement.classList.add('univer-app-table-viewing');
        });
        viewer = {table:table, home:home, overlay:overlay, bar:bar, scroller:scroller, stage:stage, level:level, smaller:smaller,
            bigger:bigger, fit:fitButton, zoom:1, fitted:true, pinch:null, frame:0, flight:null, focus:document.activeElement};
        closeButton.addEventListener('click', function () { closeViewer(); });
        smaller.addEventListener('click', function () { if (viewer) setZoom(viewer.zoom / 1.25, false); });
        bigger.addEventListener('click', function () { if (viewer) setZoom(viewer.zoom * 1.25, false); });
        fitButton.addEventListener('click', function () { if (viewer) setZoom(fitZoom(), true); });
        scroller.addEventListener('touchstart', touchStart, {passive:false});
        scroller.addEventListener('touchmove', touchMove, {passive:false});
        scroller.addEventListener('touchend', touchEnd);
        scroller.addEventListener('touchcancel', touchEnd);
        overlay.addEventListener('wheel', viewerWheel, {passive:false});
        scroller.addEventListener('dblclick', viewerDoubleClick);
        document.addEventListener('keydown', keydown, true);
        window.addEventListener('resize', resize);
        setZoom(fitZoom(), true, 0, 0);
        scroller.scrollLeft = 0; scroller.scrollTop = 0;
        closeButton.focus({preventScroll:true});
        claim(true);
        if (moving()) fly(viewer, from, true, null);
        return true;
    }
    // now: no flight back (Original layout, a page going away).
    function closeViewer(now) {
        var v = viewer;
        if (!v) return false;
        viewer = null;
        if (v.frame) cancelAnimationFrame(v.frame);
        document.removeEventListener('keydown', keydown, true);
        window.removeEventListener('resize', resize);
        claim(false);
        settle(v);
        if (now !== true && moving() && v.home.isConnected && v.home.getClientRects().length) {
            leaving = v;
            fly(v, v.home.getBoundingClientRect(), false, function () { if (leaving === v) leaving = null; land(v); });
        }
        else land(v);
        return true;
    }
    function land(v) {
        var box = null;
        quiet(function () {
            box = v.home.parentNode;
            if (box) box.replaceChild(v.table, v.home);
            v.overlay.remove();
            document.documentElement.classList.remove('univer-app-table-viewing');
        });
        // The adapter fits the table again on its next pass.
        if (window.__univerMobileV1 && window.__univerMobileV1.measure) window.__univerMobileV1.measure();
        // Focus returns to what opened the view, else to this table's own "Expand".
        var opener = box && box.__univerTableTools && box.__univerTableTools.isConnected ? box.__univerTableTools.firstElementChild : null;
        var target = v.focus && v.focus.isConnected && v.focus !== document.body ? v.focus : opener;
        try { if (target) target.focus({preventScroll:true}); } catch (_) { }
        return true;
    }
    // Original layout: the table goes home, every fitted table gets its own zoom back and the icons go.
    function release() {
        closeViewer(true);
        if (leaving) settle(leaving);
        claim(false);
        unfit();
        fits.clear(); chosen.clear(); pinch = null;
        pinchBoxes.forEach(function (box) {
            box.removeEventListener('touchstart', pagePinchStart); box.removeEventListener('touchmove', pagePinchMove);
            box.removeEventListener('touchend', pagePinchEnd); box.removeEventListener('touchcancel', pagePinchEnd);
            box.removeEventListener('wheel', pageWheel); box.removeEventListener('dblclick', pageDoubleClick);
            box.removeEventListener('pointerover', pointerOver); box.removeEventListener('pointerleave', pointerLeave);
        });
        pinchBoxes.clear();
        tools.forEach(function (row) { row.remove(); }); tools.clear();
    }
    window.__univerTablesV1 = {
        unfit:unfit, fit:fit, corner:corner, open:openViewer, close:function () { return closeViewer(); }, release:release,
        setLanguage:function (value) { language = value === 'en' || value === 'kz' ? value : 'ru'; },
        isOpen:function () { return !!viewer; },
        /** The zoom a table in this box is drawn at, or 1. */
        zoomOf:function (box) { var table = boxTable(box); return table && fitted.has(table) ? parseFloat(table.style.zoom) || 1 : 1; }
    };
})();
