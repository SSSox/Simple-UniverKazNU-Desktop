using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using CefSharp;
using Univer.Desktop.Core;

namespace Univer.Desktop.UI
{
    internal sealed partial class MainForm
    {
        // The site's AI assistant window, from fixtures only (no network): its frame loads beside a Univer page instead of the
        // blank sheet the frame policy left, shows the app language and type, gets nothing of the app, and a frame the policy
        // still refuses shows the «loading» state over it rather than white.
        // The real window's structure (shell, widget, hero, chat, composer) with none of its layout rules and a crude type, so
        // the shot shows what assistant.js itself lays out.
        private const string AssistantQaFrame = "<!doctype html><html class='embed'><head><meta charset='utf-8'><style>body{margin:0;font:13px monospace}.hero{background:#123;color:#fff;padding:24px}.chat{padding:4px}.composer{display:flex}</style></head><body><div class='shell'><div class='widget'>" +
            "<div class='hero'><div class='brand'><div><div class='brand-title'>UNIVER AI</div><div class='brand-subtitle'>UNIVER бойынша студент көмекшісі · Помощник студента</div></div><button class='reset'>Жаңа диалог / Новый диалог</button></div></div>" +
            "<div class='chat'><div class='message bot'><div class='bubble welcome'>Сәлеметсіз бе! Синтетика.<br><br>Здравствуйте! Синтетика.</div></div>" +
            "<div class='message user'><div class='bubble'>Синтетический вопрос о расписании</div></div>" +
            "<div class='message bot'><div class='bubble'>Синтетический ответ помощника в две строки, чтобы было видно перенос и отступы внутри сообщения.<div class='feedback'><button>👍 Пайдалы</button><button>👎 Көмектеспеді</button></div></div></div></div>" +
            "<div class='composer'><textarea id='q' placeholder='Сұрағыңызды жазыңыз / Напишите вопрос...'></textarea><button class='send'>Жіберу</button></div></div></div></body></html>";
        // The header's current flag (the one without a link) is the page's language: it must be the app's, or the app goes to
        // /lang/change/ first and the fixture is left under the cover.
        private static string AssistantQaPage(string frame, string lang = "ru")
        {
            var flags = "<a href='/lang/change/kz/'><img src='/img/kz.png'></a><img src='/img/ru.png'><a href='/lang/change/en/'><img src='/img/en.png'></a>";
            var shown = string.Join("", Array.ConvertAll(new[] { "kz", "ru", "en" }, code => code == lang ? "<img src='/img/" + code + ".png'>" : "<a href='/lang/change/" + code + "/'><img src='/img/" + code + ".png'></a>"));
            return PolishShell("<h1>Бакалавр</h1><p>Синтетическая страница</p>", true).Replace(flags, shown) +
                "<div id='qa-chat' style='position:fixed;right:20px;bottom:90px;width:380px;height:520px;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.2)'>" +
                "<iframe id='qa-frame' src='" + frame + "' style='width:100%;height:100%;border:0'></iframe></div>";
        }
        private IFrame AssistantQaFrameOf()
        {
            var browser = main.GetBrowser();
            foreach (var id in browser.GetFrameIdentifiers())
            {
#if LEGACY_ENGINE
                var frame = browser.GetFrame(id);
#else
                var frame = browser.GetFrameByIdentifier(id);
#endif
                if (frame != null && frame.IsValid && !frame.IsMain && SitePolicy.AssistantFrame(Web.AutomationController.FrameUrl(frame))) return frame;
                frame?.Dispose();
            }
            return null;
        }
        private async Task<string> AssistantQaEvalAsync(string script)
        {
            using (var frame = AssistantQaFrameOf())
            {
                if (frame == null) return "";
                var answer = await frame.EvaluateScriptAsync(script, timeout: TimeSpan.FromSeconds(3));
                return answer.Success && answer.Result != null ? answer.Result.ToString() : "";
            }
        }
        private async Task AssistantQaAsync(string qa, List<string> results)
        {
#if LEGACY_ENGINE
            // Legacy's Chromium 109 never admits the assistant frame (SitePolicy.ChildFrame): the frame stays empty and
            // no assistant script runs in it. The step checks that refusal and finishes as done.
            var language = prefs.Language;
            try
            {
                main.LoadHtml(AssistantQaPage(SitePolicy.AssistantOrigin + "/student?embed=1"), SitePolicy.Origin + "/student/bachelor/"); await WaitQaPresentationAsync(); await ApplyPresentationAsync();
                await Task.Delay(800);
                var frame = await WaitForAsync("(function(){var f=document.getElementById('qa-frame');if(!f)return 'missing';try{var w=f.contentWindow,d=f.contentDocument;if(!w||!d||w.location.href!=='about:blank')return 'navigated';return !w.__univerAssistantFrame&&!d.querySelector('style[data-univer-assistant]')&&!d.querySelector('.brand-title')?'bare':'scripted';}catch(_){return 'loaded';}})()", 4000);
                using (var admitted = AssistantQaFrameOf())
                    Check(frame == "bare" && admitted == null, "Legacy refuses the assistant frame: it stays unloaded and no assistant script runs in it (" + frame + ")", results);
                await FixesShotAsync(qa, "assistant-legacy.png");
            }
            finally
            {
                prefs.Language = language; await RefreshDocumentScriptsAsync();
            }
            return;
#else
            if (main.ResourceRequestHandlerFactory == null) main.ResourceRequestHandlerFactory = new ResourceRequestHandlerFactory();
            var factory = (ResourceRequestHandlerFactory)main.ResourceRequestHandlerFactory;
            const string address = SitePolicy.AssistantOrigin + "/student?embed=1";
            factory.RegisterHandler(address, ResourceHandler.GetByteArray(AssistantQaFrame, Encoding.UTF8), "text/html", false);
            var language = prefs.Language; var theme = prefs.Theme;
            try
            {
                // A run of this step alone: the first page after start-up is shown before the reading layout is ready.
                main.LoadHtml(PolishShell("<p>QA</p>", true), SitePolicy.Origin + "/student/bachelor/"); await WaitQaPresentationAsync(); await ApplyPresentationAsync();
                foreach (var lang in new[] { "ru", "kz", "en" })
                {
                    if (prefs.Language != lang) { prefs.Language = lang; await RefreshDocumentScriptsAsync(); }
                    main.LoadHtml(AssistantQaPage(address, lang), SitePolicy.Origin + "/student/bachelor/"); await WaitQaPresentationAsync(); await ApplyPresentationAsync();
                    var send = "";
                    for (var i = 0; i < 40 && send.Length == 0; i++) { await Task.Delay(150); send = await AssistantQaEvalAsync("(function(){var s=document.querySelector('.send');return s&&document.querySelector('style[data-univer-assistant]')?s.textContent:''})()"); }
                    var expected = lang == "en" ? "Send" : lang == "kz" ? "Жіберу" : "Отправить";
                    var title = await AssistantQaEvalAsync("document.querySelector('.brand-subtitle').textContent+'|'+document.querySelector('#q').placeholder+'|'+getComputedStyle(document.body).fontFamily");
                    QaTrace("assistant " + lang + " " + send + " " + title);
                    Check(send == expected && !title.Contains("/") && title.Contains("Segoe UI"), "the assistant window loads beside the page and speaks the app language in the app's type (" + lang + ": " + send + ")", results);
                    if (lang == "ru")
                    {
                        // Nothing of the app reaches the frame: no automation, no Univer scripts, and the DevTools binding every
                        // frame of the target sees carries no key, so a message from the frame changes nothing (language here).
                        var bare = await AssistantQaEvalAsync("[typeof window.__univerAutomationV1,typeof window.__univerDesktop,typeof window.__univerShortcutsV1].join(',')");
                        Check(bare == "undefined,undefined,undefined", "the assistant frame gets no automation or page scripts (" + bare + ")", results);
                        await AssistantQaEvalAsync("(function(){try{window." + NativeChannel.Binding + "('univer-language:en')}catch(_){}return 'sent'})()"); await Task.Delay(400);
                        Check(prefs.Language == "ru", "a message from the assistant frame reaches nothing of the app", results);
                        var state = await WaitForAsync("(function(){var s=document.querySelector('.univer-app-assistant-state');return s&&s.hidden?'gone':''})()", 4000);
                        Check(state == "gone","a loaded assistant window leaves no «loading» state over it", results);
                        // Header, conversation and composer fill the window, the composer at its bottom edge, the field not resizable.
                        var layout = await AssistantQaEvalAsync("(function(){var c=document.querySelector('.composer').getBoundingClientRect(),h=document.querySelector('.hero').getBoundingClientRect(),q=document.querySelector('#q'),s=document.querySelector('.send').getBoundingClientRect();return Math.abs(c.bottom-innerHeight)<=1&&h.top<=1&&getComputedStyle(q).resize==='none'&&Math.abs(q.getBoundingClientRect().bottom-s.bottom)<=1&&Math.abs(q.getBoundingClientRect().top-s.top)<=1&&s.right<=innerWidth?'laid':c.bottom+'/'+innerHeight+'/'+getComputedStyle(q).resize})()");
                        Check(layout == "laid", "the assistant window keeps the composer at its bottom edge with the field and Send on one line (" + layout + ")", results);
                        await FixesShotAsync(qa, "assistant-ru.png");
                        prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync(); await ApplyPresentationAsync(); await Task.Delay(600);
                        var dark = "";
                        for (var i = 0; i < 20 && dark != "dark"; i++) { await Task.Delay(100); dark = await AssistantQaEvalAsync("document.documentElement.classList.contains('univer-dark')&&getComputedStyle(document.querySelector('.chat')).backgroundColor==='rgb(21, 25, 30)'?'dark':getComputedStyle(document.querySelector('.chat')).backgroundColor"); }
                        Check(dark == "dark", "an open assistant window follows the app's dark theme (" + dark + ")", results);
                        await FixesShotAsync(qa, "assistant-dark.png");
                        prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); await ApplyPresentationAsync();
                    }
                }
                // A frame the policy refuses (another page of that host) stays empty: the page says it is loading instead of white.
                prefs.Language = "ru"; await RefreshDocumentScriptsAsync();
                main.LoadHtml(AssistantQaPage(SitePolicy.AssistantOrigin + "/admin"), SitePolicy.Origin + "/student/bachelor/"); await WaitQaPresentationAsync(); await ApplyPresentationAsync();
                var loading = await WaitForAsync("(function(){var s=document.querySelector('.univer-app-assistant-state');return s&&!s.hidden&&/загружается/.test(s.textContent)?'loading':''})()", 4000);
                Check(loading == "loading", "an assistant frame that does not load shows «Помощник загружается…» over it, not a blank sheet", results);
                await FixesShotAsync(qa, "assistant-loading.png");
            }
            finally
            {
                prefs.Language = language; prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync();
                factory.UnregisterHandler(address);
            }
#endif
        }
    }
}
