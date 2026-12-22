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
        // A journal whose graded cells carry the teacher's label, as the site writes it (seen on 10 Dec 2026), for the
        // course whose syllabus RegisterSyllabusPages serves: the list under each class type names the topic and maximum.
        private static string JournalWorksFixture()
        {
            Func<string, string, string> lesson = (name, cells) => "<tr><td class='lt'></td><td class='ts'><a class='lt' href='/student/attendance/show/123/2026/1'>" + name + " — Учителева А. П. (Русский)</a></td><td class='rt'></td></tr>" +
                "<tr><td colspan='3'><div class='inner'><table class='inner'>" + cells + "</table></div></td></tr>";
            return "<table class='wrappertable'><tr id='l4'><td class='center'><table class='mt'><tr><td class='ct'>Журнал посещений и успеваемости</td></tr>" +
                "<tr><td class='ct'>Политология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>" +
                lesson("лекция", "<tr><th rowspan='2'>РК1 (100)</th><th>29.09</th><th>06.10</th><th>Сумма</th></tr><tr><td title='лекция 3'>н</td><td title='лекция 4'>1</td><td>1</td></tr>") +
                lesson("семинар", "<tr><th rowspan='2'>РК1 (100)</th><th>07.10</th><th>02.12</th><th>Сумма</th></tr><tr><td title='семинар 4'>6</td><td title='семинар 13'>5</td><td>11</td></tr>") +
                "<tr><td class='ct'><b>РК1 (100): </b>12 <b>РК2 (100): </b>0</td></tr></table></td></tr></table>";
        }
        private async Task JournalWorksQaAsync(string qa, List<string> results)
        {
            const string heading = "";
            // A run of this step alone has had no LoadHtml yet: the factory the fixture pages go into is made here.
            if (main.ResourceRequestHandlerFactory == null) main.ResourceRequestHandlerFactory = new ResourceRequestHandlerFactory();
            RegisterSyllabusPages();
            var theme = prefs.Theme; var size = Size;
            const string clear = "localStorage.removeItem('univer.desktop.syllabus.v1');localStorage.removeItem('univer.desktop.syllabus-own.v1');sessionStorage.removeItem('univer.desktop.attendance-kind.v1');sessionStorage.removeItem('univer.desktop.attendance-course.v1:'+location.pathname);'clear'";
            Func<Task<string>> open = async () =>
            {
                main.LoadHtml(heading + JournalWorksFixture(), SitePolicy.Origin + "/student/attendance/full/2026/1"); await WaitQaPresentationAsync();
                var until = DateTime.UtcNow.AddSeconds(12); var state = "";
                while (DateTime.UtcNow < until && (state = await AutomationController.EvaluateAsync(main, "(function(){var n=document.querySelector('.univer-app-work-note');return n?n.dataset.state:'none'})()") ?? "") != "ready") await Task.Delay(150);
                await AutomationController.EvaluateAsync(main, "(function(){var t=document.querySelector('.univer-app-attendance-details-toggle[aria-expanded=false]');if(t)t.click();return 'open'})()");
                await Task.Delay(200);
                return state;
            };
            const string rows = "(function(){return Array.from(document.querySelectorAll('.univer-app-work')).map(function(li){return [li.querySelector('.univer-app-work-name').textContent,li.querySelector('.univer-app-work-date').textContent," +
                "(li.querySelector('.univer-app-work-topic')||{textContent:''}).textContent.slice(0,40),li.querySelector('.univer-app-work-score').textContent].join('/')}).join('|')})()";
            // Each row lies inside the window, and the topic keeps 4.5:1 against what is behind it.
            const string looks = "(function(){var lum=function(c){var v=c.match(/[\\d.]+/g).map(Number).slice(0,3).map(function(x){x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]};" +
                "var ratio=function(n){var back='',e=n;while(e&&!back){var c=getComputedStyle(e).backgroundColor;if(!/rgba\\(.*,\\s*0\\)|transparent/.test(c))back=c;e=e.parentElement}var f=lum(getComputedStyle(n).color),g=lum(back||'rgb(255,255,255)');return (Math.max(f,g)+.05)/(Math.min(f,g)+.05)};" +
                "var items=Array.from(document.querySelectorAll('.univer-app-work')),inside=items.length&&items.every(function(li){var r=li.getBoundingClientRect();return r.height>0&&r.left>=0&&r.right<=innerWidth+1});" +
                "var low=Math.min.apply(null,Array.from(document.querySelectorAll('.univer-app-work-topic,.univer-app-work-date,.univer-app-work-score small')).map(ratio));if(items[0])window.scrollTo({top:scrollY+items[0].getBoundingClientRect().top-170,behavior:'instant'});" +
                "var out=items.filter(function(li){var r=li.getBoundingClientRect();return !(r.height>0&&r.left>=0&&r.right<=innerWidth+1)}).map(function(li){var r=li.getBoundingClientRect();return Math.round(r.left)+'-'+Math.round(r.right)});" +
                "return (inside&&document.documentElement.scrollWidth<=innerWidth+2)+'|'+low.toFixed(2)+'|'+innerWidth+'/'+document.documentElement.scrollWidth+'/'+items.length+'/'+out.join(',')})()";
            Func<string, Task> look = async name =>
            {
                await Task.Delay(250);
                var seen = (await AutomationController.EvaluateAsync(main, looks) ?? "").Split('|'); double ratio = 0;
                QaTrace("journal-works " + name + " " + string.Join("|", seen));
                Check(seen.Length >= 2 && seen[0] == "true" && double.TryParse(seen[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out ratio) && ratio >= 4.5,
                    "graded work rows fit the window and their topic, date and maximum keep 4.5:1 contrast (" + name + ": " + string.Join("|", seen) + ")", results);
                using (var client = main.GetDevToolsClient()) File.WriteAllBytes(Path.Combine(qa, "journal-works-" + name + ".png"), (await client.Page.CaptureScreenshotAsync()).Data);
            };
            try
            {
                main.LoadHtml(heading, SitePolicy.Origin + "/student/attendance/full/2026/1"); await WaitQaPresentationAsync();
                await AutomationController.EvaluateAsync(main, clear);
                var state = await open();
                var listed = await AutomationController.EvaluateAsync(main, rows);
                QaTrace("journal-works " + state + " " + listed);                Check(state == "ready" && listed == "Лекция 3/29.09//нпропуск|Лекция 4/06.10/Политическая власть и её источники/1из 1|Семинар 4/07.10/" + SyllabusLong.Substring(0, 40) + "/6из 7|Семинар 13/02.12//5",
                    "each grade starts with its class kind and number, then the date, the topic and maximum from the student's own syllabus (nothing where the syllabus has no such class); an absence is a row of its own, in class order", results);
                Check(await AutomationController.EvaluateAsync(main, "(function(){var n=document.querySelector('.univer-app-work-note'),t=document.querySelectorAll('.univer-app-work-topic')[1];return n.textContent.indexOf('Где темы нет')>=0&&t.title.length>300&&/…$/.test(t.textContent)&&t.textContent.length<=221&&document.querySelectorAll('.univer-app-works').length===1?'note':''})()") == "note",
                    "the course says once that the topics come from its syllabus and why a grade has none, and a cut topic keeps the whole text in its tooltip", results);
                Check(await AutomationController.EvaluateAsync(main, "(function(){var p=Array.from(document.querySelectorAll('.univer-app-works-period')).map(function(n){return n.textContent}).join('|'),t=document.querySelector('table.inner');return p+'/'+!!t.closest('[hidden]')+'/'+document.querySelector('.univer-app-attendance-grid-toggle').textContent})()") == "РК1сумма 12 из 100/true/Показать сетку журнала",
                    "the grades sit under their control period with its total, and the site's grid waits behind a button", results);
                await look("light");
                var lit = await AutomationController.EvaluateAsync(main, "(function(){document.querySelector('.univer-app-attendance-grid-toggle').click();if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();document.querySelectorAll('li.univer-app-work').forEach(function(n){n.dispatchEvent(new MouseEvent('mouseleave'))});var li=document.querySelectorAll('li.univer-app-work')[2];li.dispatchEvent(new MouseEvent('mouseenter'));var all=document.querySelectorAll('td.univer-app-work-lit'),c=all.length===1?all[0]:null,r=c&&c.getBoundingClientRect();if(c)window.scrollTo({top:scrollY+r.top-200,behavior:'instant'});return c&&r.height>0?c.title+'/'+(getComputedStyle(c).boxShadow.indexOf('inset')>=0)+'/'+document.querySelector('.univer-app-attendance-grid-toggle').getAttribute('aria-expanded'):'none'})()");
                QaTrace("journal-works grid " + lit);
                Check(lit == "семинар 4/true/true", "the grid opens from its button and pointing at a row lights that row's cell", results);
                await Task.Delay(200);
                using (var client = main.GetDevToolsClient()) File.WriteAllBytes(Path.Combine(qa, "journal-works-grid.png"), (await client.Page.CaptureScreenshotAsync()).Data);
                await AutomationController.EvaluateAsync(main, "(function(){document.querySelectorAll('li.univer-app-work')[2].dispatchEvent(new MouseEvent('mouseleave'));document.querySelector('.univer-app-attendance-grid-toggle').click();return 'shut'})()");
                Size = MinimumSize; await look("narrow");
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open();
                await look("dark");
                prefs.Readable = false; await ApplyPresentationAsync();
                var restored = await WaitForAsync("!document.querySelector('.univer-app-works,.univer-app-work-note')?'restored':''", 3000);
                if (restored != "restored") QaTrace("journal-works original " + await AutomationController.EvaluateAsync(main, "document.querySelectorAll('.univer-app-works').length+'/'+document.querySelectorAll('.univer-app-work-note').length+'/'+document.documentElement.className"));
                Check(restored == "restored", "Original view removes the graded work lists", results);
                prefs.Readable = true; await ApplyPresentationAsync();
            }
            finally
            {
                await AutomationController.EvaluateAsync(main, clear);
                if (prefs.Theme != theme) { prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); }
                Size = size;
            }
        }
    }
}
