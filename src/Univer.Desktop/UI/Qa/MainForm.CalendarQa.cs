using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using CefSharp;
using Univer.Desktop.Core;
using Univer.Desktop.Web;

namespace Univer.Desktop.UI
{
    internal sealed partial class MainForm
    {
        // Two courses of an autumn journal with graded and absent cells under dated headers (shape seen live on 10 Dec 2026);
        // names and scores made up.
        private static string GradeCalendarFixture()
        {
            Func<string, string[][], string> matrix = (period, columns) =>
            {
                var head = ""; var cells = "";
                foreach (var c in columns) { head += "<th>" + c[0] + "</th>"; cells += "<td title='" + c[1] + "'>" + c[2] + "</td>"; }
                return "<div class='inner'><table class='inner'><tr><th rowspan='2'>" + period + "</th>" + head + "<th>Сумма</th></tr><tr>" + cells + "<td>0</td></tr></table></div>";
            };
            Func<string, string, string> lesson = (name, table) => "<tr><td class='lt'></td><td class='ts'><a class='lt' href='/student/attendance/show/1/2026/1'>" + name + " - Преподаватель (Русский)</a></td><td class='rt'></td></tr>" +
                "<tr><td colspan='3'>" + table + "</td></tr>";
            Func<string, string, string, string> course = (name, lessons, total) => "<tr><td class='ct'>" + name + " ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>" + lessons +
                "<tr><td class='ct'><b>РК1 (100): </b>" + total + "</td></tr>";
            return "<table class='wrappertable'><tr id='l4'><td class='center'><table class='mt'><tr><td class='ct'>Журнал посещений и успеваемости</td></tr>" +
                course("История", lesson("семинар", matrix("РК1 (100)", new[] { new[] { "19.10", "семинар 2", "20" }, new[] { "23.10", "семинар 9", "7" }, new[] { "30.10", "семинар 3", "н" } })) +
                    lesson("СРО/СРОП", matrix("РК2 (100)", new[] { new[] { "05.11", "СРО/СРОП 8", "19" } })), "27") +
                course("Алгоритмы", lesson("семинар", matrix("РК1 (100)", new[] { new[] { "23.10", "семинар 4", "9" }, new[] { "10.11", "семинар 6", "нб" } })), "9") +
                "</table></td></tr></table>";
        }
        // The block lies inside the window and its words keep 4.5:1 against what is behind them.
        private static string FitsAndReads(string box, string words)
        {
            return "(function(){var lum=function(c){var v=c.match(/[\\d.]+/g).map(Number).slice(0,3).map(function(x){x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]};" +
                "var ratio=function(n){var back='',e=n;while(e&&!back){var c=getComputedStyle(e).backgroundColor;if(!/rgba\\(.*,\\s*0\\)|transparent/.test(c))back=c;e=e.parentElement}var f=lum(getComputedStyle(n).color),g=lum(back||'rgb(255,255,255)');return (Math.max(f,g)+.05)/(Math.min(f,g)+.05)};" +
                "var box=document.querySelector('" + box + "'),r=box&&box.getBoundingClientRect(),parts=box?Array.from(box.querySelectorAll('*')):[];" +
                "var inside=!!r&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&parts.every(function(n){var q=n.getBoundingClientRect();return !q.width||q.left>=r.left-1&&q.right<=r.right+1});" +
                "var low=box?Math.min.apply(null,Array.from(box.querySelectorAll('" + words + "')).map(ratio)):0;" +
                "return (inside&&document.documentElement.scrollWidth<=innerWidth+2)+'|'+low.toFixed(2)+'|'+innerWidth+'/'+(r?Math.round(r.width):0)})()";
        }
        private async Task LookQaAsync(string qa, string step, string name, string script, List<string> results)
        {
            await Task.Delay(300);
            var seen = (await AutomationController.EvaluateAsync(main, script) ?? "").Split('|'); double ratio = 0;
            QaTrace(step + " " + name + " " + string.Join("|", seen));
            Check(seen.Length >= 2 && seen[0] == "true" && double.TryParse(seen[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out ratio) && ratio >= 4.5,
                step + " fits the window and its words keep 4.5:1 contrast (" + name + ": " + string.Join("|", seen) + ")", results);
            using (var client = main.GetDevToolsClient()) File.WriteAllBytes(Path.Combine(qa, step + "-" + name + ".png"), (await client.Page.CaptureScreenshotAsync()).Data);
        }
        // Grades by date: folded with the term's count, opens on the latest month, a day lists that day's work across courses.
        private async Task GradeCalendarQaAsync(string qa, List<string> results)
        {
            var theme = prefs.Theme; var size = Size;
            const string read = "(function(){var m=document.querySelector('.univer-app-calendar-month'),meta=document.querySelector('.univer-app-calendar-count');return (meta?meta.textContent:'')+'|'+(m?m.textContent:'')+'|'+document.querySelectorAll('.univer-app-calendar-work').length})()";
            const string show = "(function(){var t=document.querySelector('.univer-app-calendar-toggle');if(!t)return '';if(t.getAttribute('aria-expanded')!=='true')t.click();" +
                "var d=document.querySelector('button[data-move=prev]');if(d&&!d.disabled)d.click();var day=document.querySelector('button[data-day=\"2026-10-23\"]');if(day)day.click();" +
                "var b=document.querySelector('.univer-app-calendar');window.scrollTo({top:scrollY+b.getBoundingClientRect().top-80,behavior:'instant'});return 'shown'})()";
            Func<Task<string>> open = async () =>
            {
                main.LoadHtml(GradeCalendarFixture(), SitePolicy.Origin + "/student/attendance/full/2026/1"); await WaitQaPresentationAsync();
                var folded = await WaitForAsync("(function(){var m=document.querySelector('.univer-app-calendar-count');return m&&!document.querySelector('.univer-app-calendar-body')?m.textContent:''})()", 8000);
                await AutomationController.EvaluateAsync(main, show);
                return folded + "|" + await AutomationController.EvaluateAsync(main, read);
            };
            var looks = FitsAndReads(".univer-app-calendar", ".univer-app-calendar-title,.univer-app-calendar-count,.univer-app-calendar-month,.univer-app-calendar-weekday,.univer-app-calendar-date,.univer-app-calendar-what,.univer-app-calendar-score");
            try
            {
                prefs.Readable = true; Size = new System.Drawing.Size(1360, 900); await Task.Delay(300);
                var seen = await open();
                QaTrace("grade-calendar " + seen);
                Check(seen == "4 оценки · 2 пропуска|4 оценки · 2 пропуска|Октябрь 2026|2", "the folded calendar counts the term; October's 23rd lists both courses' work (" + seen + ")", results);
                const string lines = "(function(){var n=Array.from(document.querySelectorAll('button.univer-app-calendar-day>span:first-child'));return n.length&&n.every(function(s){return s.getBoundingClientRect().height<=20})?'one line':n.map(function(s){return Math.round(s.getBoundingClientRect().height)}).join(',')})()";
                var line = await AutomationController.EvaluateAsync(main, lines);
                Check(line == "one line", "a day's number stays on one line (" + line + ")", results);
                await LookQaAsync(qa, "grade-calendar", "light", looks, results);
                Size = MinimumSize; await open(); await LookQaAsync(qa, "grade-calendar", "narrow", looks, results);
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open(); await LookQaAsync(qa, "grade-calendar", "dark", looks, results);
                prefs.Readable = false; await ApplyPresentationAsync();
                Check(await WaitForAsync("!document.querySelector('.univer-app-calendar')?'restored':''", 3000) == "restored", "Original view removes the grade calendar", results);
                prefs.Readable = true; await ApplyPresentationAsync();
            }
            finally
            {
                if (prefs.Theme != theme) { prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); }
                Size = size;
            }
        }
        // The debts page as the site lays out its study panels; rows made up.
        private static string DebtsFixture()
        {
            Func<string, string> panel = inner => "<table class='mt'><tr class='mid'><td class='lt'></td>" + inner + "<td class='rt'></td></tr></table>";
            return "<table class='wrappertable'><tr id='l4'><td><table class='inner'><tr><td class='left'></td><td class='center'>" +
                panel("<td class='ct'>Академические задолженности</td>") +
                panel("<td class='tt'><table class='inner'><tr><th>№</th><th>Дисциплина</th><th>Кред.</th><th>Букв.</th><th>Стоимость</th></tr>" +
                    "<tr><td>1</td><td>Психология</td><td>3</td><td>FX</td><td>99 000</td></tr><tr><td>2</td><td>Физика</td><td>5</td><td>F</td><td>165 000</td></tr></table></td>") +
                "</td><td class='right'></td></tr></table></td></tr></table>";
        }
        // Debts: the sidebar entry opens /student/fail/, the three debt pages share a switch and the debts page counts its list.
        private async Task DebtsQaAsync(string qa, List<string> results)
        {
            var theme = prefs.Theme; var size = Size;
            if (main.ResourceRequestHandlerFactory == null) main.ResourceRequestHandlerFactory = new ResourceRequestHandlerFactory();
            var pages = (ResourceRequestHandlerFactory)main.ResourceRequestHandlerFactory;
            pages.RegisterHandler(SitePolicy.Origin + "/student/fail/", ResourceHandler.GetByteArray("<!doctype html><html><head><meta charset='utf-8'></head><body>" + DebtsFixture() + "</body></html>", System.Text.Encoding.UTF8), "text/html", false);
            const string read = "(function(){var n=document.querySelector('nav.univer-app-debt-nav'),s=document.querySelector('.univer-app-debt-summary');return n&&s?Array.from(n.querySelectorAll('a')).map(function(a){return a.textContent+(a.getAttribute('aria-current')?'*':'')}).join(',')+'|'+s.textContent:''})()";
            Func<Task<string>> open = async () =>
            {
                NavigateSection("/student/fail/"); await WaitQaPresentationAsync();
                return await WaitForAsync(read, 8000);
            };
            var looks = FitsAndReads("#l4 td.center", ".univer-app-debt-nav a,.univer-app-debt-summary");
            try
            {
                prefs.Readable = true; Size = new System.Drawing.Size(1360, 900); await Task.Delay(300);
                Check(debtsButton.Visible && debtsButton.Text == Strings.Get("debts", prefs.Language), "the sidebar lists the debts", results);
                var seen = await open();
                QaTrace("debts " + seen);
                Check(seen == "Задолженности*,Пересдача FX,Договоры|Задолженностей: 2 · 8 кредитов", "the debts page has the switch and counts two debts of 8 credits (" + seen + ")", results);
                Check(debtsButton.Selected, "the sidebar lights the debts entry on its page", results);
                var start = await AutomationController.EvaluateAsync(main, "(function(){var n=document.querySelector('nav.univer-app-debt-nav a').getBoundingClientRect(),h=document.querySelector('.univer-app-debt-summary').getBoundingClientRect();return Math.abs(n.left-h.left)<=24?'start':Math.round(n.left)+'/'+Math.round(h.left)+'/'+(function(s){return s.marginLeft+' '+s.marginRight+' '+s.position+' '+s.left+' '+s.transform+' '+s.width})(getComputedStyle(document.querySelector('nav.univer-app-debt-nav')))})()");
                Check(start == "start", "the switch starts at the column's edge with the count (" + start + ")", results);
                await LookQaAsync(qa, "debts", "light", looks, results);
                Size = MinimumSize; await open(); await LookQaAsync(qa, "debts", "narrow", looks, results);
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open(); await LookQaAsync(qa, "debts", "dark", looks, results);
                prefs.Readable = false; await ApplyPresentationAsync();
                Check(await WaitForAsync("!document.querySelector('.univer-app-debt-nav,.univer-app-debt-summary')?'restored':''", 3000) == "restored", "Original view removes the debts switch and count", results);
                prefs.Readable = true; await ApplyPresentationAsync();
            }
            finally
            {
                pages.UnregisterHandler(SitePolicy.Origin + "/student/fail/");
                if (prefs.Theme != theme) { prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); }
                Size = size;
            }
        }
        // Sign-in pairs on Бакалавр: the Wi-Fi pair and an Office 365 pair in one cell (shape seen live on Android, 13 Dec 2026);
        // values made up. Both passwords stay hidden until shown; nothing is kept.
        private async Task CredentialsQaAsync(string qa, List<string> results)
        {
            var theme = prefs.Theme; var size = Size;
            const string fixture = "<table class='wrappertable'><tr id='l4'><td><table class='inner'><tr><td class='left'></td><td class='center'><table class='mt'><tr class='top'><td class='lt'></td><td class='ct'>Личные данные</td><td class='rt'></td></tr>" +
                "<tr class='mid'><td class='lt'></td><td class='tt' id='source'><div class='inner'><table class='inner'><tr><td>Доступ к Wi-Fi, print.kaznu.kz и Office 365. Логин для Wi-Fi: fixture_wifi<br>Пароль: fixture-pass1</td></tr>" +
                "<tr><td>Логин для Office 365: fixture@example.org<br>Пароль: fixture-pass2</td></tr></table></div></td><td class='rt'></td></tr></table></td><td class='right'></td></tr></table></td></tr></table>";
            const string read = "(function(){var p=document.querySelector('#source .univer-app-credentials');if(!p)return '';p.scrollIntoView({block:'center',behavior:'instant'});return Array.from(p.querySelectorAll('.univer-app-credential-account')).map(function(n){return n.textContent}).join(',')+'|'+p.querySelectorAll('.univer-app-credential-hidden').length+'|'+(/fixture-pass/.test(p.textContent)?'shown':'hidden')+'|'+(Array.from(p.querySelectorAll('.univer-app-credential-hidden')).every(function(n){return n.getBoundingClientRect().height<=26})?'one line':'wraps')})()";
            Func<Task<string>> open = async () =>
            {
                main.LoadHtml(fixture, SitePolicy.Origin + "/student/bachelor/"); await WaitQaPresentationAsync();
                return await WaitForAsync(read, 8000);
            };
            var looks = FitsAndReads("#source .univer-app-credentials", ".univer-app-credential-label,.univer-app-credential-value,.univer-app-credential-account,.univer-app-credential-button");
            try
            {
                prefs.Readable = true; Size = new System.Drawing.Size(1360, 900); await Task.Delay(300);
                var seen = await open();
                QaTrace("credentials " + seen);
                Check(seen == "Office 365|2|hidden|one line", "the Wi-Fi and Office 365 accounts are both shown with their passwords hidden on one line (" + seen + ")", results);
                await LookQaAsync(qa, "credentials", "light", looks, results);
                Size = MinimumSize; await open(); await LookQaAsync(qa, "credentials", "narrow", looks, results);
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open(); await LookQaAsync(qa, "credentials", "dark", looks, results);
                var kept = await AutomationController.EvaluateAsync(main, "(function(){for(var i=0;i<localStorage.length;i++){var v=localStorage.getItem(localStorage.key(i))||'';if(/fixture-pass|fixture_wifi/.test(v))return 'kept'}return 'none'})()");
                Check(kept == "none", "no sign-in value is kept in the page's storage", results);
                prefs.Readable = false; await ApplyPresentationAsync();
                Check(await WaitForAsync("!document.querySelector('.univer-app-credentials')?'restored':''", 3000) == "restored", "Original view takes the sign-in panel away", results);
                prefs.Readable = true; await ApplyPresentationAsync();
            }
            finally
            {
                if (prefs.Theme != theme) { prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); }
                Size = size;
            }
        }
    }
}
