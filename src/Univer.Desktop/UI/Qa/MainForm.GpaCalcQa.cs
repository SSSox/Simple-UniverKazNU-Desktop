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
        // /my/calculatorgpa/ as seen live on 10 Dec 2026: six empty rows, the site's own calculateGPA, the scale beside it.
        private static string GpaCalcFixture()
        {
            var options = new StringBuilder("<option value='' data-gpa='0' selected>--</option>");
            foreach (var pair in new[] { "4|A", "3,67|A-", "3,33|B+", "3|B", "2,67|B-", "2,33|C+", "2|C", "1,67|C-", "1,33|D+", "1|D", "0|F" })
            {
                var part = pair.Split('|'); options.Append("<option value='" + part[0] + "' data-gpa='" + part[0] + "'>" + part[0] + " (" + part[1] + ")</option>");
            }
            var row = "<tr><td colspan='2'><input style='width:100%;' type='text'></td><td colspan='2'><input class='credit-input' style='width:100%;' type='number'></td><td colspan='2'><select class='mark-select' style='width:100%;'>" + options + "</select></td></tr>";
            var rows = new StringBuilder(); for (var i = 0; i < 6; i++) rows.Append(row);
            var scale = new StringBuilder("<tr><th>Оценка по буквенной системе</th><th>Цифровой эквивалент баллов</th><th>%-ное содержание</th><th>Оценка по традиционной системе</th></tr>");
            foreach (var line in new[] { "A|4,0|95-100|Отлично", "A-|3,67|90-94|", "B+|3,33|85-89|Хорошо", "B|3,0|80-84|", "B-|2,67|75-79|", "C+|2,33|70-74|", "C|2,0|65-69|Удовлетворительно", "C-|1,67|60-64|", "D+|1,33|55-59|", "D|1,0|50-54|", "FX|0,5|25-49|Неудовлетворительно", "F|0|0-24|" })
                scale.Append("<tr><td>" + line.Replace("|", "</td><td>") + "</td></tr>");
            const string script = "<script>document.addEventListener('DOMContentLoaded',function(){var table=document.getElementById('gpa-table'),result=document.getElementById('resultCell');" +
                "var num=function(v){var s=String(v==null?'':v).trim();if(s==='')return NaN;s=s.replace(',','.').replace(/[^0-9.\\-]/g,'');return s===''?NaN:Number(s)};" +
                "function calc(){var w=0,c=0;table.querySelectorAll('tr').forEach(function(r){var k=r.querySelector('.credit-input'),s=r.querySelector('.mark-select');if(!k||!s)return;var n=num(k.value);if(!isFinite(n)||n<=0)return;" +
                "var o=s.options[s.selectedIndex],g=num(o?(o.getAttribute('data-gpa')||o.value):'');if(!isFinite(g)||g<=0)return;w+=g*n;c+=n});result.textContent=(c>0?w/c:0).toFixed(2)}" +
                "table.querySelectorAll('.credit-input,.mark-select').forEach(function(e){e.addEventListener('input',calc);e.addEventListener('change',calc)});calc()});</script>";
            return StudyPage(Panel(Row("<td class='ct'>Калькулятор GPA</td>", "top") +
                Row("<td class='tt'><table><tr><td style='width:50%; vertical-align:top;'><table id='gpa-table' class='inner' style='width:100%;'><tr><th colspan='2'>Дисциплина</th><th colspan='2'>Количество кредитов</th><th colspan='2'>Оценка</th></tr>" + rows +
                    "</table><div style='margin-top:10px; font-size:1.5em; font-weight:bold; color:#666666; background-color:#99BBE8; padding:6px 12px; border-radius:6px;'><b>Общий GPA:</b> <span id='resultCell'>0.00</span></div></td>" +
                    "<td style='width:50%; vertical-align:top;'><table class='inner'>" + scale + "</table></td></tr></table></td>"))) + script;
        }
        private async Task GpaCalcQaAsync(string qa, List<string> results)
        {
            if (main.ResourceRequestHandlerFactory == null) main.ResourceRequestHandlerFactory = new ResourceRequestHandlerFactory();
            var factory = (ResourceRequestHandlerFactory)main.ResourceRequestHandlerFactory;
            factory.RegisterHandler(SitePolicy.Origin + "/student/attestation/", ResourceHandler.GetByteArray("<!doctype html><meta charset='utf-8'>" + AttestationFixture(false), Encoding.UTF8), "text/html", false);
            var theme = prefs.Theme; var size = Size;
            Func<Task<string>> open = async () =>
            {
                main.LoadHtml(GpaCalcFixture(), SitePolicy.Origin + "/my/calculatorgpa/"); await WaitQaPresentationAsync();
                return await WaitForAsync("document.querySelector('.univer-app-gpa-fill')&&document.querySelectorAll('.univer-app-gpa-score').length===6?'ready':''", 8000);
            };
            Func<Task<string>> fill = async () =>
            {
                var at = await FixesEvalAsync("(function(){var b=document.querySelector('.univer-app-gpa-fill');if(!b)return '';document.documentElement.style.scrollBehavior='auto';b.scrollIntoView({block:'center'});var r=b.getBoundingClientRect();return Math.round(r.left+r.width/2)+','+Math.round(r.top+r.height/2)})()");
                var point = at.Split(',');
                if (point.Length != 2) return "no button";
                using (var client = main.GetDevToolsClient()) await PressQaPointAsync(client, int.Parse(point[0]), int.Parse(point[1]), "document.querySelector('.univer-app-gpa-status').dataset.state!==undefined");
                return await WaitForAsync("(function(){var s=document.querySelector('.univer-app-gpa-status');return s&&s.dataset.state?s.dataset.state:''})()", 8000);
            };
            const string table = "(function(){return Array.from(document.querySelectorAll('#gpa-table tr')).filter(function(r){return r.querySelector('.credit-input')}).slice(0,6).map(function(r){return [r.querySelector('input[type=text]').value,r.querySelector('.credit-input').value,r.querySelector('.mark-select').value,r.querySelector('.univer-app-gpa-note').dataset.state].join('/')}).join('|')+'#'+document.getElementById('resultCell').textContent+'#'+document.querySelector('.univer-app-gpa-credits').textContent})()";
            // Rows and the total lie inside the window, the page does not scroll sideways, and the notes keep 4.5:1.
            const string looks = "(function(){var lum=function(c){var v=c.match(/[\\d.]+/g).map(Number).slice(0,3).map(function(x){x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]};" +
                "var ratio=function(n){var back='',e=n;while(e&&!back){var c=getComputedStyle(e).backgroundColor;if(!/rgba\\(.*,\\s*0\\)|transparent/.test(c))back=c;e=e.parentElement}var f=lum(getComputedStyle(n).color),g=lum(back||'rgb(255,255,255)');return (Math.max(f,g)+.05)/(Math.min(f,g)+.05)};" +
                "var parts=Array.from(document.querySelectorAll('.univer-app-gpa-extra,.univer-app-gpa-tools')).filter(function(n){return n.getClientRects().length}),inside=parts.length>0&&parts.every(function(n){var r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1});" +
                "var low=Math.min.apply(null,Array.from(document.querySelectorAll('.univer-app-gpa-note:not(:empty),.univer-app-gpa-status:not(:empty),.univer-app-gpa-credits:not([hidden])')).map(ratio));" +
                "var t=document.getElementById('gpa-table');window.scrollTo({top:scrollY+t.getBoundingClientRect().top-120,behavior:'instant'});" +
                "return (inside&&document.documentElement.scrollWidth<=innerWidth+2)+'|'+low.toFixed(2)})()";
            Func<string, Task> look = async name =>
            {
                await Task.Delay(250);
                var seen = (await AutomationController.EvaluateAsync(main, looks) ?? "").Split('|'); double ratio = 0;
                QaTrace("gpa-calc " + name + " " + string.Join("|", seen));
                Check(seen.Length == 2 && seen[0] == "true" && double.TryParse(seen[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out ratio) && ratio >= 4.5,
                    "the GPA calculator's rows fit the window and its notes keep 4.5:1 contrast (" + name + ")", results);
                using (var client = main.GetDevToolsClient()) File.WriteAllBytes(Path.Combine(qa, "gpa-calc-" + name + ".png"), (await client.Page.CaptureScreenshotAsync()).Data);
            };
            try
            {
                // As in journal-works: the first page of a run of this step alone gets the reading layout only after one load.
                main.LoadHtml("", SitePolicy.Origin + "/my/calculatorgpa/"); await WaitQaPresentationAsync();
                var state = await open();
                QaTrace("gpa-calc open " + state + " " + await AutomationController.EvaluateAsync(main, "location.pathname+'/'+!!document.getElementById('gpa-table')+'/'+document.querySelectorAll('.univer-app-gpa-score').length+'/'+!!document.querySelector('.univer-app-gpa-scale-toggle')+'/'+!!window.__univerGpaV1+'/'+document.documentElement.className"));
                Check(state == "ready" && await AutomationController.EvaluateAsync(main, "(function(){var t=document.querySelector('.univer-app-gpa-scale-toggle');return t&&t.getAttribute('aria-expanded')==='false'&&document.querySelector('table[data-univer-gpa-folded]').getClientRects().length===0?'folded':''})()") == "folded",
                    "the GPA calculator offers «Обновить из аттестации» and folds the grading scale", results);
                var filled = await WaitForAsync("(function(){var s=document.querySelector('.univer-app-gpa-status');return s&&s.dataset.state?s.dataset.state:''})()", 8000);
                var listed = await AutomationController.EvaluateAsync(main, table);
                QaTrace("gpa-calc " + filled + " " + listed);
                Check(filled == "done" && listed == "Алгоритмы и структуры данных/5/4/on|Дискретная математика/5/3,33/on|Иностранный язык (профессионально-ориентированный)/3/2,67/on|Физическая культура/2/1,67/on|Психология/3/1,67/current|///#2.94#из 18 кредитов",
                    "the calculator fills itself from the attestation when it opens: final letters, for a course without its exam the letter of its midterms so far (РК1 60, РК2 not set: C-, not the F of «Сумма»), and the site's own total counts them", results);
                Check(await fill() == "done" && await AutomationController.EvaluateAsync(main, "Array.from(document.querySelectorAll('#gpa-table tr')).filter(function(r){return r.querySelector('.credit-input')&&r.getClientRects().length}).length+'/'+!!document.querySelector('.univer-app-gpa-add:not([hidden])')") == "5/true",
                    "«Обновить из аттестации» reads again, empty rows stay out of sight and «Добавить дисциплину» is offered", results);
                var scored = await AutomationController.EvaluateAsync(main, "(function(){var r=Array.from(document.querySelectorAll('#gpa-table tr')).filter(function(r){return r.querySelector('.credit-input')})[4],s=r.querySelector('.univer-app-gpa-score');s.value='91';s.dispatchEvent(new Event('input',{bubbles:true}));return 'set'})()");
                var after = await WaitForAsync("document.getElementById('resultCell').textContent==='3.28'?document.querySelector('.univer-app-gpa-credits').textContent:''", 3000);
                Check(scored == "set" && after == "из 18 кредитов", "a score of 91 picks A- from the page's scale and the site counts it", results);
                await look("light");
                Size = MinimumSize; await look("narrow");
                Size = size;
                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open(); await fill();
                await look("dark");
                prefs.Readable = false; await ApplyPresentationAsync();
                var restored = await WaitForAsync("!document.querySelector('[class*=univer-app-gpa],[data-univer-gpa-folded]')?'restored':''", 3000);
                Check(restored == "restored", "Original view removes the calculator's additions", results);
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
