using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using CefSharp;
using Univer.Desktop.Core;
using Univer.Desktop.Web;

namespace Univer.Desktop.UI
{
    internal sealed partial class MainForm
    {
        // Fixture pages for the document viewer: CreateBrowser gives a new viewer this factory while a QA step sets it.
        private ResourceRequestHandlerFactory viewerPagesForQa;

        // The record book's grade table as the site prints it (shape seen live on 13 Dec 2026); names and scores made up.
        private static string RecordBookFixture()
        {
            Func<string[], string> row = cells => "<tr>" + string.Concat(Array.ConvertAll(cells, c => "<td class='transcript'>" + c + "</td>")) + "</tr>";
            Func<string, string> term = title => "<tr><td colspan='11' class='transcript'>" + title + "</td></tr>";
            return "<!doctype html><html><head><meta charset='utf-8'><title>Зачётная книжка</title></head><body><div class='noprint'><a href='/student/recbook/2/'>[ru]</a></div>" +
                "<table><tr><td>Ф.И.О.</td><td>Студент Тестовый</td></tr></table><table style='width:100%'><tbody>" +
                "<tr><td class='transcript'>№</td><td class='transcript'>Наименование дисциплины</td><td class='transcript'>Кол-во кредитов</td><td class='transcript'>РК, %</td><td class='transcript'>МТ</td>" +
                "<td class='transcript'>ФИО преподавателя</td><td class='transcript'>ПА, %</td><td class='transcript'>Дата</td><td class='transcript'>ФИО экзаменатора</td><td class='transcript' colspan='2'>Оценка</td></tr>" +
                row(new[] { "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11" }) +
                term("1 Семестр") + row(new[] { "1", "Социология", "2", "54", "0", "Тестов А. А.", "36", "10.01.2027", "Пример Б. Б.", "90", "A-" }) +
                row(new[] { "2", "Психология и межкультурная коммуникация в профессиональной среде", "5", "44", "0", "Иванова В. В.", "18", "12.01.2027", "Пример Б. Б.", "62", "C" }) +
                row(new[] { "3", "Математический анализ", "5", "40", "0", "Сидоров Г. Г.", "35", "14.01.2027", "Пример Б. Б.", "75", "B" }) +
                term("2 Семестр") + row(new[] { "1", "Философия", "3", "50", "0", "Тестов А. А.", "30", "05.06.2027", "Пример Б. Б.", "80", "B" }) +
                row(new[] { "2", "Физическая культура", "2", "30", "0", "Кенес Д. Д.", "15", "07.06.2027", "Пример Б. Б.", "45", "F" }) +
                term("3 Семестр") + row(new[] { "1", "Культурология", "3", "", "", "", "", "", "", "", "" }) +
                "</tbody></table></body></html>";
        }
        // Record book: the sidebar entry opens it in the viewer under its own placeholder; years, terms and cards fit the window
        // in light, narrow and dark; muted words keep 4.5:1; Original brings the site's table back.
        private async Task RecordBookQaAsync(string qa, List<string> results)
        {
            var theme = prefs.Theme; var size = Size; var state = WindowState;
            viewerPagesForQa = new ResourceRequestHandlerFactory();
            viewerPagesForQa.RegisterHandler(SitePolicy.Origin + "/student/recbook/", ResourceHandler.GetByteArray(RecordBookFixture(), Encoding.UTF8), "text/html", false);
            const string read = "(function(){var b=document.querySelector('.univer-app-recbook');return b?Array.from(b.querySelectorAll('.univer-app-recbook-year-title')).map(function(n){return n.textContent}).join(',')+'|'+b.querySelectorAll('.univer-app-recbook-course').length:''})()";
            const string looks = "(function(){var lum=function(c){var v=c.match(/[\\d.]+/g).map(Number).slice(0,3).map(function(x){x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]};" +
                "var ratio=function(n){var back='',e=n;while(e&&!back){var c=getComputedStyle(e).backgroundColor;if(!/rgba\\(.*,\\s*0\\)|transparent/.test(c))back=c;e=e.parentElement}var f=lum(getComputedStyle(n).color),g=lum(back||'rgb(255,255,255)');return (Math.max(f,g)+.05)/(Math.min(f,g)+.05)};" +
                "var box=document.querySelector('.univer-app-recbook'),r=box&&box.getBoundingClientRect(),cards=box?Array.from(box.querySelectorAll('.univer-app-recbook-course')):[];" +
                "var inside=!!r&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&cards.every(function(c){var q=c.getBoundingClientRect(),g=c.querySelector('.univer-app-recbook-grade').getBoundingClientRect();return q.left>=r.left-1&&q.right<=r.right+1&&g.right<=q.right+1});" +
                "var table=Array.from(document.querySelectorAll('table')).find(function(t){return /Наименование дисциплины/.test(t.textContent)});" +
                "var low=box?Math.min.apply(null,Array.from(box.querySelectorAll('.univer-app-recbook-sum,.univer-app-recbook-label,.univer-app-recbook-parts,.univer-app-recbook-grade,.univer-app-recbook-name')).map(ratio)):0;" +
                "return (inside&&document.documentElement.scrollWidth<=innerWidth+2)+'|'+low.toFixed(2)+'|'+(table?table.getClientRects().length:-1)+'|'+innerWidth})()";
            Func<Task<string>> open = async () =>
            {
                CloseDocument(); var shapes = shownForQa = new List<string>();
                NavigateSection("/student/recbook/");
                var until = DateTime.UtcNow.AddSeconds(15); var seen = "";
                while (DateTime.UtcNow < until)
                {
                    if (document != null && document.IsBrowserInitialized && !document.IsLoading && (seen = await AutomationController.EvaluateAsync(document, read) ?? "").Length > 0) break;
                    await Task.Delay(150);
                }
                shownForQa = null;
                Check(document != null && !main.Visible && shapes.Contains("RecordBook"), "the record book opens in the viewer under its own placeholder (" + string.Join(",", shapes) + ")", results);
                return seen;
            };
            Func<string, Task> look = async name =>
            {
                await Task.Delay(400);
                var seen = (await AutomationController.EvaluateAsync(document, looks) ?? "").Split('|'); double ratio = 0;
                QaTrace("recbook " + name + " " + string.Join("|", seen));
                Check(seen.Length >= 3 && seen[0] == "true" && double.TryParse(seen[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out ratio) && ratio >= 4.5 && seen[2] == "0",
                    "record book cards fit the window, the site's table is out of sight and the words keep 4.5:1 (" + name + ": " + string.Join("|", seen) + ")", results);
                using (var client = document.GetDevToolsClient()) File.WriteAllBytes(Path.Combine(qa, "recbook-" + name + ".png"), (await client.Page.CaptureScreenshotAsync()).Data);
            };
            try
            {
                prefs.Readable = true; WindowState = System.Windows.Forms.FormWindowState.Normal; Size = new System.Drawing.Size(1360, 900); await Task.Delay(300);
                Check(recbookButton.Visible && recbookButton.Text == Strings.Get("recbook", prefs.Language), "the sidebar lists the record book", results);
                var seen = await open();
                QaTrace("recbook " + seen);
                Check(seen == "1 курс,2 курс|6", "the record book reads as two years with six course cards (" + seen + ")", results);
                Check(recbookButton.Selected, "the sidebar lights the record book while the viewer shows it", results);
                await look("light");
                Size = MinimumSize; await Task.Delay(500); await look("narrow");
                Size = new System.Drawing.Size(1360, 900);
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open(); await look("dark");
                prefs.Readable = false; await ApplyPresentationAsync();
                var until = DateTime.UtcNow.AddSeconds(4); var restored = "";
                while (DateTime.UtcNow < until && (restored = await AutomationController.EvaluateAsync(document, "(function(){var t=Array.from(document.querySelectorAll('table')).find(function(t){return /Наименование дисциплины/.test(t.textContent)});return !document.querySelector('.univer-app-recbook')&&t&&t.getClientRects().length>0?'restored':''})()") ?? "") != "restored") await Task.Delay(150);
                Check(restored == "restored", "Original view shows the site's record book table again", results);
                prefs.Readable = true; await ApplyPresentationAsync();
            }
            finally
            {
                viewerPagesForQa = null; shownForQa = null; CloseDocument();
                if (prefs.Theme != theme) { prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); }
                Size = size; WindowState = state; prefs.Readable = true;
            }
        }
        // Advisor: the sidebar entry opens /student/advicer/; the last term's teachers come from one read of the record book
        // (both pages served here) and stand under the advisor card in light, narrow and dark.
        private async Task AdvisorQaAsync(string qa, List<string> results)
        {
            var theme = prefs.Theme; var size = Size;
            if (main.ResourceRequestHandlerFactory == null) main.ResourceRequestHandlerFactory = new ResourceRequestHandlerFactory();
            var pages = (ResourceRequestHandlerFactory)main.ResourceRequestHandlerFactory;
            var cell = "<td class='transcript'>";
            var book = RecordBookFixture().Replace(cell + "Культурология</td>" + cell + "3</td>" + cell + "</td>" + cell + "</td>" + cell + "</td>",
                cell + "Культурология</td>" + cell + "3</td>" + cell + "</td>" + cell + "</td>" + cell + "Тестов А. А.</td>")
                + "";
            var advisor = "<!doctype html><html><head><meta charset='utf-8'></head><body><table class='wrappertable'><tr id='l4'><td><table class='inner'><tr><td class='left'></td><td class='center'>" +
                "<table class='mt'><tr class='top'><td class='lt'></td><td class='ct'>Эдвайзер</td><td class='rt'></td></tr><tr id='group_list'><td class='lt'></td><td class='tt'><div class='inner'><table class='inner'>" +
                "<tr><td><li>Ф.И.О.</li></td><td><b>Тестова Анна Сергеевна</b></td><td><li>E-mail</li></td><td>advisor@example.test</td></tr></table></div></td><td class='rt'></td></tr></table>" +
                "</td><td class='right'></td></tr></table></td></tr></table></body></html>";
            pages.RegisterHandler(SitePolicy.Origin + "/student/advicer/", ResourceHandler.GetByteArray(advisor, Encoding.UTF8), "text/html", false);
            pages.RegisterHandler(SitePolicy.Origin + "/student/recbook/", ResourceHandler.GetByteArray(book, Encoding.UTF8), "text/html", false);
            const string read = "(function(){var b=document.querySelector('section.univer-app-teachers');return b?b.querySelector('.univer-app-teachers-meta').textContent+'|'+Array.from(b.querySelectorAll('.univer-app-teacher-name')).map(function(n){return n.textContent}).join(',')+'|'+b.previousElementSibling.className:''})()";
            Func<Task<string>> open = async () =>
            {
                NavigateSection("/student/advicer/"); await WaitQaPresentationAsync();
                return await WaitForAsync(read, 8000);
            };
            var looks = FitsAndReads("section.univer-app-teachers", ".univer-app-teachers-title,.univer-app-teachers-meta,.univer-app-teacher-name,.univer-app-teacher-courses");
            try
            {
                prefs.Readable = true; Size = new System.Drawing.Size(1360, 900); await Task.Delay(300);
                Check(advisorButton.Visible && advisorButton.Text == Strings.Get("advisor", prefs.Language), "the sidebar lists the advisor", results);
                var seen = await open();
                QaTrace("advisor " + seen);
                if (seen == "") QaTrace("advisor state " + await AutomationController.EvaluateAsync(main, "(async function(){var r=await fetch('/student/recbook/',{credentials:'same-origin',redirect:'error'}).then(function(x){return x.status+':'+x.url},function(e){return 'err '+e});return !!document.querySelector('#l4 #group_list')+'|'+location.pathname+'|'+!!window.__univerRecordsV1+'|'+document.documentElement.className+'|'+r})()"));
                Check(seen.StartsWith("3 Семестр · По зачётной книжке|Тестов А. А.|") && System.Text.RegularExpressions.Regex.IsMatch(seen, @"\|(.* )?mt( .*)?$"), "the advisor page lists the last term's teacher right under the advisor card (" + seen + ")", results);
                Check(advisorButton.Selected, "the sidebar lights the advisor entry on its page", results);
                await LookQaAsync(qa, "advisor", "light", looks, results);
                Size = MinimumSize; await open(); await LookQaAsync(qa, "advisor", "narrow", looks, results);
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open(); await LookQaAsync(qa, "advisor", "dark", looks, results);
                prefs.Readable = false; await ApplyPresentationAsync();
                Check(await WaitForAsync("!document.querySelector('.univer-app-teachers')?'restored':''", 3000) == "restored", "Original view removes the teachers list", results);
                prefs.Readable = true; await ApplyPresentationAsync();
            }
            finally
            {
                pages.UnregisterHandler(SitePolicy.Origin + "/student/advicer/"); pages.UnregisterHandler(SitePolicy.Origin + "/student/recbook/");
                if (prefs.Theme != theme) { prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync(); }
                Size = size;
            }
        }
    }
}
