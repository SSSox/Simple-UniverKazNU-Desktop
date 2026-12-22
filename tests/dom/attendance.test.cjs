const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const common = fs.readFileSync('src/Univer.Desktop/Assets/page-common.js', 'utf8');
const overviewScript=fs.readFileSync('src/Univer.Desktop/Assets/overview.js','utf8');
const script=common+'\n'+overviewScript+'\n'+fs.readFileSync('src/Univer.Desktop/Assets/attendance.js','utf8');
function matrix(id,total,period='РК1 (100)') {return `<div class="inner"><table class="inner" id="${id}"><tr><th rowspan="2">${period}</th><th colspan="2">06.10</th><th></th><th>Сумма</th></tr><tr><td>2</td><td>3</td><td></td><td>${total}</td></tr></table></div>`;}
function lesson(id,name,total,period) {return `<tr id="section-${id}"><td class="lt"></td><td class="ts"><a id="label-${id}" class="lt" href="/student/attendance/show/123/2026/1">${name} - Преподаватель (Русский)</a><a class="rt syllabus-info" href="#">Интерактивный силлабус</a></td><td class="rt"></td></tr><tr><td colspan="3">${matrix(id,total,period)}</td></tr>`;}
const fixture=`<table><tr id="l4"><td><table class="mt"><tr><td class="ct">Журнал посещений и успеваемости</td></tr><tr><td class="ct" id="course-a">История ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>${lesson('lecture','лекция','10')}${lesson('seminar','семинар','26')}${lesson('sro','СРО/СРОП','15')}${lesson('sro2','СРС','5','РК2 (100)')}<tr><td class="ct" id="total-a"><b>РК1 (100): </b>51 <span></span><b>РК2 (100): </b>5</td></tr><tr><td class="ct" id="course-b">Язык ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>${lesson('seminar-b','семинар','8')}<tr><td class="ct" id="total-b"><b>РК1 (100): </b>8 <b>РК2 (100): </b>0</td></tr></table></td></tr></table>`;
function page(html=fixture,path='/student/attendance/full/2026/1') {
 const dom=new JSDOM(html,{url:'https://univer.kaznu.kz'+path,runScripts:'outside-only'});
 Object.defineProperty(dom.window.document,'readyState',{value:'complete',configurable:true});
 dom.window.eval(script);return {w:dom.window,d:dom.window.document,close:()=>dom.window.close()};
}
function visible(p,id) {return !p.d.getElementById(id).closest('[hidden]');}
function select(p,type) {p.d.querySelector(`[data-kind="${type}"]`).click();}
function subject(p,index) {p.d.querySelectorAll('.univer-app-attendance-courses button')[index].click();}
// Totals by class type as read aloud: type, then each period chip's label.
function types(node) {return Array.from(node.querySelectorAll('.univer-app-type-row')).map(r=>r.querySelector('.univer-app-type-label').textContent+' '+Array.from(r.querySelectorAll('.univer-app-score')).map(t=>t.getAttribute('aria-label')).join(' · ')).join('\n');}
// The page opens as the summary of all courses; a course's card exists only while that course is open.
function card(p) {const all=p.d.querySelectorAll('.univer-app-attendance-summary');assert.equal(all.length,1,'one open course, one card');return all[0];}
test('subject pages select a complete course and combine with the lesson filter without losing matrices or Original',()=>{
 const p=page(fixture.replace('</table></td></tr></table>','</table><p id="outside">Общая информация</p></td></tr></table>')),original=p.d.querySelector('#l4').innerHTML,matrix=p.d.getElementById('seminar-b');
 p.w.__univerAttendanceV1.apply('ru');
 const buttons=p.d.querySelectorAll('.univer-app-attendance-courses button');assert.deepEqual(Array.from(buttons).map(b=>b.textContent),['Все предметы','История','Язык']);
 assert.equal(visible(p,'course-a'),false);assert.equal(visible(p,'course-b'),false);assert.equal(p.d.querySelector('.univer-app-attendance-courses').hidden,true);
 subject(p,2);assert.equal(p.d.querySelector('.univer-app-attendance-courses').hidden,false);assert.equal(visible(p,'course-a'),false);assert.equal(visible(p,'lecture'),false);assert.equal(visible(p,'course-b'),true);assert.equal(visible(p,'seminar-b'),true);
 assert.equal(p.d.querySelector('.univer-app-attendance-tools').closest('[hidden]'),null);
 assert.match(types(card(p)),/РК1 \(100\): 8/);
 select(p,'lecture');assert.equal(visible(p,'seminar-b'),false);assert.equal(visible(p,'course-b'),true);assert.match(card(p).textContent,/Нет занятий этого вида/);
 subject(p,1);assert.equal(visible(p,'course-a'),true);assert.equal(visible(p,'course-b'),false);assert.equal(visible(p,'lecture'),true);assert.equal(visible(p,'seminar'),false);
 subject(p,0);assert.equal(visible(p,'course-a'),false);assert.equal(visible(p,'lecture'),false);assert.equal(p.d.querySelector('.univer-app-attendance-overview').hidden,false);assert.equal(p.d.querySelector('.univer-app-attendance-summary'),null);
 assert.equal(matrix,p.d.getElementById('seminar-b'));assert.equal(matrix.rows[0].cells[0].rowSpan,2);assert.equal(visible(p,'outside'),true);
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('#l4').innerHTML,original);p.close();
});
test('a chosen course is not kept on reopening; a home-page row opens its course once; keyboard navigation; stays within its semester; resets if the course is removed',()=>{
 const p=page();p.w.__univerAttendanceV1.apply('ru');subject(p,2);
 const storageKey='univer.desktop.attendance-course.v1:/student/attendance/full/2026/1',token=p.d.querySelectorAll('.univer-app-attendance-courses button')[2].dataset.course;
 assert.equal(p.w.sessionStorage.length,0,'the choice is not stored');
 p.w.__univerAttendanceV1.release();p.w.__univerAttendanceV1=null;p.w.history.pushState(null,'');p.w.eval(script);p.w.__univerAttendanceV1.apply('ru');assert.equal(p.d.querySelector('.univer-app-attendance-overview').hidden,false);assert.equal(visible(p,'course-b'),false,'opened anew, the page is the summary');
 p.w.__univerAttendanceV1.release();p.w.sessionStorage.setItem(storageKey,token);p.w.__univerAttendanceV1=null;p.w.eval(script);p.w.__univerAttendanceV1.apply('ru');
 assert.equal(visible(p,'course-a'),false);assert.equal(visible(p,'course-b'),true,'the course a home-page row asked for opens');assert.equal(p.w.sessionStorage.getItem(storageKey),null,'and the request is used once');
 const selected=p.d.querySelector('.univer-app-attendance-courses button[aria-pressed=true]');selected.focus();selected.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
 assert.equal(visible(p,'course-a'),true);assert.equal(visible(p,'course-b'),false);assert.equal(p.d.activeElement.textContent,'История');
 p.w.__univerAttendanceV1.apply('en');assert.equal(p.d.activeElement.textContent,'История');assert.equal(p.d.querySelector('.univer-app-attendance-courses button').textContent,'All courses');
 // The way back to the summary is not one of the courses the arrow keys walk through.
 p.d.activeElement.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));assert.equal(visible(p,'course-a'),true);
 subject(p,2);p.d.getElementById('seminar-b').rows[1].lastElementChild.textContent='9';p.w.__univerAttendanceV1.apply('ru');assert.equal(visible(p,'course-a'),false);assert.match(types(card(p)),/Семинары РК1 \(100\): 9/);
 let row=p.d.getElementById('course-b').parentElement;while(row){const next=row.nextElementSibling;row.remove();row=next;}
 p.w.__univerAttendanceV1.apply('ru');assert.equal(visible(p,'course-a'),true);assert.equal(p.d.querySelectorAll('.univer-app-attendance-courses button').length,2);assert.equal(p.w.sessionStorage.length,0);p.close();
 const q=page(fixture,'/student/attendance/full/2025/2');q.w.sessionStorage.setItem(storageKey,token);q.w.__univerAttendanceV1.apply('ru');assert.equal(q.d.querySelector('.univer-app-attendance-overview').hidden,false);assert.equal(visible(q,'course-b'),false);q.close();
});
test('late and empty subjects become selectable, and a replaced attendance root rebuilds the selector',()=>{
 const p=page();p.w.__univerAttendanceV1.apply('ru');subject(p,1);
 const table=p.d.getElementById('course-b').closest('table');table.insertAdjacentHTML('beforeend','<tr><td class="ct" id="course-c">Новый предмет 01.09.2026 - 12.12.2026</td></tr>');
 p.w.__univerAttendanceV1.apply('ru');assert.equal(p.d.querySelectorAll('.univer-app-attendance-courses button').length,4);assert.equal(visible(p,'course-c'),false);
 subject(p,3);assert.equal(visible(p,'course-a'),false);assert.equal(visible(p,'course-c'),true);assert.match(card(p).textContent,/Занятия пока не добавлены/);
 const fresh=new JSDOM(fixture);p.d.querySelector('#l4').innerHTML=fresh.window.document.querySelector('#l4').innerHTML;fresh.window.close();
 p.w.__univerAttendanceV1.apply('ru');assert.equal(p.d.querySelectorAll('.univer-app-attendance-courses').length,1);assert.equal(p.d.querySelectorAll('.univer-app-attendance-courses button').length,3);assert.equal(p.d.querySelectorAll('.univer-app-attendance-overview li').length,2);
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('.univer-app-attendance-courses'),null);p.close();
});
test('lesson labels cannot navigate; filter keeps the selected matrices, original subject totals and server sums by type',()=>{
 const p=page(),original=p.d.querySelector('#l4').innerHTML, matrixNode=p.d.getElementById('seminar'),sumNode=p.d.querySelector('#total-a b');let clicks=0;
 p.d.getElementById('label-seminar').addEventListener('click',e=>{e.preventDefault();clicks++;});
 p.w.__univerAttendanceV1.apply('ru');subject(p,1);
 assert.equal(p.d.querySelectorAll('.univer-app-lesson-label').length,5);
 p.d.getElementById('label-seminar').click();assert.equal(clicks,0);
 assert.equal(p.d.getElementById('label-seminar').tabIndex,-1);
 const summary=card(p);
 assert.match(types(summary),/Лекции РК1 \(100\): 10/);
 assert.match(types(summary),/Семинары РК1 \(100\): 26/);
 assert.match(types(summary),/СРО РК1 \(100\): 15 · РК2 \(100\): 5/);
 select(p,'seminar');
 assert.equal(visible(p,'lecture'),false);assert.equal(visible(p,'sro'),false);assert.equal(visible(p,'seminar'),true);
 assert.equal(visible(p,'total-a'),false);assert.equal(visible(p,'course-b'),false);
 // With a class type chosen, the course total steps aside and only that type's row stays.
 assert.equal(p.d.querySelector('.univer-app-attendance-overall-value'),null);
 assert.equal(p.d.querySelectorAll('.univer-app-attendance-summary .univer-app-type-row').length,1);
 select(p,'lecture');assert.equal(visible(p,'lecture'),true);assert.equal(visible(p,'seminar'),false);
 subject(p,2);assert.match(card(p).textContent,/Нет занятий этого вида/);
 assert.equal(p.d.getElementById('seminar'),matrixNode);assert.equal(matrixNode.rows[0].cells[0].rowSpan,2);assert.equal(p.d.querySelector('#total-a b'),sumNode);
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('#l4').innerHTML,original);
 p.d.getElementById('label-seminar').click();assert.equal(clicks,1);p.close();
});
test('a filter stored by an earlier version is ignored and dropped; late grade updates survive repeated polling without duplicate controls or totals',()=>{
 const p=page();p.w.sessionStorage.setItem('univer.desktop.attendance-kind.v1','sro');p.w.__univerAttendanceV1=null;p.w.eval(script);
 p.w.__univerAttendanceV1.apply('ru');assert.equal(p.w.sessionStorage.getItem('univer.desktop.attendance-kind.v1'),null);
 assert.equal(p.d.querySelector('[data-kind=all]').getAttribute('aria-pressed'),'true','every visit starts with all classes');
 subject(p,1);select(p,'sro');assert.equal(visible(p,'sro'),true);assert.equal(visible(p,'lecture'),false);
 const total=p.d.getElementById('sro').rows[1].lastElementChild;total.textContent='17,5';
 p.d.getElementById('total-a').childNodes[1].textContent='53,5 ';
 p.w.__univerAttendanceV1.apply('ru');assert.match(p.d.querySelector('.univer-app-attendance-summary').textContent,/17.5/);
 assert.equal(p.d.querySelector('.univer-app-attendance-overall-value'),null);
 for(let i=0;i<5;i++)p.w.__univerAttendanceV1.apply('ru');
 assert.equal(p.d.querySelectorAll('.univer-app-attendance-filters').length,1);card(p);
 p.w.__univerAttendanceV1.apply('en');assert.match(p.d.querySelector('.univer-app-attendance-summary').textContent,/Independent work/);
 assert.equal(visible(p,'lecture'),false);select(p,'all');assert.equal(p.w.sessionStorage.length,0,'the filter is not stored');assert.equal(visible(p,'lecture'),true);
 assert.match(p.d.querySelector('.univer-app-score-total .univer-app-score').getAttribute('aria-label'),/53,5/);p.close();
});
test('ungraded lessons and pre-hidden content are preserved, and types do not borrow another subject totals',()=>{
 const html=fixture.replace(matrix('sro','15'),'<div class="inner" id="sro">Оценки не выставлены</div>').replace('<div class="inner"><table class="inner" id="seminar-b"','<div class="inner" hidden><table class="inner" id="seminar-b"');
 const p=page(html);p.w.__univerAttendanceV1.apply('ru');subject(p,1);select(p,'sro');
 assert.match(types(card(p)),/РК2 \(100\): 5/);
 assert.doesNotMatch(types(p.d.querySelector('.univer-app-attendance-summary')),/РК1 \(100\): (15|26|8)/);
 select(p,'all');subject(p,2);assert.equal(visible(p,'seminar-b'),false);p.w.__univerAttendanceV1.release();assert.equal(visible(p,'seminar-b'),false);p.close();
});
test('a single-group page can filter its lessons without adding source navigation',()=>{
 const p=page(`<div id="l4"><div class="ts"><a class="lt" href="/student/attendance/show/123/2026/1">лекция - Преподаватель</a></div>${matrix('one','0')}</div>`,'/student/attendance/show/123/2026/1');
 p.w.__univerAttendanceV1.apply('kz');assert.match(types(p.d.querySelector('.univer-app-attendance-summary')),/Дәрістер РК1 \(100\): 0/);
 select(p,'sro');assert.equal(visible(p,'one'),false);select(p,'all');assert.equal(visible(p,'one'),true);p.close();
});
test('decimal server totals retain their precision and unrecognized lesson sections have their own boundary',()=>{
 const p=page(fixture.replace('>15</td>','>15,125</td>').replace(lesson('sro2','СРС','5','РК2 (100)'),lesson('sro2','СРС','5,001')).replace(lesson('seminar','семинар','26'),lesson('seminar','семинар','26')+lesson('other','Лабораторная','7')));
 p.w.__univerAttendanceV1.apply('ru');subject(p,1);assert.match(types(p.d.querySelector('.univer-app-attendance-summary')),/СРО РК1 \(100\): 20.126/);
 select(p,'seminar');assert.equal(visible(p,'seminar'),true);assert.equal(visible(p,'other'),false);select(p,'all');assert.equal(visible(p,'other'),true);p.close();
});
test('one syllabus action per subject stays visible with every lesson filter and opens the right course list',async()=>{
 const p=page(), original=p.d.querySelector('#l4').innerHTML;
 p.w.eval(common+'\n'+fs.readFileSync('src/Univer.Desktop/Assets/study-links.js','utf8'));
 const calls=[];p.w.fetch=async path=>{calls.push(path);return {status:200,url:'https://univer.kaznu.kz'+path,headers:{get:()=>null},text:async()=>path.includes('/0/')?'<div id="l4"><table class="inner"><tr class="link" id="321"><td>1</td><td>История</td><td>Обязательная</td></tr><tr class="link" id="322"><td>2</td><td>Язык</td><td>Обязательная</td></tr></table></div>':`<div id="l4"><a href="/student/interactive/syllabus/print/${path.includes('/322/')?'32':'31'}/2">Силлабус</a></div>`};};
 p.w.__univerStudyV1.apply('ru');p.w.__univerAttendanceV1.apply('ru');subject(p,2);await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(p.d.querySelectorAll('.univer-app-course-syllabus').length,2);
 assert.ok(Array.from(p.d.querySelectorAll('a.syllabus-info')).every(a=>a.hidden&&a.tabIndex===-1));
 assert.equal(p.d.querySelector('.univer-app-attendance-course').textContent,'История');
 const buttons=Array.from(p.d.querySelectorAll('.univer-app-course-syllabus'));buttons[1].click();await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(p.d.querySelector('.univer-app-syllabi a').getAttribute('href'),'https://univer.kaznu.kz/student/interactive/syllabus/print/32/2');
 select(p,'lecture');assert.equal(buttons[1].closest('[hidden]'),null);assert.equal(p.d.querySelector('.univer-app-syllabi').closest('[hidden]'),null);
 assert.equal(buttons[0].closest('[hidden]')!==null,true);assert.equal(p.d.querySelector('.univer-app-syllabi').closest('[hidden]'),null);
 subject(p,1);assert.equal(buttons[1].closest('[hidden]')!==null,true);assert.equal(p.d.querySelector('.univer-app-syllabi').closest('[hidden]')!==null,true);
 subject(p,2);assert.equal(buttons[1].closest('[hidden]'),null);assert.equal(p.d.querySelector('.univer-app-syllabi').closest('[hidden]'),null);
 for(let i=0;i<4;i++){p.w.__univerStudyV1.apply('ru');p.w.__univerAttendanceV1.apply('ru');}
 assert.equal(p.d.querySelectorAll('.univer-app-course-syllabus').length,2);assert.deepEqual(calls.filter(path=>path.includes('/umkd/')),['/student/umkd/0/2026/1','/student/umkd/322/2026/1']);
 p.w.__univerStudyV1.release();p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('#l4').innerHTML,original);p.close();
});
for (const fails of [false, true]) {
    test(`a syllabus ${fails ? 'failure' : 'result'} waits for the loading panel to finish closing`, async () => {
        const p = page();
        try {
            p.w.eval(fs.readFileSync('src/Univer.Desktop/Assets/study-links.js', 'utf8'));
            let answer, finish, stopped = false;
            const response = (path, body, status = 200) => ({
                status, url: 'https://univer.kaznu.kz' + path, headers: { get: () => null }, text: async () => body
            });
            p.w.fetch = async path => path.includes('/0/') ?
                response(path, '<div id="l4"><table class="inner"><tr class="link" id="321"><td>1</td><td>История</td><td>Обязательная</td></tr></table></div>') :
                new Promise(resolve => {
                    answer = () => resolve(response(path, '<div id="l4"><a href="/student/interactive/syllabus/print/31/2">Силлабус</a></div>', fails ? 503 : 200));
                });
            p.w.__univerMotionUI = {
                stop() { if (finish) { stopped = true; finish(); } },
                collapse(node, done) { finish = () => { finish = null; done(); }; },
                resize() {}, reveal() {}
            };
            p.w.__univerStudyV1.apply('ru');
            const button = p.d.querySelector('.univer-app-course-syllabus');
            const click = () => button.dispatchEvent(new p.w.MouseEvent('click', { bubbles: true, detail: 1 }));
            click();
            await new Promise(resolve => setImmediate(resolve));
            const panel = p.d.querySelector('.univer-app-syllabi'), loading = panel.firstChild;
            assert.equal(loading.className, 'univer-app-pending');
            click();
            assert.equal(button.getAttribute('aria-expanded'), 'false');
            assert.equal(typeof finish, 'function');
            answer();
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(stopped, false);
            assert.equal(panel.hidden, false);
            assert.equal(panel.firstChild, loading);
            assert.equal(loading.className, 'univer-app-pending');
            finish();
            assert.equal(panel.hidden, true);
            click();
            assert.equal(panel.hidden, false);
            assert.ok(panel.querySelector(fails ? 'button' : 'a[href*="/syllabus/print/"]'));
            if (!fails) assert.ok(panel.querySelector('ul').classList.contains('univer-app-list'), 'the list is laid out before its height is read');
            assert.equal(panel.querySelector('.univer-app-pending'), null);
        } finally { p.close(); }
    });
}

test('the page opens as a summary of all courses, a row opens its course with the class log and Original restores the page',()=>{
 const p=page(),original=p.d.querySelector('#l4').innerHTML;p.w.__univerAttendanceV1.apply('ru');
 // Only the summary: no course cards, no switch between courses, no class-type filter, no goal.
 for(const id of ['course-a','course-b','lecture','seminar-b','total-a'])assert.equal(visible(p,id),false,id);
 const bar=p.d.querySelector('.univer-app-attendance-filters'),caption=p.d.querySelector('p.univer-app-attendance-filter-caption'),goal=()=>p.d.querySelector('.univer-app-goal');
 for(const node of [bar,caption,goal(),p.d.querySelector('.univer-app-attendance-courses')])assert.equal(node.hidden,true,node.className);
 const overview=p.d.querySelector('.univer-app-attendance-overview');assert.equal(overview.hidden,false);
 assert.deepEqual(Array.from(overview.querySelectorAll('.univer-app-attendance-legend span'),n=>n.dataset.univerBand+' '+n.textContent),['low 0–49 недобор','fair 50–69 удовлетворительно','good 70–89 хорошо','top 90–100 отлично']);
 const rows=Array.from(overview.querySelectorAll('li'));assert.deepEqual(rows.map(r=>r.querySelector('button').textContent),['История','Язык']);
 assert.deepEqual(Array.from(rows[0].querySelectorAll('.univer-app-overview-score')).map(t=>t.getAttribute('aria-label')),['РК1: 51 / 100. Удовлетворительно, ещё 19 до 70','РК2: 5 / 100. Недобор, ещё 45 до 50']);
 assert.equal(rows[0].querySelector('.univer-app-overview-score-bar').style.getPropertyValue('--univer-score'),'51%');
 // A row opens its course: totals, the class log and the tools that are about one course.
 rows[0].querySelector('button').focus();rows[0].querySelector('button').click();
 assert.equal(overview.hidden,true);assert.equal(visible(p,'lecture'),true);assert.equal(visible(p,'course-b'),false);
 for(const node of [bar,caption,goal(),p.d.querySelector('.univer-app-attendance-courses')])assert.equal(node.hidden,false,node.className);
 assert.equal(p.d.activeElement.textContent,'История','the focus moves to the open course');
 assert.equal(caption.textContent,'Тип занятий'); assert.equal(bar.contains(caption),false); assert.equal(bar.getAttribute('aria-label'),'Тип занятий');
 assert.ok(p.d.querySelector('td.univer-app-sum')&&p.d.querySelector('th.univer-app-sum'));
 const totals=card(p).querySelectorAll('.univer-app-score-total .univer-app-score');
 assert.deepEqual(Array.from(totals).map(t=>t.getAttribute('aria-label')),['Итого, РК1: 51 / 100. Удовлетворительно, ещё 19 до 70','Итого, РК2: 5 / 100. Недобор, ещё 45 до 50']);
 assert.equal(totals[0].querySelector('.univer-app-score-bar').style.getPropertyValue('--univer-score'),'51%');
 assert.deepEqual(Array.from(p.d.querySelectorAll('.univer-app-score-head')[0].children).map(n=>n.textContent),['Вид занятий','РК1из 100','РК2из 100']);
 assert.equal(card(p).querySelector('.univer-app-attendance-overall-value'),null);assert.equal(p.d.querySelector('.univer-app-attendance-filter-note').hidden,true);
 const toggle=p.d.querySelector('.univer-app-attendance-details-toggle');assert.equal(toggle.textContent,'Скрыть журнал занятий');assert.equal(toggle.getAttribute('aria-expanded'),'true');
 toggle.click();assert.equal(visible(p,'lecture'),false);assert.equal(toggle.textContent,'Показать журнал занятий');assert.equal(p.d.activeElement,toggle);
 // Repeated polling keeps the choice; a type filter explains itself with the note.
 for(let i=0;i<3;i++)p.w.__univerAttendanceV1.apply('ru');assert.equal(visible(p,'lecture'),false);
 select(p,'seminar');assert.equal(p.d.querySelector('.univer-app-attendance-filter-note').hidden,false);assert.equal(visible(p,'seminar'),true);
 select(p,'all');p.w.__univerAttendanceV1.apply('kz');assert.equal(p.d.querySelector('.univer-app-attendance-details-toggle').textContent,'Сабақ журналын көрсету');
 subject(p,0);assert.equal(overview.hidden,false);
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('#l4').innerHTML,original);p.close();
});
test('Back returns from an opened course to the summary, and only from a course opened here',async()=>{
 const p=page(),overview=()=>p.d.querySelector('.univer-app-attendance-overview').hidden,moved=go=>new Promise(resolve=>{p.w.addEventListener('popstate',()=>setTimeout(resolve,0),{once:true});go();});
 p.w.__univerAttendanceV1.apply('ru');const length=p.w.history.length;
 p.d.querySelectorAll('.univer-app-attendance-overview-name')[1].click();
 assert.equal(p.w.history.length,length+1);assert.equal(overview(),true);
 // Another course is a change of the same place, not one more step back.
 subject(p,1);assert.equal(p.w.history.length,length+1);assert.equal(visible(p,'course-a'),true);
 await moved(()=>p.w.history.back());assert.equal(overview(),false);assert.equal(visible(p,'course-a'),false);
 await moved(()=>p.w.history.forward());assert.equal(overview(),true);assert.equal(visible(p,'course-a'),true);
 // The page's own way back leaves no dead step behind.
 await moved(()=>subject(p,0));assert.equal(overview(),false);assert.equal(p.w.history.state,null);
 p.close();
 // A course handed over by the home page belongs to that page: Back goes there.
 const q=page();q.w.__univerAttendanceV1=null;const token='язык ([рк1 + рк2 + экз] (100)) 01.09.2026 - 12.12.2026';
 q.w.sessionStorage.setItem('univer.desktop.attendance-course.v1:/student/attendance/full/2026/1',token);q.w.eval(script);
 const before=q.w.history.length;q.w.__univerAttendanceV1.apply('ru');assert.equal(visible(q,'course-b'),true);subject(q,1);assert.equal(q.w.history.length,before);assert.equal(q.w.history.state,null);q.close();
 // F5 with a course open: the entry still carries its mark, so the course is open again and Back leads to the summary.
 const r=page(),closed=()=>r.d.querySelector('.univer-app-attendance-overview').hidden;r.w.__univerAttendanceV1=null;r.w.history.pushState({univerCourse:token},'');r.w.eval(script);
 r.w.__univerAttendanceV1.apply('ru');assert.equal(visible(r,'course-b'),true);assert.equal(closed(),true);
 await new Promise(resolve=>{r.w.addEventListener('popstate',()=>setTimeout(resolve,0),{once:true});r.w.history.back();});assert.equal(closed(),false);r.close();
 // A mark of a course this page does not have shows the summary.
 const s=page();s.w.__univerAttendanceV1=null;s.w.history.replaceState({univerCourse:'нет такого'},'');s.w.eval(script);s.w.__univerAttendanceV1.apply('ru');
 assert.equal(s.d.querySelector('.univer-app-attendance-overview').hidden,false);assert.equal(s.w.history.state,null,'and leaves no mark for «All courses» to follow off the page');s.close();
});
test('an opened card holds no height, so hiding the syllabus list leaves no gap above its footer',()=>{
 const p=page(),original=p.d.querySelector('#l4').innerHTML;p.w.__univerAttendanceV1.apply('ru');
 p.w.HTMLElement.prototype.getBoundingClientRect=()=>({top:0,left:0,width:500,height:670,bottom:670});
 subject(p,2);const toggle=p.d.querySelector('.univer-app-attendance-details-toggle');toggle.click();toggle.click();
 assert.equal(p.d.querySelector('tr[data-univer-journal=top]').style.minHeight,'');
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('#l4').innerHTML,original);p.close();
});
test('closing a journal keeps every folded row out of the layout until the last one is folded',()=>{
 const p=page(),original=p.d.querySelector('#l4').innerHTML;p.w.__univerAttendanceV1.apply('ru');
 subject(p,2);const toggle=p.d.querySelector('.univer-app-attendance-details-toggle');
 const rows=()=>Array.from(p.d.querySelectorAll('tr[data-univer-journal]:not([data-univer-journal=top])'));
 const folded=rows(),styles=folded.map(row=>row.getAttribute('style')),dones=[];
 assert.ok(folded.length>1);
 p.w.__univerMotionUI={reduced:()=>false,stop(){},resize(){},reveal(){},collapse:(node,done)=>dones.push(done)};
 const click=()=>toggle.dispatchEvent(new p.w.MouseEvent('click',{bubbles:true,detail:1}));
 click();dones.splice(1).forEach(done=>done());
 assert.deepEqual(folded.map(row=>row.style.display),folded.map((row,i)=>i?'none':''),'a folded row waits outside the layout');
 dones.splice(0).forEach(done=>done());
 assert.deepEqual(folded.map(row=>row.getAttribute('style')),styles,'the rows get their own style back');
 assert.equal(rows().length,0);
 // Opened again halfway through a fold: the rows already folded come back.
 delete p.w.__univerMotionUI;toggle.click();const again=rows();
 p.w.__univerMotionUI={reduced:()=>true,stop(){},resize(){},reveal(){},collapse:(node,done)=>dones.push(done)};
 click();dones.splice(0,1).forEach(done=>done());click();
 assert.deepEqual(again.map(row=>[row.hidden,row.style.display]),again.map(()=>[false,'']));
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('#l4').innerHTML,original);p.close();
});
test('courses without absences show nothing and the term bar stays hidden when both counts are zero', () => {
    const p = page(fixture.replace('</table></td></tr></table>', '<tr><td class="ct">Новый предмет 01.09.2026 - 12.12.2026</td></tr></table></td></tr></table>'));
    try {
        p.w.__univerAttendanceV1.apply('en');
        assert.equal(p.d.querySelectorAll('.univer-app-attendance-absences').length, 0, 'no absence strip on courses with zero absences');
        assert.equal(p.d.querySelector('.univer-app-attendance-term').hidden, true, 'term bar is hidden when both kinds are zero');
        subject(p, 1); assert.equal(p.d.querySelectorAll('.univer-app-attendance-absences').length, 0); select(p, 'lecture');
        assert.equal(p.d.querySelectorAll('.univer-app-attendance-absences').length, 0);
        assert.equal(p.d.querySelector('.univer-app-attendance-term').hidden, true);
    } finally { p.close(); }
});
test('empty columns without a date or a mark are hidden reversibly while date-only and mark-only columns stay shown', () => {
    const html = fixture.replace(
        matrix('lecture', '10'),
        '<div class="inner"><table class="inner" id="lecture"><tr><th rowspan="2">РК1 (100)</th><th>06.10</th><th>08.10</th><th></th><th></th><th>Сумма</th></tr><tr><td>2</td><td></td><td>5</td><td></td><td>10</td></tr></table></div>'
    );
    const p = page(html), original = p.d.querySelector('#l4').innerHTML;
    try {
        p.w.__univerAttendanceV1.apply('ru');
        const table = p.d.getElementById('lecture');
        const emptyTh = Array.from(table.rows[0].cells).map(c => c.classList.contains('univer-app-empty-col'));
        const emptyTd = Array.from(table.rows[1].cells).map(c => c.classList.contains('univer-app-empty-col'));
        assert.deepEqual(emptyTh, [false, false, false, false, true, false], 'only the column with neither date nor mark is hidden');
        assert.deepEqual(emptyTd, [false, false, false, true, false], 'date-only and mark-only columns stay shown');
        assert.equal(table.rows[0].cells.length, 6, 'empty column nodes are never removed');
        assert.equal(table.rows[1].cells.length, 5);
        // Lesson labels carry their class type for styling; toggling keeps the same summary card and button in place.
        assert.equal(p.d.querySelector('.univer-app-lesson-label').dataset.kind, 'lecture');
        subject(p, 1);
        const shown = card(p), toggle = shown.querySelector('.univer-app-attendance-details-toggle');
        toggle.click(); toggle.click();
        assert.equal(p.d.querySelector('.univer-app-attendance-summary'), shown, 'opening keeps the same summary node');
        assert.equal(shown.querySelector('.univer-app-attendance-details-toggle'), toggle, 'opening keeps the same toggle node');
        p.w.__univerAttendanceV1.release();
        assert.equal(p.d.querySelector('#l4').innerHTML, original, 'Original removes empty-col marks cleanly');
    } finally { p.close(); }
});
test('empty columns in a second RK section are hidden reversibly even when the first RK has data at that column index', () => {
    const multi =
        '<div class="inner"><table class="inner" id="lecture">' +
        '<tr><th rowspan="2">РК1 (100)</th><th>02.09</th><th>09.09</th><th>16.09</th><th>Сумма</th></tr>' +
        '<tr><td>5</td><td>6</td><td>7</td><td>18</td></tr>' +
        '<tr><th rowspan="2">РК2 (100)</th><th>04.11</th><th></th><th>18.11</th><th>Сумма</th></tr>' +
        '<tr><td>8</td><td></td><td></td><td>8</td></tr>' +
        '</table></div>';
    const p = page(fixture.replace(matrix('lecture', '10'), multi)), original = p.d.querySelector('#l4').innerHTML;
    try {
        p.w.__univerAttendanceV1.apply('ru');
        const table = p.d.getElementById('lecture');
        assert.deepEqual(Array.from(table.rows[0].cells, c => c.classList.contains('univer-app-empty-col')), [false, false, false, false, false], 'RK1 has no empty column');
        assert.deepEqual(Array.from(table.rows[2].cells, c => c.classList.contains('univer-app-empty-col')), [false, false, true, false, false], 'RK2 blank column is hidden despite RK1 column 2 having 09.09');
        assert.deepEqual(Array.from(table.rows[3].cells, c => c.classList.contains('univer-app-empty-col')), [false, true, false, false], 'RK2 date-only column 18.11 stays shown');
        p.w.__univerAttendanceV1.release();
        assert.equal(p.d.querySelector('#l4').innerHTML, original, 'Original restores multi-RK table');
    } finally { p.close(); }
});
test('a course without classes keeps its empty message, and unrecognized totals keep the server wording',()=>{
 const html=fixture.replace('<b>РК1 (100): </b>8 <b>РК2 (100): </b>0','<b>РК1</b> ещё не выставлен').replace('</table></td></tr></table>','<tr><td class="ct" id="course-c">Новый предмет 01.09.2026 - 12.12.2026</td></tr></table></td></tr></table>');
 const p=page(html);p.w.__univerAttendanceV1.apply('ru');
 const rows=p.d.querySelectorAll('.univer-app-attendance-overview li');
 assert.equal(rows[1].querySelector('.univer-app-attendance-overview-empty').textContent,'РК1 ещё не выставлен');
 assert.equal(rows[2].querySelector('.univer-app-attendance-overview-empty').textContent,'Оценки пока не выставлены');
 subject(p,3);assert.ok(card(p).classList.contains('univer-app-attendance-summary-empty'));assert.equal(card(p).querySelector('.univer-app-attendance-nothing').textContent,'Занятия пока не добавлены');
 assert.equal(card(p).querySelector('.univer-app-attendance-details-toggle'),null);
 subject(p,2);assert.equal(card(p).querySelector('.univer-app-score-total'),null);assert.equal(card(p).querySelector('.univer-app-attendance-overall-value').hidden,false);p.close();
});
test('an open course keeps its totals inside the reading heading, and the totals are not read back as part of its name',()=>{
 const p=page(),wrap=id=>{const cell=p.d.getElementById(id),source=p.d.createElement('span'),header=p.d.createElement('div');source.className='univer-app-course-source';source.hidden=true;source.append(...cell.childNodes);header.className='univer-app-course-heading';cell.append(source,header);return header;};
 const names=()=>Array.from(p.d.querySelectorAll('.univer-app-attendance-courses button'),b=>b.textContent);
 p.w.__univerAttendanceV1.apply('ru');subject(p,1);
 // Without the reading heading the totals keep their own row.
 assert.equal(p.d.getElementById('course-a').querySelector('.univer-app-attendance-summary'),null);card(p);
 const first=wrap('course-a');wrap('course-b');
 p.w.__univerAttendanceV1.apply('ru');
 const box=first.nextElementSibling;assert.equal(box,card(p));assert.equal(box.dataset.open,'true');assert.equal(box.parentElement.id,'course-a');
 assert.deepEqual(names(),['Все предметы','История','Язык']);
 box.querySelector('.univer-app-attendance-details-toggle').click();
 assert.equal(first.nextElementSibling.dataset.open,'false');assert.equal(visible(p,'lecture'),false);
 p.w.__univerAttendanceV1.apply('ru');assert.deepEqual(names(),['Все предметы','История','Язык']);
 // A closed log is not remembered: nothing is stored, and the page opened again is the summary.
 assert.equal(p.w.sessionStorage.length+p.w.localStorage.length,0,'a closed log is not stored');
 p.w.__univerAttendanceV1.release();p.w.__univerAttendanceV1=null;p.w.history.pushState(null,'');p.w.eval(script);p.w.__univerAttendanceV1.apply('ru');
 assert.equal(p.d.querySelector('.univer-app-attendance-summary'),null);subject(p,1);assert.equal(first.nextElementSibling.dataset.open,'true');
 p.w.__univerAttendanceV1.release();assert.equal(p.d.querySelector('.univer-app-attendance-summary'),null);assert.equal(p.d.querySelector('[data-open]'),null);p.close();
});
test('a score out of 100 takes its band colour and says how much is left to the next mark of 50, 70 and 90',()=>{
 const p=page(),c=p.w.__univerCommonV1;
 const at=(v,m='100')=>{const b=c.band(v,m);return b&&[b.band,b.next,b.left].join(' ');};
 assert.equal(at('0'),'low 50 50');assert.equal(at('49,5'),'low 50 0.5');assert.equal(at('50'),'fair 70 20');assert.equal(at('69.9'),'fair 70 0.1');
 assert.equal(at('49.95'),'low 50 0.1');assert.equal(at('69,99'),'fair 70 0.1');assert.equal(at('89.96'),'good 90 0.1');assert.equal(at('63.25'),'fair 70 6.8');
 assert.equal(c.bandNote(c.band('49.95','100'),'ru'),'ещё 0,1 до 50');assert.equal(c.bandNote(c.band('89','100'),'en'),'1 point to 90');assert.equal(c.bandNote(c.band('50','100'),'kz'),'70-ке дейін 20 балл');
 assert.equal(at('70'),'good 90 20');assert.equal(at('89'),'good 90 1');assert.equal(at('90'),'top  0');assert.equal(at('100'),'top  0');assert.equal(at('120'),'top  0');
 // Another scale, an empty cell or a word has no band: nothing is guessed.
 assert.equal(c.band('40','50'),null);assert.equal(c.band('',' 100'),null);assert.equal(c.band('н/я','100'),null);assert.equal(c.band('63',''),null);
 p.w.__univerAttendanceV1.apply('ru');
 const chips=Array.from(p.d.querySelectorAll('.univer-app-attendance-overview .univer-app-overview-score'));
 // The summary keeps the home screen's one-line chips; what is left is said in its tooltip and label, and in full in each course's total.
 assert.deepEqual(chips.map(n=>n.dataset.univerBand+'|'+n.title.split('. ')[1]),['fair|Ещё 19 до 70','low|Ещё 45 до 50','low|Ещё 42 до 50','low|Ещё 50 до 50']);
 assert.equal(p.d.querySelector('.univer-app-attendance-overview .univer-app-overview-score-next'),null);
 assert.equal(chips[0].getAttribute('aria-label'),'РК1: 51 / 100. Удовлетворительно, ещё 19 до 70');
 assert.equal(chips[0].title,'Удовлетворительно: 50–69. Ещё 19 до 70');
 subject(p,1);const total=card(p).querySelector('.univer-app-score-total .univer-app-score');
 assert.equal(total.dataset.univerBand,'fair');assert.equal(total.querySelector('.univer-app-score-next').textContent,'ещё 19 до 70');
 // Totals by class type are parts of the course total, not scores out of 100: they keep the plain look.
 assert.equal(p.d.querySelector('.univer-app-type-row [data-univer-band]'),null);
 subject(p,0);p.d.getElementById('total-a').innerHTML='<b>РК1 (100): </b>93 <b>РК2 (100): </b>';p.w.__univerAttendanceV1.apply('en');
 const top=p.d.querySelector('.univer-app-attendance-overview .univer-app-overview-score');
 assert.equal(top.dataset.univerBand,'top');assert.equal(top.title,'Excellent: 90–100');
 assert.equal(p.d.querySelectorAll('.univer-app-attendance-overview li')[0].querySelectorAll('.univer-app-overview-score')[1].dataset.univerBand,undefined);
 p.w.__univerAttendanceV1.apply('kz');
 assert.match(p.d.querySelectorAll('.univer-app-attendance-overview li')[1].querySelector('.univer-app-overview-score').getAttribute('aria-label'),/, 50-ге дейін 42 балл$/);
 p.w.__univerAttendanceV1.release();p.close();
});
test('the class log opens without scanning every node or rebuilding the card',()=>{
 const p=page();p.w.__univerAttendanceV1.apply('ru');subject(p,2);
 const kept=card(p),toggle=kept.querySelector('.univer-app-attendance-details-toggle');toggle.click();
 let stars=0,positions=0;
 const elements=p.w.Element.prototype.querySelectorAll,documents=p.w.Document.prototype.querySelectorAll,compare=p.w.Node.prototype.compareDocumentPosition;
 p.w.Element.prototype.querySelectorAll=function(selector){if(selector==='*')stars++;return elements.apply(this,arguments);};
 p.w.Document.prototype.querySelectorAll=function(selector){if(selector==='*')stars++;return documents.apply(this,arguments);};
 p.w.Node.prototype.compareDocumentPosition=function(other){positions++;return compare.call(this,other);};
 const nodes=p.d.querySelector('#l4').getElementsByTagName('*').length;
 toggle.click();
 assert.equal(stars,0,'the toggle does not collect every element under #l4');
 assert.ok(positions<nodes,'position checks stay under one per node ('+positions+' for '+nodes+')');
 assert.equal(card(p),kept,'the card is not rebuilt');
 assert.equal(visible(p,'seminar-b'),true);assert.equal(visible(p,'lecture'),false);
 p.w.__univerAttendanceV1.release();p.close();
});
