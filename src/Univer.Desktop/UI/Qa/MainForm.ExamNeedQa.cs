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
        // The exam calculator: a course named by the formula heading with both РК set, whose own syllabus (served by
        // RegisterSyllabusPages, «Итоговый контроль (экзамен) 40») gives the share, and one without РК2.
        private static string ExamNeedFixture()
        {
            Func<string, string> lesson = cells => "<tr><td class='lt'></td><td class='ts'><a class='lt' href='/student/attendance/show/123/2026/1'>семинар — Учителева А. П. (Русский)</a></td><td class='rt'></td></tr>" +
                "<tr><td colspan='3'><div class='inner'><table class='inner'>" + cells + "</table></div></td></tr>";
            return "<table class='wrappertable'><tr id='l4'><td class='center'><table class='mt'><tr><td class='ct'>Журнал посещений и успеваемости</td></tr>" +
                "<tr><td class='ct'>Политология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>" +
                lesson("<tr><th rowspan='2'>РК1 (100)</th><th>07.10</th><th>Сумма</th></tr><tr><td title='семинар 4'>6</td><td>6</td></tr>") +
                "<tr><td class='ct'><b>РК1 (100): </b>63 <b>РК2 (100): </b>82</td></tr>" +
                "<tr><td class='ct'>Культурология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>" +
                lesson("<tr><th rowspan='2'>РК1 (100)</th><th>07.10</th><th>Сумма</th></tr><tr><td title='семинар 5'>5</td><td>5</td></tr>") +
                "<tr><td class='ct'><b>РК1 (100): </b>91 <b>РК2 (100): </b>0</td></tr></table></td></tr></table>";
        }
        private async Task ExamNeedQaAsync(string qa, List<string> results)
        {
            if (main.ResourceRequestHandlerFactory == null) main.ResourceRequestHandlerFactory = new ResourceRequestHandlerFactory();
            RegisterSyllabusPages();
            var theme = prefs.Theme; var size = Size;
            const string clear = "localStorage.removeItem('univer.desktop.syllabus.v1');localStorage.removeItem('univer.desktop.syllabus-own.v1');localStorage.removeItem('univer.desktop.grade-goal.v1');'clear'";
            const string read = "(function(){var b=document.querySelectorAll('.univer-app-exam-need');return b.length+':'+Array.from(document.querySelectorAll('.univer-app-exam-need li')).map(function(li){return li.querySelector('.univer-app-exam-need-value').textContent+(li.dataset.univerGoal?'*':'')}).join('|')})()";
            Func<Task<string>> open = async () =>
            {
                main.LoadHtml(ExamNeedFixture(), SitePolicy.Origin + "/student/attendance/full/2026/1"); await WaitQaPresentationAsync();
                // The journal opens as a summary; the calculator stands in the opened course's card.
                await WaitForAsync("(function(){var b=document.querySelector('.univer-app-attendance-overview li button');if(b)b.click();return b?'opened':''})()", 4000);
                var until = DateTime.UtcNow.AddSeconds(12); var seen = "";
                while (DateTime.UtcNow < until && !(seen = await AutomationController.EvaluateAsync(main, read) ?? "").StartsWith("1:")) await Task.Delay(150);
                await AutomationController.EvaluateAsync(main, "(function(){var b=document.querySelector('.univer-app-exam-need');if(b)window.scrollTo({top:scrollY+b.getBoundingClientRect().top-220,behavior:'instant'});return 'shown'})()");
                await Task.Delay(250);
                return seen;
            };
            // The block lies inside the window and its muted words keep 4.5:1 against what is behind them.
            const string looks = "(function(){var lum=function(c){var v=c.match(/[\\d.]+/g).map(Number).slice(0,3).map(function(x){x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]};" +
                "var ratio=function(n){var back='',e=n;while(e&&!back){var c=getComputedStyle(e).backgroundColor;if(!/rgba\\(.*,\\s*0\\)|transparent/.test(c))back=c;e=e.parentElement}var f=lum(getComputedStyle(n).color),g=lum(back||'rgb(255,255,255)');return (Math.max(f,g)+.05)/(Math.min(f,g)+.05)};" +
                "var box=document.querySelector('.univer-app-exam-need'),r=box&&box.getBoundingClientRect(),cells=box?Array.from(box.querySelectorAll('li')):[];" +
                "var inside=!!r&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&cells.every(function(li){var c=li.getBoundingClientRect();return c.left>=r.left-1&&c.right<=r.right+1});" +
                "var low=box?Math.min.apply(null,Array.from(box.querySelectorAll('.univer-app-exam-need-title,.univer-app-exam-need-name,.univer-app-exam-need-value,.univer-app-exam-need-how')).map(ratio)):0;" +
                "return (inside&&document.documentElement.scrollWidth<=innerWidth+2)+'|'+low.toFixed(2)+'|'+innerWidth+'/'+(r?Math.round(r.width):0)})()";
            Func<string, Task> look = async name =>
            {
                await Task.Delay(250);
                var seen = (await AutomationController.EvaluateAsync(main, looks) ?? "").Split('|'); double ratio = 0;
                QaTrace("exam-need " + name + " " + string.Join("|", seen));
                Check(seen.Length >= 2 && seen[0] == "true" && double.TryParse(seen[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out ratio) && ratio >= 4.5,
                    "the exam calculator fits the course card and its words keep 4.5:1 contrast (" + name + ": " + string.Join("|", seen) + ")", results);
                using (var client = main.GetDevToolsClient()) File.WriteAllBytes(Path.Combine(qa, "exam-need-" + name + ".png"), (await client.Page.CaptureScreenshotAsync()).Data);
            };
            try
            {
                main.LoadHtml("", SitePolicy.Origin + "/student/attendance/full/2026/1"); await WaitQaPresentationAsync();
                await AutomationController.EvaluateAsync(main, clear);
                var seen = await open();
                QaTrace("exam-need " + seen);
                Check(seen == "1:50 из 100|67 из 100|не набрать",
                    "the course with РК1 63 and РК2 82 and a 40 % exam in its own syllabus needs 17 for 50 and 67 for 70, 90 is out of reach", results);
                await AutomationController.EvaluateAsync(main, "(function(){document.querySelector('.univer-app-attendance-courses button:last-child').click();return 'second'})()"); await Task.Delay(300);
                Check(await AutomationController.EvaluateAsync(main, read) == "0:", "the course without РК2 shows no exam calculator", results);
                await AutomationController.EvaluateAsync(main, "(function(){document.querySelectorAll('.univer-app-attendance-courses button')[1].click();return 'first'})()"); await Task.Delay(300);
                await AutomationController.EvaluateAsync(main, "(function(){document.querySelector('.univer-app-goal button[data-goal=good]').click();return 'goal'})()");
                Check(await AutomationController.EvaluateAsync(main, read) == "1:50 из 100|67 из 100*|не набрать", "the chosen goal's mark stands out", results);
                await look("light");
                // The summary sheet carries the same line.
                var sheet = await AutomationController.EvaluateAsync(main, "(function(){document.querySelector('.univer-app-attendance-report').click();var s=document.getElementById('univer-app-report'),e=s&&s.shadowRoot.querySelector('.exam');" +
                    "var out=e?Array.from(e.querySelectorAll('.need')).map(function(n){return n.lastChild.textContent+(n.classList.contains('goal')?'*':'')}).join('|'):'none';if(window.__univerReportV1)window.__univerReportV1.close();return out})()");
                QaTrace("exam-need sheet " + sheet);
                Check(sheet == "50 из 100|67 из 100*|не набрать", "the grade summary sheet shows what the exam needs", results);
                Size = MinimumSize; await open(); await look("narrow");
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open();
                await look("dark");
                prefs.Readable = false; await ApplyPresentationAsync();
                Check(await WaitForAsync("!document.querySelector('.univer-app-exam-need')?'restored':''", 3000) == "restored", "Original view removes the exam calculator", results);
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
