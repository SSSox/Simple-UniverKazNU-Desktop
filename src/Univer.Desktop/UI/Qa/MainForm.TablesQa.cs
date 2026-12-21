using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using CefSharp;
using CefSharp.DevTools.Input;
using Univer.Desktop.Core;
using Univer.Desktop.Web;

namespace Univer.Desktop.UI
{
    internal sealed partial class MainForm
    {
        // A score matrix with a merged heading, wider than any window: the kind of table the reading layout keeps as a table.
        private static string WideTableFixture()
        {
            var weeks = ""; var kinds = ""; var rows = "";
            for (var week = 1; week <= 6; week++) { weeks += "<th colspan='3'>Неделя " + week + "</th>"; kinds += "<th>Лекция</th><th>Семинар</th><th>СРО</th>"; }
            foreach (var name in new[] { "Социология", "Психология", "Культурология", "Философия" })
            {
                rows += "<tr><td>" + name + "</td>";
                for (var cell = 0; cell < 18; cell++) rows += "<td>" + (7 + cell % 4) + "</td>";
                rows += "</tr>";
            }
            return StudyPage(Panel(Row("<td class='ct'>Сводная таблица баллов</td>", "top") +
                Row("<td class='tt'><table class='inner' style='min-width:1500px'><tr><th rowspan='2'>Дисциплина</th>" + weeks + "</tr><tr>" + kinds + "</tr>" + rows + "</table></td>")));
        }
        // Wide tables (tables.js) in real Chromium: fitted to the column with the corner icon, the app hears when the pointer holds
        // the table (so its mouse hook lets Ctrl+wheel through), Ctrl+wheel zooms the table, a double click opens the view and
        // Escape brings the table back.
        private async Task WideTablesQaAsync(string qa, List<string> results)
        {
            var theme = prefs.Theme; var size = Size;
            Func<Task<string>> open = async () =>
            {
                main.LoadHtml(WideTableFixture(), SitePolicy.Origin + "/student/nominations/"); await WaitQaPresentationAsync();
                return await WaitForAsync("document.querySelector('table.univer-app-table-fitted')?'fit':''", 8000);
            };
            Func<Func<bool>, int, Task<bool>> until = async (condition, milliseconds) =>
            {
                var end = DateTime.UtcNow.AddMilliseconds(milliseconds);
                while (!condition() && DateTime.UtcNow < end) await Task.Delay(50);
                return condition();
            };
            try
            {
                prefs.Readable = true; Size = new System.Drawing.Size(1200, 860); await Task.Delay(300);
                Check(await open() == "fit", "a table wider than the column is drawn smaller to fit it", results);
                var fitted = await AutomationController.EvaluateAsync(main, "(function(){var t=document.querySelector('table.univer-app-table-fitted'),b=t.parentElement,i=document.querySelector('.univer-app-table-open');" +
                    "document.documentElement.style.scrollBehavior='auto';b.scrollIntoView({block:'center'});var r=b.getBoundingClientRect(),q=i?i.getBoundingClientRect():null;" +
                    "return parseFloat(t.style.zoom)<1&&b.scrollWidth<=b.clientWidth+1&&q&&q.right<=r.right+1&&q.right>=r.right-48&&q.top>=r.top-1&&q.top<=r.top+24&&!i.textContent?'corner':JSON.stringify({zoom:t.style.zoom,scroll:[b.scrollWidth,b.clientWidth],icon:q,box:r})})()");
                QaTrace("tables fit " + fitted);
                Check(fitted == "corner", "the fitted table does not scroll and its expand icon, without words, sits in its top right corner (" + fitted + ")", results);
                var cell = (await AutomationController.EvaluateAsync(main, "(function(){var r=document.querySelectorAll('table.univer-app-table-fitted td')[5].getBoundingClientRect();return Math.round(r.left+r.width/2)+','+Math.round(r.top+r.height/2)})()")).Split(',');
                int x = int.Parse(cell[0]), y = int.Parse(cell[1]);
                using (var client = main.GetDevToolsClient())
                {
                    await client.Input.DispatchMouseEventAsync(DispatchMouseEventType.MouseMoved, x, y);
                    Check(await until(() => pageWheel.Passes(main), 2000), "over a fitted table the page tells the app to let Ctrl+wheel through to it", results);
                    var before = await AutomationController.EvaluateAsync(main, "document.querySelector('table.univer-app-table-fitted').style.zoom");
                    for (var step = 0; step < 4; step++) await client.Input.DispatchMouseEventAsync(DispatchMouseEventType.MouseWheel, x, y, modifiers: 2, deltaX: 0, deltaY: -100);
                    var after = await WaitForAsync("(function(){var z=document.querySelector('table.univer-app-table-fitted').style.zoom;return z!=='" + before + "'?z:''})()", 2000);
                    QaTrace("tables wheel " + before + " -> " + after);
                    double was, now;
                    Check(double.TryParse(before, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out was) &&
                        double.TryParse(after, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out now) && now > was,
                        "Ctrl+wheel (a touchpad pinch) over the table zooms the table in place (" + before + " → " + after + ")", results);
                    await client.Input.DispatchMouseEventAsync(DispatchMouseEventType.MouseMoved, 4, 4);
                    Check(await until(() => !pageWheel.Passes(main), 2000), "off the table Ctrl+wheel zooms the whole app again", results);
                    await client.Input.DispatchMouseEventAsync(DispatchMouseEventType.MouseMoved, x, y);
                    foreach (var count in new[] { 1, 2 })
                        foreach (var type in new[] { DispatchMouseEventType.MousePressed, DispatchMouseEventType.MouseReleased })
                            await client.Input.DispatchMouseEventAsync(type, x, y, button: MouseButton.Left, clickCount: count);
                }
                var opened = await WaitForAsync("document.querySelector('.univer-app-table-viewer')?'open':''", 2000);
                Check(opened == "open", "a quick double click on the table opens it over the whole window", results);
                await Task.Delay(700);
                var view = await AutomationController.EvaluateAsync(main, "(function(){var s=document.querySelector('.univer-app-table-viewer-scroll'),t=s&&s.querySelector('table');if(!t)return 'none';var r=t.getBoundingClientRect();" +
                    "return s.scrollWidth<=s.clientWidth+1&&r.left>=0&&r.right<=innerWidth&&getComputedStyle(s).overflow!=='visible'?'whole':JSON.stringify({scroll:[s.scrollWidth,s.clientWidth],table:[r.left,r.right],overflow:getComputedStyle(s).overflow})})()");
                Check(view == "whole", "after its flight the whole table fits the view (" + view + ")", results);
                await FixesShotAsync(qa, "tables-open-light.png");
                FixesEscape();
                var closed = await WaitForAsync("!document.querySelector('.univer-app-table-viewer')&&document.querySelector('table.univer-app-table-fitted')?'home':''", 2000);
                Check(closed == "home", "Escape flies the table back into the page, fitted again", results);
                await FixesShotAsync(qa, "tables-page-light.png");

                prefs.Theme = ThemeChoice.Dark; ApplyTheme(); await RefreshDocumentScriptsAsync();
                await open();
                await AutomationController.EvaluateAsync(main, "(function(){var b=document.querySelector('table.univer-app-table-fitted').parentElement;b.scrollIntoView({block:'center'});return 'ok'})()");
                await FixesShotAsync(qa, "tables-page-dark.png");
                await AutomationController.EvaluateAsync(main, "document.querySelector('.univer-app-table-open').click();'open'");
                await Task.Delay(700); await FixesShotAsync(qa, "tables-open-dark.png");
                FixesEscape();
                Check(await WaitForAsync("!document.querySelector('.univer-app-table-viewer')?'home':''", 2000) == "home", "the dark view closes with Escape too", results);
            }
            finally
            {
                prefs.Theme = theme; ApplyTheme(); await RefreshDocumentScriptsAsync();
                Size = size; await Task.Delay(300);
            }
        }
    }
}
