/* The site's AI assistant: a window (frame) of the Univer page served by the university's own host aichatbot.kaznu.kz.
   Two parts that never share data:
   - in the Univer page, a quiet state over the assistant's frame («загружается», then «не удалось открыть» with a retry
     button) until the frame says it is ready, so a frame that does not load is never a blank white sheet;
   - in the assistant's own frame (embed=1), every label in the app language and the window set in the app's type and spacing.
   This script reads nothing the student writes, sends nothing and has no access to the app: it only styles and translates
   what the frame already shows. The frame gets no automation, credentials or native channel. */
(function () {
    'use strict';
    var CHAT = 'https://aichatbot.kaznu.kz', SITE = 'https://univer.kaznu.kz';
    // The app's language: the closure variable of the document script, else Russian (the late bootstrap has none).
    var APP = typeof __univerLang === 'string', LANG = APP ? __univerLang : 'ru';
    if (LANG === 'kk') LANG = 'kz';
    // The app's theme, passed with the language; the extension has neither and keeps the light palette.
    var DARK = typeof __univerDark === 'boolean' && __univerDark;
    var words = {
        ru: {loading: 'Помощник загружается…', failed: 'Не удалось открыть помощника', hint: 'Проверьте соединение и попробуйте ещё раз.', retry: 'Повторить'},
        kz: {loading: 'Көмекші жүктелуде…', failed: 'Көмекшіні ашу мүмкін болмады', hint: 'Байланысты тексеріп, қайтадан көріңіз.', retry: 'Қайталау'},
        en: {loading: 'The assistant is loading…', failed: 'Could not open the assistant', hint: 'Check the connection and try again.', retry: 'Try again'}
    };
    function say(name) { return (words[LANG] || words.ru)[name]; }

    if (location.origin === CHAT) { if (/[?&]embed=1(?:&|$)/.test(location.search)) frame(); return; }
    if (location.origin !== SITE) return;
    if (window.__univerAssistantV1) return;
    page();

    /* ---- in the Univer page: the state over the frame ------------------------------------------------------------ */
    function page() {
        var LIMIT = 12000, watched = new Map(), observer = null, active = false, ready = new WeakSet(), style = null;
        function isChat(node) {
            if (!node || node.tagName !== 'IFRAME') return false;
            try { var url = new URL(node.getAttribute('src') || node.src, location.href); return url.origin === CHAT; } catch (_) { return false; }
        }
        function css() {
            if (style && style.isConnected) return;
            style = document.createElement('style'); style.setAttribute('data-univer-assistant', '');
            style.textContent = '.univer-app-assistant-state{position:fixed;z-index:2147483000;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;background:var(--u-surface,#fff);color:var(--u-ink,#16283b);font:15px/1.45 "Segoe UI",system-ui,sans-serif;border-radius:inherit}' +
                '.univer-app-assistant-state[hidden]{display:none}.univer-app-assistant-state b{font-weight:600;font-size:16px}.univer-app-assistant-state span{color:var(--u-muted,#5b6b7c)}' +
                '.univer-app-assistant-state button{min-height:36px;padding:0 18px;border:1px solid var(--u-brand,#1b5fa6);border-radius:8px;background:var(--u-brand,#1b5fa6);color:#fff;font:inherit;cursor:pointer}' +
                '.univer-app-assistant-state button:hover{filter:brightness(1.08)}.univer-app-assistant-state button:focus-visible{outline:2px solid var(--u-brand,#1b5fa6);outline-offset:2px}' +
                // The site's own close control, restyled as a plain round × (no grey disc in the corner).
                '.univer-app-assistant-close{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:32px!important;height:32px!important;min-width:0!important;margin:0 0 0 8px!important;padding:0!important;border:0!important;border-radius:50%!important;background:transparent!important;color:inherit!important;font:inherit!important;line-height:1!important;cursor:pointer!important;box-shadow:none!important;transition:background-color .15s ease!important}' +
                '.univer-app-assistant-close:hover{background:rgba(127,140,155,.18)!important}' +
                '.univer-app-assistant-close:focus-visible{outline:2px solid currentColor!important;outline-offset:2px!important}' +
                '.univer-app-assistant-close svg{width:16px;height:16px;display:block}' +
                // While the window is dragged to close it, it follows the pointer without a lag.
                '.univer-app-assistant-drag{transition:none!important;will-change:transform}';
            (document.head || document.documentElement).appendChild(style);
        }
        function place(entry) {
            var r = entry.frame.getBoundingClientRect(), box = entry.box;
            var shown = ready.has(entry.frame) ? false : r.width > 40 && r.height > 40 && getComputedStyle(entry.frame).visibility !== 'hidden' && getComputedStyle(entry.frame).display !== 'none';
            // Written only when it changes: the page observer sees every write, and an equal write would call it again.
            if (box.hidden !== !shown) box.hidden = !shown;
            if (!shown) return;
            [['left', r.left], ['top', r.top], ['width', r.width], ['height', r.height]].forEach(function (pair) {
                var value = Math.round(pair[1]) + 'px'; if (box.style[pair[0]] !== value) box.style[pair[0]] = value;
            });
        }
        function render(entry) {
            var box = entry.box; box.textContent = '';
            var title = document.createElement('b'), hint = document.createElement('span');
            title.textContent = entry.failed ? say('failed') : say('loading');
            box.appendChild(title);
            if (entry.failed) {
                hint.textContent = say('hint'); box.appendChild(hint);
                var retry = document.createElement('button'); retry.type = 'button'; retry.textContent = say('retry');
                retry.addEventListener('click', function (event) { if (event.isTrusted) restart(entry); });
                box.appendChild(retry);
            }
            box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
        }
        function arm(entry) {
            clearTimeout(entry.timer);
            entry.timer = setTimeout(function () { if (!ready.has(entry.frame)) { entry.failed = true; render(entry); place(entry); } }, LIMIT);
        }
        function restart(entry) {
            entry.failed = false; render(entry); place(entry); arm(entry);
            var src = entry.frame.getAttribute('src'); if (src) entry.frame.setAttribute('src', src);
        }
        function watch(frame) {
            if (watched.has(frame) || !isChat(frame)) return;
            css();
            var box = document.createElement('div'); box.className = 'univer-app-assistant-state'; box.setAttribute('data-univer-assistant', '');
            document.documentElement.appendChild(box);
            var entry = {frame: frame, box: box, failed: false, timer: 0, shell: null, close: null};
            watched.set(frame, entry); render(entry); place(entry); arm(entry);
            dress(entry);
            // Without the app (the browser extension) nothing runs inside the frame to say so: its load is the sign.
            if (!APP) frame.addEventListener('load', function () { done(frame); });
        }
        function scan() { Array.from(document.querySelectorAll('iframe')).forEach(watch); watched.forEach(function (entry, frame) { if (!frame.isConnected) forget(frame); else place(entry); }); }
        function forget(frame) {
            var entry = watched.get(frame); if (!entry) return;
            clearTimeout(entry.timer); entry.box.remove(); undress(entry); watched.delete(frame);
        }
        // The window around the frame belongs to the site: its close control and its header are found from the frame, and
        // only the look of the close control and a drag from the header change. Nothing is found, nothing is touched.
        function dress(entry) {
            var frame = entry.frame, shell = frame.closest('[id="kc-root"],[id^="kc-"],[class*="kc-"]') || frame.parentElement;
            if (!shell || shell === document.body || shell === document.documentElement || !shell.contains(frame)) return;
            entry.shell = shell;
            var close = Array.prototype.find.call(shell.querySelectorAll('button,[role=button],span,div,a'), function (el) {
                if (el.contains(frame) || frame.contains(el) || el.children.length || el.closest('[hidden]')) return false;
                var label = (el.getAttribute('aria-label') || el.getAttribute('title') || '').toLowerCase();
                return /^[×✕✖xX]$/.test(el.textContent.trim()) || /close|закр|жап/.test(label);
            });
            if (!close) return;
            entry.close = {node: close, text: close.textContent, cls: close.className};
            close.classList.add('univer-app-assistant-close'); close.textContent = '';
            close.setAttribute('aria-label', closeWord());
            var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2.2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('aria-hidden', 'true');
            ['M6 6l12 12', 'M18 6L6 18'].forEach(function (d) { var path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.appendChild(path); });
            close.appendChild(svg);
            entrance(shell);
            swipe(entry);
        }
        function undress(entry) {
            if (entry.close) { entry.close.node.textContent = entry.close.text; entry.close.node.className = entry.close.cls; entry.close = null; }
            if (entry.drag) { entry.drag.remove(); entry.drag = null; }
            entry.shell = null;
        }
        function closeWord() { return {ru: 'Закрыть', kz: 'Жабу', en: 'Close'}[LANG] || 'Закрыть'; }
        // The window eases in (a short rise and fade), unless the app's animations are off or the system asks for less.
        function entrance(shell) {
            var still = window.__univerMotion === false || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
            if (still || !shell.animate || shell.__univerIn) return;
            shell.__univerIn = true;
            shell.animate([{opacity: 0, transform: 'translateY(14px) scale(.97)'}, {opacity: 1, transform: 'none'}], {duration: 300, easing: 'cubic-bezier(.22,1,.36,1)'});
        }
        // A drag from the window's header (not from its buttons) follows the pointer. Released past 90 px down or sideways, the
        // window closes through its own close control; released short of that, it springs back.
        function swipe(entry) {
            var shell = entry.shell, close = entry.close && entry.close.node, header = close && close.parentElement;
            if (!header || !header.contains(close) || !shell.contains(header)) return;
            var start = null, dx = 0, dy = 0, drag = null;
            function move(event) {
                if (!start || event.pointerId !== start.id) return;
                dx = event.clientX - start.x; dy = Math.max(0, event.clientY - start.y);
                if (!drag && Math.abs(dx) + dy < 6) return;
                if (!drag) { drag = shell; drag.classList.add('univer-app-assistant-drag'); }
                drag.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
            }
            function end(event) {
                if (!start || event.pointerId !== start.id) return;
                var moved = drag, away = Math.abs(dx) > 90 || dy > 90; start = null;
                if (!moved) return;
                if (away) {
                    // The window is closed by the site's own control; the drag marks are cleared first, so a window that stays
                    // open (or is shown again) is not left displaced.
                    moved.classList.remove('univer-app-assistant-drag'); moved.style.transform = '';
                    close.click(); return;
                }
                moved.classList.remove('univer-app-assistant-drag');
                var still = window.__univerMotion === false || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
                if (moved.animate && !still) moved.animate([{transform: moved.style.transform}, {transform: 'none'}], {duration: 220, easing: 'cubic-bezier(.22,1,.36,1)'});
                moved.style.transform = '';
            }
            header.addEventListener('pointerdown', function (event) {
                if (event.button !== undefined && event.button !== 0) return;
                if (event.target.closest('button,a,input,textarea,select')) return;
                start = {id: event.pointerId, x: event.clientX, y: event.clientY}; dx = 0; dy = 0; drag = null;
                // The pointer stays with the header while it moves, however far it goes.
                if (header.setPointerCapture) { try { header.setPointerCapture(event.pointerId); } catch (_) {} }
            });
            header.addEventListener('pointermove', move);
            header.addEventListener('pointerup', end);
            header.addEventListener('pointercancel', end);
            entry.drag = {remove: function () { header.replaceWith(header.cloneNode(true)); }};
        }
        function onMessage(event) {
            if (event.origin !== CHAT || !event.data || event.data.univerAssistant !== 'ready') return;
            watched.forEach(function (entry, frame) { if (frame.contentWindow === event.source) done(frame); });
        }
        function done(frame) { var entry = watched.get(frame); if (!entry) return; ready.add(frame); clearTimeout(entry.timer); entry.box.hidden = true; }
        function start() {
            if (active) return; active = true;
            window.addEventListener('message', onMessage); window.addEventListener('resize', scan);
            // The states' own changes are not the page's: they would call scan for ever.
            observer = new MutationObserver(function (records) {
                if (records.every(function (r) { return r.target.nodeType === 1 && r.target.closest('.univer-app-assistant-state,style[data-univer-assistant]') || r.target === document.documentElement && Array.from(r.addedNodes).concat(Array.from(r.removedNodes)).every(function (n) { return n.nodeType === 1 && n.matches('.univer-app-assistant-state'); }); })) return;
                scan();
            });
            observer.observe(document.documentElement, {childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class', 'hidden']});
            scan();
        }
        function stop() {
            active = false; window.removeEventListener('message', onMessage); window.removeEventListener('resize', scan);
            if (observer) observer.disconnect(); observer = null;
            Array.from(watched.keys()).forEach(forget);
            if (style) { style.remove(); style = null; }
        }
        window.__univerAssistantV1 = {
            apply: function (lang) { LANG = lang === 'kk' ? 'kz' : lang || LANG; if (!active) { if (document.body) start(); } else watched.forEach(render); },
            release: stop
        };
    }

    /* ---- in the assistant's own frame: labels in the app language, the app's type and spacing --------------------- */
    function frame() {
        // A later run (the app's theme changed) only switches the palette.
        if (window.__univerAssistantFrame) { window.__univerAssistantFrame.theme(DARK); return; }
        var dark = DARK;
        function paint() { if (document.documentElement) document.documentElement.classList.toggle('univer-dark', dark); }
        window.__univerAssistantFrame = {theme: function (value) { dark = !!value; paint(); }};
        paint();
        var L = LANG === 'kz' ? 'kk' : LANG;
        var EXACT = {
            'Жаңа диалог': {kk: 'Жаңа диалог', ru: 'Новый диалог', en: 'New chat'},
            'Жаңа диалог / Новый диалог': {kk: 'Жаңа диалог', ru: 'Новый диалог', en: 'New chat'},
            'Жіберу': {kk: 'Жіберу', ru: 'Отправить', en: 'Send'},
            'UNIVER бойынша студент көмекшісі · Помощник студента': {kk: 'UNIVER бойынша студент көмекшісі', ru: 'Помощник студента', en: 'Student assistant'},
            'Жауап дайындалуда': {kk: 'Жауап дайындалуда', ru: 'Готовлю ответ', en: 'Preparing a reply'},
            'Сұрағыңызды жазыңыз / Напишите вопрос...': {kk: 'Сұрағыңызды жазыңыз…', ru: 'Напишите вопрос…', en: 'Ask a question…'},
            '👍 Пайдалы': {kk: '👍 Пайдалы', ru: '👍 Полезно', en: '👍 Helpful'},
            '👎 Көмектеспеді': {kk: '👎 Көмектеспеді', ru: '👎 Не помогло', en: '👎 Did not help'},
            'Рахмет! / Спасибо!': {kk: 'Рахмет!', ru: 'Спасибо!', en: 'Thank you!'},
            'Жіберілмеді / Не отправлено': {kk: 'Жіберілмеді', ru: 'Не отправлено', en: 'Not sent'},
            'Байланыс жоқ / Нет связи': {kk: 'Байланыс жоқ', ru: 'Нет связи', en: 'No connection'},
            'Дереккөздер / Источники': {kk: 'Дереккөздер', ru: 'Источники', en: 'Sources'},
            'Жауап алынбады. / Не удалось сформировать ответ.': {kk: 'Жауап алынбады.', ru: 'Не удалось сформировать ответ.', en: 'No answer could be made.'},
            'Сервер жауап бермеді, қайталап көріңіз. / Сервер не ответил, попробуйте ещё раз.': {kk: 'Сервер жауап бермеді, қайталап көріңіз.', ru: 'Сервер не ответил, попробуйте ещё раз.', en: 'The server did not answer, try again.'}
        };
        var WELCOME_EN = 'Hello! I can help with UNIVER: schedule, grades, certificates, requests, exams, anti-plagiarism. Write in Kazakh or Russian.';
        var ERROR_WORD = {kk: 'Қате', ru: 'Ошибка', en: 'Error'};
        function translate(value) {
            var key = String(value).replace(/\s+/g, ' ').trim();
            if (EXACT[key]) return EXACT[key][L] || EXACT[key].ru;
            var m = /^Қате \/ Ошибка: (.*)$/.exec(key);
            return m ? ERROR_WORD[L] + ': ' + m[1] : value;
        }
        function inside(node, selector) { var el = node.nodeType === 1 ? node : node.parentElement; return !!(el && el.closest && el.closest(selector)); }
        function text(node) {
            // What the student wrote stays as written; the assistant's own words change only when they are one of its fixed notices.
            if (inside(node, '#q, textarea, script, style, .message.user')) return;
            var value = node.nodeValue; if (!value || !value.trim()) return;
            var out = translate(value); if (out !== value) node.nodeValue = out;
        }
        // The greeting holds the Kazakh text, two line breaks and the Russian text: keep the half in the app language.
        function welcome(bubble) {
            if (bubble.getAttribute('data-univer-lang') === L) return;
            var nodes = Array.from(bubble.childNodes), cut = -1;
            for (var i = 0; i + 1 < nodes.length; i++) if (nodes[i].nodeName === 'BR' && nodes[i + 1].nodeName === 'BR') { cut = i; break; }
            bubble.setAttribute('data-univer-lang', L);
            if (cut < 0) return;
            if (L === 'en') { bubble.textContent = WELCOME_EN; return; }
            (L === 'kk' ? nodes.slice(cut) : nodes.slice(0, cut + 2)).forEach(function (n) { n.remove(); });
        }
        var scheduled = false;
        function pass() {
            scheduled = false; if (!document.body) return;
            var walker = document.createTreeWalker(document.body, 4, null, false), node;
            while ((node = walker.nextNode())) text(node);
            Array.from(document.querySelectorAll('[placeholder],[title],[aria-label]')).forEach(function (el) {
                ['placeholder', 'title', 'aria-label'].forEach(function (name) { var v = el.getAttribute(name); if (!v) return; var out = translate(v); if (out !== v) el.setAttribute(name, out); });
            });
            Array.from(document.querySelectorAll('.bubble.welcome')).forEach(welcome);
            document.documentElement.lang = L;
        }
        function soon() { if (scheduled) return; scheduled = true; if (window.requestAnimationFrame) window.requestAnimationFrame(pass); else setTimeout(pass, 16); }
        // The window is laid out here, not left to the site's sheet: header, conversation filling the height, the composer at
        // the bottom, in the app's palette (light, or dark with the app's dark theme) and type.
        var CSS = [
            'html.embed { --a-bg:#f1f4f7; --a-card:#fff; --a-ink:#16283b; --a-muted:#5b6b7c; --a-line:#dfe5ec; --a-field:#c8d3df; --a-brand:#1b5fa6; --a-brand-ink:#1b5fa6; --a-brand-soft:#e9f1fb; --a-user:#e4eefa; --a-send:#1b5fa6; color-scheme:light; }',
            'html.embed.univer-dark { --a-bg:#15191e; --a-card:#1d2229; --a-ink:#e4e9ef; --a-muted:#9aa7b5; --a-line:#2c343e; --a-field:#3a4450; --a-brand:#6ea8e6; --a-brand-ink:#8dbbef; --a-brand-soft:#1f2f44; --a-user:#203550; --a-send:#2f6fb5; color-scheme:dark; }',
            'html.embed, html.embed body { height:100% !important; margin:0 !important; background:var(--a-card) !important; color:var(--a-ink) !important; }',
            'html.embed, html.embed body, html.embed button, html.embed textarea, html.embed input { font-family:"Segoe UI", system-ui, sans-serif !important; }',
            'html.embed .shell { display:block !important; height:100% !important; min-height:0 !important; padding:0 !important; }',
            'html.embed .widget { display:grid !important; grid-template-rows:auto minmax(0,1fr) auto !important; width:100% !important; height:100% !important; min-height:0 !important; border:0 !important; border-radius:0 !important; box-shadow:none !important; background:var(--a-card) !important; overflow:hidden !important; }',
            'html.embed body:not(:has(.widget)) { display:grid !important; grid-template-rows:auto minmax(0,1fr) auto !important; }',
            'html.embed .hero { display:flex !important; align-items:center !important; min-height:52px; box-sizing:border-box; padding:8px 12px 8px 16px !important; background:var(--a-card) !important; color:var(--a-ink) !important; border-bottom:1px solid var(--a-line) !important; }',
            'html.embed .brand { display:flex !important; align-items:center !important; justify-content:space-between !important; gap:12px !important; width:100%; min-width:0; }',
            'html.embed .brand-title { display:none !important; }',
            'html.embed .brand-subtitle { margin:0 !important; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--a-ink) !important; font-size:15px !important; font-weight:600 !important; line-height:1.3 !important; }',
            'html.embed .reset { flex:0 0 auto; height:32px !important; margin:0 !important; padding:0 12px !important; border:1px solid var(--a-field) !important; border-radius:8px !important; background:transparent !important; color:var(--a-brand-ink) !important; font-size:13px !important; font-weight:600 !important; white-space:nowrap; cursor:pointer; transition:background-color .15s ease, border-color .15s ease; }',
            'html.embed .reset:hover { background:var(--a-brand-soft) !important; border-color:var(--a-brand) !important; }',
            'html.embed .chat { min-height:0 !important; overflow:auto !important; margin:0 !important; padding:16px 16px 20px !important; background:var(--a-bg) !important; }',
            'html.embed .message { display:flex !important; margin:0 0 12px !important; }',
            'html.embed .message.user { justify-content:flex-end !important; }',
            'html.embed .bubble { max-width:88% !important; padding:10px 14px !important; border-radius:14px !important; font-size:14.5px !important; line-height:1.5 !important; overflow-wrap:anywhere; }',
            'html.embed .message.bot .bubble, html.embed .bubble.welcome { background:var(--a-card) !important; color:var(--a-ink) !important; border:1px solid var(--a-line) !important; border-bottom-left-radius:6px !important; }',
            'html.embed .message.user .bubble { background:var(--a-user) !important; color:var(--a-ink) !important; border:0 !important; border-bottom-right-radius:6px !important; }',
            'html.embed .feedback { display:flex !important; flex-wrap:wrap; gap:8px !important; margin-top:10px !important; }',
            'html.embed .feedback button { height:30px !important; padding:0 10px !important; border:1px solid var(--a-line) !important; border-radius:8px !important; background:var(--a-card) !important; color:var(--a-ink) !important; font-size:13px !important; font-weight:500 !important; cursor:pointer; }',
            'html.embed .feedback button:hover { border-color:var(--a-brand) !important; }',
            'html.embed .feedback span, html.embed .typing { color:var(--a-muted) !important; font-size:13px !important; }',
            'html.embed .sources summary { color:var(--a-muted) !important; font-size:13px !important; font-weight:600 !important; cursor:pointer; }',
            'html.embed .source-item { background:var(--a-bg) !important; border:1px solid var(--a-line) !important; color:var(--a-muted) !important; }',
            'html.embed .composer { display:grid !important; grid-template-columns:minmax(0,1fr) auto !important; align-items:end !important; gap:8px !important; margin:0 !important; padding:12px !important; background:var(--a-card) !important; border-top:1px solid var(--a-line) !important; }',
            'html.embed .composer textarea { display:block; width:100% !important; height:44px; min-height:44px !important; max-height:120px; box-sizing:border-box !important; margin:0 !important; padding:11px 14px !important; resize:none !important; border:1px solid var(--a-field) !important; border-radius:10px !important; background:var(--a-card) !important; color:var(--a-ink) !important; font-size:14.5px !important; line-height:1.4 !important; outline:none !important; }',
            'html.embed .composer textarea:focus { border-color:var(--a-brand) !important; box-shadow:0 0 0 3px var(--a-brand-soft) !important; }',
            'html.embed .composer textarea::placeholder { color:var(--a-muted); opacity:1; }',
            'html.embed .send { height:44px !important; width:auto !important; margin:0 !important; padding:0 18px !important; border:0 !important; border-radius:10px !important; background:var(--a-send) !important; color:#fff !important; font-size:14px !important; font-weight:600 !important; cursor:pointer; transition:filter .15s ease; }',
            'html.embed .send:hover { filter:brightness(1.08); }',
            'html.embed .send:focus-visible, html.embed .reset:focus-visible, html.embed .feedback button:focus-visible { outline:2px solid var(--a-brand) !important; outline-offset:2px; }',
            'html.embed .send:disabled { opacity:.55; cursor:default; }',
            'html.embed .error { color:#d0453a !important; }',
            // The window and each new message ease in; the system's reduced-motion setting keeps them still.
            '@keyframes univer-a-in { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }',
            '@media (prefers-reduced-motion: no-preference) { html.embed .widget { animation:univer-a-in .34s cubic-bezier(.22,1,.36,1) both; } html.embed .message { animation:univer-a-in .28s cubic-bezier(.22,1,.36,1) both; } }'
        ].join('\n');
        // At document start there may be no element to hold the style yet: it goes in as soon as there is one.
        function dress() {
            var root = document.head || document.documentElement;
            if (!root || document.querySelector('style[data-univer-assistant]')) return;
            var style = document.createElement('style'); style.setAttribute('data-univer-assistant', ''); style.textContent = CSS;
            root.appendChild(style);
        }
        dress();
        function begin() {
            dress(); paint(); pass();
            new MutationObserver(soon).observe(document.documentElement, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label']});
            // Tell the Univer page the window is up (no content, no values), so it can drop its «loading» state.
            try { window.parent.postMessage({univerAssistant: 'ready'}, SITE); } catch (_) {}
        }
        // The app runs this part once the frame has loaded (another site's process gets no document-start script).
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();
    }
})();
