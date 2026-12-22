/* Attendance filters hide complete lesson sections; the site's matrices and overall grades stay intact. */
(function () {
    'use strict';
    if (location.origin !== 'https://univer.kaznu.kz' || window.__univerAttendanceV1) return;
    var common = window.__univerCommonV1, clean = common.clean, ownRows = common.ownRows;
    var selected='all', language='ru', state=null;
    var courseKey='univer.desktop.attendance-course.v1:'+location.pathname, selectedCourse='all';
    var hidden=new Map(), labels=new Map(), marked=new Map(), owned=[], identities=new WeakMap(), sequence=0;
    // The user's own choice per course; an opened course starts with its class log shown. Nothing of it is stored (the
    // owner's choice): every visit starts with the summary of all courses. The
    // one course a home-page row asks for (overview.js) is read once and removed; choices kept by earlier versions go too.
    var expanded=new Map(), focusToggle=null, gridOpen=new Map(), focusGrid=null;
    try {
        var course=sessionStorage.getItem(courseKey);
        // F5, or Back from another page, returns to the course that was open: the mark chooseCourse left in this entry of the
        // history says which. Without it the first Back afterwards would do nothing the student can see.
        if (!course) { var mark=history.state?.univerCourse; if (typeof mark==='string') course=mark; }
        if (course && course.length<=1000) selectedCourse=course;
        sessionStorage.removeItem(courseKey); sessionStorage.removeItem('univer.desktop.attendance-kind.v1');
    } catch (_) {}
    function courseText() {
        return language==='en'?{label:'Courses',all:'All courses',empty:'No classes yet',open:'Open the class log',exam:'Exam',total:'Course total',source:'From the attestation page',fromAttestation:'The journal still shows 0 here; these marks are from the attestation page'}:
            language==='kz'?{label:'Пәндер',all:'Барлық пәндер',empty:'Сабақтар әлі жоқ',open:'Сабақтар журналын ашу',exam:'Емтихан',total:'Пән бойынша қорытынды',source:'Аттестация бетінен алынды',fromAttestation:'Журналда әлі 0 тұр, бұл баллдар аттестация бетінен алынды'}:
            {label:'Предметы',all:'Все предметы',empty:'Занятия пока не добавлены',open:'Открыть журнал занятий',exam:'Экзамен',total:'Итог по предмету',source:'По данным аттестации',fromAttestation:'В журнале пока стоит 0, эти баллы взяты из аттестации'};
    }
    /* What the attestation page adds to a course (overview.js attested): the marks the journal still shows as 0, and once
       the exam is graded the exam, the site's total and its letter. Asked once per document, kept in memory only. */
    var answers=new Map(), askedTerm='', answerRound=0;
    function periodsOf(group) {
        var known=answers.get(group.token); if (known) return known.scores;
        return group.overall?scores(clean(group.overall)):[];
    }
    function finalOf(group) { return answers.get(group.token)?.final||null; }
    function askAttestation(groups) {
        var ask=window.__univerOverviewV1?.attested, term=location.pathname.match(/^\/student\/attendance\/full\/?(\d{4}\/\d)?\/?$/);
        if (typeof ask!=='function'||!term) return;
        var courses=groups.filter(group=>group.heading&&group.overall).map(group=>({name:group.name,token:group.token,scores:scores(clean(group.overall))}));
        // The page's own totals are a part of the question: new totals are asked about again, the answer read once.
        var key=language+'|'+courses.map(c=>c.token+c.scores.map(x=>x.value).join(',')).join(';'); if (askedTerm===key) return;
        askedTerm=key;
        Promise.resolve(ask(courses,term[1]||'',language)).then(list=>{
            if (!state||askedTerm!==key) return;
            var next=new Map(); (list||[]).forEach(c=>{ if (c.final||c.attested) next.set(c.token,{scores:c.scores,final:c.final||null,attested:!!c.attested}); });
            if (!next.size&&!answers.size) return;
            answers=next; answerRound++; apply(language);
        },()=>{});
    }
    // With two or more courses and none chosen the page is the summary alone: one row per course, which opens that course.
    function listed(groups) { return selectedCourse==='all'&&groups.filter(group=>group.heading).length>1; }
    function text() {
        return language==='en' ? {all:'All classes', lecture:'Lectures', seminar:'Seminars', sro:'Independent work', filter:'Class type', totals:'Totals by class type', overall:'Overall course total', empty:'No classes of this type', ungraded:'No grades yet', note:'The overall course total includes every class type.', lectureLabel:'Lecture', seminarLabel:'Seminar', sroLabel:'Independent work', overview:'Course summary', showDetails:'Show class log', hideDetails:'Hide class log', kind:'Class type', total:'Total', outOf:'of', works:'Grades by class', workNote:'Topics come from your syllabus by class number. The journal does not list them.', workPending:'Looking up topics in your syllabus…', workNone:'No topics: your syllabus was not found.', workGaps:'Topics come from your syllabus. Where a grade has none, the syllabus does not list that class.', workOther:'No topics: your syllabus does not list these classes.', workMissed:'absent', workExcused:'with a valid reason', periodSum:'total', showGrid:'Show journal grid', hideGrid:'Hide journal grid'} :
            language==='kz' ? {all:'Барлық сабақтар', lecture:'Дәрістер', seminar:'Семинарлар', sro:'СӨЖ', filter:'Сабақ түрі', totals:'Сабақ түрлері бойынша қорытынды', overall:'Пән бойынша жалпы қорытынды', empty:'Бұл түрдегі сабақтар жоқ', ungraded:'Бағалар әлі қойылмаған', note:'Пән бойынша жалпы қорытынды сабақтардың барлық түрін қамтиды.', lectureLabel:'Дәріс', seminarLabel:'Семинар', sroLabel:'СӨЖ', overview:'Пәндер бойынша қорытынды', showDetails:'Сабақ журналын көрсету', hideDetails:'Сабақ журналын жасыру', kind:'Сабақ түрі', total:'Барлығы', outOf:'/', works:'Сабақтар бойынша бағалар', workNote:'Тақырыптар силлабусыңыздан сабақ нөмірі бойынша алынды. Журналда олар жоқ.', workPending:'Силлабусыңыздан тақырыптар ізделуде…', workNone:'Тақырып жоқ: силлабусыңыз табылмады.', workGaps:'Тақырыптар силлабусыңыздан алынды. Тақырыбы жоқ сабақ силлабуста көрсетілмеген.', workOther:'Тақырып жоқ: силлабусыңызда мұндай сабақтар көрсетілмеген.', workMissed:'қатыспады', workExcused:'дәлелді себеппен', periodSum:'жиыны', showGrid:'Журнал торын көрсету', hideGrid:'Журнал торын жасыру'} :
            {all:'Все занятия', lecture:'Лекции', seminar:'Семинары', sro:'СРО', filter:'Тип занятий', totals:'Итоги по видам занятий', overall:'Общий итог предмета', empty:'Нет занятий этого вида', ungraded:'Оценки пока не выставлены', note:'Общий итог предмета учитывает все виды занятий.', lectureLabel:'Лекция', seminarLabel:'Семинар', sroLabel:'СРО / СРОП', overview:'Сводка по предметам', showDetails:'Показать журнал занятий', hideDetails:'Скрыть журнал занятий', kind:'Вид занятий', total:'Итого', outOf:'из', works:'Оценки по занятиям', workNote:'Темы взяты из вашего силлабуса по номеру занятия. В журнале их нет.', workPending:'Ищу темы в вашем силлабусе…', workNone:'Тем нет: ваш силлабус не найден.', workGaps:'Темы взяты из вашего силлабуса. Где темы нет, такого занятия в силлабусе нет.', workOther:'Тем нет: таких занятий в вашем силлабусе нет.', workMissed:'пропуск', workExcused:'по уважительной причине', periodSum:'сумма', showGrid:'Показать сетку журнала', hideGrid:'Скрыть сетку журнала'};
    }
    // Server totals read as "РК1 (100): 51 РК2 (100): 0"; each control period becomes a score tile.
    function scores(value) {
        var found=[], pattern=/((?:РК|RK|МБ|АБ)\s*[12]|(?:Экз|Exam|Емтих|Итог|Total)\p{L}*)\s*(?:\(\s*(\d+(?:[.,]\d+)?)\s*\))?\s*:\s*(-?\d+(?:[.,]\d+)?)?/giu, match;
        while ((match=pattern.exec(value))) found.push({label:match[1].replace(/\s+/g,''),max:match[2]||'',value:match[3]||''});
        return found;
    }
    function absenceText() { return language==='en'?{label:'Absences',lecture:'lectures',seminar:'seminars',sro:'independent work',other:'other',unexcused:'Without a valid reason',excused:'With a valid reason',term:'Absences this term'}:language==='kz'?{label:'Қатыспаған сабақтар',lecture:'дәріс',seminar:'семинар',sro:'СӨЖ',other:'басқа',unexcused:'Дәлелсіз себеппен',excused:'Дәлелді себеппен',term:'Семестрдегі қатыспаған сабақтар'}:{label:'Пропуски',lecture:'лекции',seminar:'семинары',sro:'СРО',other:'другие',unexcused:'Без уважительной причины',excused:'По уважительной причине',term:'Пропуски за семестр'}; }
    // Absences are the journal's own marks in a class's date cells: «н» («ж», «n») without a valid reason, EXCUSED with one (the
    // owner's answer of 28 November 2026; the journal itself showed only «н» that day). Anything else in a cell is not counted.
    var EXCUSED=/^(нб|ну)$/i;
    function absences(table) {
        var count={missed:0,excused:0};
        ownRows(table).forEach(row=>Array.from(row.cells).forEach(cell=>{
            if (cell.tagName!=='TD') return;
            var mark=clean(cell);
            // The cell shows which it is in the class log too.
            if (common.missed(mark)) { count.missed++; markCell(cell,'univer-app-absent'); }
            else if (EXCUSED.test(mark)) { count.excused++; markCell(cell,'univer-app-excused'); }
        }));
        return count;
    }
    // One labelled pill: «Без уважительной причины 3».
    function absencePair(kind,label,value) {
        var pair=document.createElement('span'); pair.className='univer-app-absence'; pair.dataset.kind=kind;
        var name=document.createElement('span'); name.textContent=label; var number=document.createElement('b'); number.textContent=String(value);
        pair.append(name,number); return pair;
    }
    // Every class counts, labs and practicals with no known type too; a type counts only its own.
    // More «н» hours than this in a term (one class = one hour) puts a warning over the courses, as on Android.
    var MISSED_LIMIT=25;
    function limitText(hours) {
        return (language==='en'?'{n} hours missed this term: more than {limit}':language==='kz'?'Семестрде {n} сағат қатыспадыңыз: бұл {limit} сағаттан көп':'Пропущено {n} ч за семестр: это больше {limit} ч')
            .replace('{n}',hours).replace('{limit}',MISSED_LIMIT);
    }
    // Every course of the term counts, whichever course or class type is shown; written only when it changes.
    function showLimit(groups) {
        var hours=groups.reduce((n,group)=>n+missed(group),0), over=hours>MISSED_LIMIT, words=over?limitText(hours):'';
        if (state.limit.hidden===over) state.limit.hidden=!over;
        if (state.limit.textContent!==words) state.limit.textContent=words;
        // The term's absences over every course above the courses: hidden when both are zero, otherwise only non-zero kinds.
        var term=state.term, said=absenceText(), away=groups.reduce((n,group)=>n+excused(group),0), has=hours>0||away>0;
        if (term.hidden===has) term.hidden=!has;
        var signature=language+'|'+hours+'|'+away;
        if (has && term.dataset.univerShown!==signature) {
            term.dataset.univerShown=signature;
            var title=document.createElement('span'); title.className='univer-app-attendance-term-title'; title.textContent=said.term;
            var nodes=[title];
            if (hours>0) nodes.push(absencePair('unexcused',said.unexcused,hours));
            if (away>0) nodes.push(absencePair('excused',said.excused,away));
            term.replaceChildren(...nodes);
        }
    }
    // Grades by date (the plan's grade calendar): every graded or absent cell of every course of the term, one month at a
    // time, a day's works listed under the month. Read from the page each pass; folded until opened; nothing is kept.
    var calendarView={open:false,month:'',day:''};
    function calendarText() {
        return language==='en'?{title:'Grades by date',months:['January','February','March','April','May','June','July','August','September','October','November','December'],
            days:['Mo','Tu','We','Th','Fr','Sa','Su'],of:m=>m,grades:n=>n+(n===1?' grade':' grades'),absences:n=>n+(n===1?' absence':' absences'),prev:'Previous month',next:'Next month',missed:'Absent',excused:'Absent, valid reason'}:
            language==='kz'?{title:'Бағалар күндер бойынша',months:['қаңтар','ақпан','наурыз','сәуір','мамыр','маусым','шілде','тамыз','қыркүйек','қазан','қараша','желтоқсан'],
            days:['Дс','Сс','Ср','Бс','Жм','Сн','Жс'],of:m=>m,grades:n=>n+' баға',absences:n=>n+' рет қатыспады',prev:'Алдыңғы ай',next:'Келесі ай',missed:'Қатыспады',excused:'Дәлелді себеппен қатыспады'}:
            {title:'Оценки по датам',months:['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'],
            days:['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],of:m=>({'январь':'января','февраль':'февраля','март':'марта','апрель':'апреля','май':'мая','июнь':'июня','июль':'июля','август':'августа','сентябрь':'сентября','октябрь':'октября','ноябрь':'ноября','декабрь':'декабря'})[m],
            grades:n=>n+' '+plural(n,'оценка','оценки','оценок'),absences:n=>n+' '+plural(n,'пропуск','пропуска','пропусков'),prev:'Предыдущий месяц',next:'Следующий месяц',missed:'Пропуск',excused:'Пропуск по уважительной причине'};
    }
    function plural(n,one,few,many) { var a=n%10,b=n%100; return a===1&&b!==11?one:a>=2&&a<=4&&(b<12||b>14)?few:many; }
    function pad(n) { return (n<10?'0':'')+n; }
    // «07.10» has no year: the course heading's teaching range («01.09.2026 - 12.12.2026») gives it; without one, the term
    // around today does (September–December this year or January–August of the next).
    function fullDate(value,range) {
        var m=String(value).match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/); if (!m) return '';
        var day=Number(m[1]), month=Number(m[2]); if (day<1||day>31||month<1||month>12) return '';
        var year=m[3]?Number(m[3].length===2?'20'+m[3]:m[3]):0;
        if (!year && range) { var key=month*100+day; year=range.from.getFullYear()===range.to.getFullYear()||key>=range.from.getMonth()*100+100+range.from.getDate()?range.from.getFullYear():range.to.getFullYear(); }
        if (!year) { var now=new Date(), y=now.getFullYear(), autumn=now.getMonth()>=7; year=autumn?(month>=8?y:y+1):(month>=8?y-1:y); }
        var date=new Date(year,month-1,day); if (date.getMonth()!==month-1) return '';
        return year+'-'+pad(month)+'-'+pad(day);
    }
    function courseRange(group) {
        var m=group.heading?headingText(group.heading).match(/(\d{2})\.(\d{2})\.(\d{4})\s*[-–]\s*(\d{2})\.(\d{2})\.(\d{4})/):null;
        return m?{from:new Date(+m[3],m[2]-1,+m[1]),to:new Date(+m[6],m[5]-1,+m[4])}:null;
    }
    function calendarItems(groups) {
        var items=[];
        groups.forEach(group=>{
            var range=courseRange(group);
            group.lessons.forEach(lesson=>lesson.tables.forEach(table=>worksOf(table,lesson.type).forEach(item=>{
                var key=fullDate(item.date,range); if (key) items.push({key,course:group.name||'',item});
            })));
        });
        return items;
    }
    function showCalendar(groups) {
        var box=state.calendar, t=calendarText(), items=calendarItems(groups);
        if (box.hidden===!!items.length) box.hidden=!items.length;
        if (!items.length) { box.dataset.univerShown=''; return; }
        var months=Array.from(new Set(items.map(i=>i.key.slice(0,7)))).sort();
        if (months.indexOf(calendarView.month)<0) calendarView.month=months[months.length-1];
        var inMonth=items.filter(i=>i.key.slice(0,7)===calendarView.month), days=Array.from(new Set(inMonth.map(i=>i.key))).sort();
        if (days.indexOf(calendarView.day)<0) calendarView.day=days[days.length-1];
        var graded=items.filter(i=>!i.item.absent).length, away=items.length-graded;
        var signature=language+'|'+calendarView.open+'|'+calendarView.month+'|'+calendarView.day+'|'+items.map(i=>i.key+i.course+i.item.label+i.item.value).join(';');
        if (box.dataset.univerShown===signature) return;
        var focused=box.contains(document.activeElement)?(document.activeElement.dataset.day||document.activeElement.dataset.move||document.activeElement.className):'';
        box.dataset.univerShown=signature;
        var nodes=[], toggle=document.createElement('button'); toggle.type='button'; toggle.className='univer-app-calendar-toggle'; toggle.setAttribute('aria-expanded',String(calendarView.open));
        var title=document.createElement('span'); title.className='univer-app-calendar-title'; title.textContent=t.title;
        var meta=document.createElement('span'); meta.className='univer-app-calendar-count'; meta.textContent=[t.grades(graded),away?t.absences(away):''].filter(Boolean).join(' · ');
        toggle.append(title,meta); toggle.addEventListener('click',()=>{ calendarView.open=!calendarView.open; showCalendar(model()); });
        nodes.push(toggle);
        if (calendarView.open) {
            var body=document.createElement('div'); body.className='univer-app-calendar-body';
            var year=Number(calendarView.month.slice(0,4)), month=Number(calendarView.month.slice(5,7));
            var head=document.createElement('div'); head.className='univer-app-calendar-head';
            var at=months.indexOf(calendarView.month);
            var move=(step,label,glyph)=>{ var b=document.createElement('button'); b.type='button'; b.className='univer-app-calendar-move'; b.dataset.move=step>0?'next':'prev'; b.setAttribute('aria-label',label); b.title=label; b.textContent=glyph; b.disabled=!months[at+step];
                b.addEventListener('click',()=>{ if (!months[at+step]) return; calendarView.month=months[at+step]; calendarView.day=''; showCalendar(model()); }); return b; };
            var name=document.createElement('b'); name.className='univer-app-calendar-month'; name.setAttribute('aria-live','polite'); name.textContent=t.months[month-1].charAt(0).toLocaleUpperCase()+t.months[month-1].slice(1)+' '+year;
            head.append(move(-1,t.prev,'‹'),name,move(1,t.next,'›'));
            var grid=document.createElement('div'); grid.className='univer-app-calendar-grid';
            t.days.forEach(d=>{ var n=document.createElement('span'); n.className='univer-app-calendar-weekday'; n.setAttribute('aria-hidden','true'); n.textContent=d; grid.appendChild(n); });
            var first=(new Date(year,month-1,1).getDay()+6)%7, count=new Date(year,month,0).getDate();
            for (var i=0;i<first;i++) { var gap=document.createElement('span'); gap.className='univer-app-calendar-gap'; grid.appendChild(gap); }
            for (var d=1;d<=count;d++) {
                var key=calendarView.month+'-'+pad(d), here=inMonth.filter(x=>x.key===key);
                if (!here.length) { var plain=document.createElement('span'); plain.className='univer-app-calendar-day'; plain.textContent=d; plain.setAttribute('aria-hidden','true'); grid.appendChild(plain); continue; }
                var g=here.filter(x=>!x.item.absent).length, a=here.length-g;
                var cell=document.createElement('button'); cell.type='button'; cell.className='univer-app-calendar-day'; cell.dataset.day=key; cell.setAttribute('aria-pressed',String(key===calendarView.day));
                cell.setAttribute('aria-label',d+' '+t.of(t.months[month-1])+': '+[g?t.grades(g):'',a?t.absences(a):''].filter(Boolean).join(', '));
                var number=document.createElement('span'); number.textContent=d; cell.appendChild(number);
                var marks=document.createElement('span'); marks.className='univer-app-calendar-marks'; marks.setAttribute('aria-hidden','true');
                if (g) { var dot=document.createElement('i'); dot.dataset.kind='grade'; dot.textContent=String(g); marks.appendChild(dot); }
                if (a) { var miss=document.createElement('i'); miss.dataset.kind='absent'; miss.textContent=here.find(x=>x.item.absent).item.value; marks.appendChild(miss); }
                cell.appendChild(marks);
                cell.addEventListener('click',(k=>()=>{ calendarView.day=k; showCalendar(model()); })(key));
                grid.appendChild(cell);
            }
            grid.addEventListener('keydown',event=>{
                if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||!event.target.matches('button[data-day]')) return;
                event.preventDefault(); var buttons=Array.from(grid.querySelectorAll('button[data-day]')), index=buttons.indexOf(event.target);
                index=event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowRight'?1:-1)));
                buttons[index].focus(); buttons[index].click();
            });
            var list=document.createElement('div'); list.className='univer-app-calendar-list';
            var chosen=Number(calendarView.day.slice(8,10)), heading=document.createElement('p'); heading.className='univer-app-calendar-date';
            heading.textContent=chosen+' '+t.of(t.months[month-1]);
            var rows=document.createElement('ul'), order=['lecture','seminar','sro'];
            inMonth.filter(x=>x.key===calendarView.day).sort((p,q)=>p.course.localeCompare(q.course)||order.indexOf(p.item.type)-order.indexOf(q.item.type)).forEach(x=>{
                var li=document.createElement('li'); li.className='univer-app-calendar-work'; if (x.item.absent) li.dataset.absent=x.item.absent;
                var what=document.createElement('span'); what.className='univer-app-calendar-what';
                var course=document.createElement('b'); course.textContent=x.course; var work=document.createElement('span'); work.textContent=workName(x.item); if (x.item.label) work.title=x.item.label;
                what.append(course,work);
                var score=document.createElement('span'); score.className='univer-app-calendar-score'; score.textContent=x.item.absent?(x.item.absent==='excused'?t.excused:t.missed):x.item.value;
                li.append(what,score); rows.appendChild(li);
            });
            list.append(heading,rows);
            body.append(head,grid,list); nodes.push(body);
        }
        box.replaceChildren(...nodes);
        if (focused) { var back=box.querySelector(focused.includes('-')&&/^\d{4}-/.test(focused)?'button[data-day="'+focused+'"]':focused==='next'||focused==='prev'?'button[data-move="'+focused+'"]':'.univer-app-calendar-toggle'); (back&&!back.disabled?back:box.querySelector('.univer-app-calendar-toggle'))?.focus({preventScroll:true}); }
    }
    function missed(group,type) { return group.lessons.filter(l=>!type||l.type===type).reduce((sum,lesson)=>sum+lesson.tables.reduce((n,table)=>n+tableAbsences(table).missed,0),0); }
    function excused(group,type) { return group.lessons.filter(l=>!type||l.type===type).reduce((sum,lesson)=>sum+lesson.tables.reduce((n,table)=>n+tableAbsences(table).excused,0),0); }
    function cell(cls,text) { var node=document.createElement('span'); node.className=cls; node.setAttribute('role','cell'); if (text!=null) node.textContent=text; return node; }
    // A period's name without its "(100)".
    function periodKey(value) { return value.replace(/\s*\(.*$/,'').replace(/\s+/g,''); }
    // Rows are class types, columns the control periods, the last row the course total: one number per place.
    // Once the course has its final mark, what is left to the next mark of a control period helps no one and is not said.
    function scoreTable(columns,rows,periods,finished) {
        var table=document.createElement('div'); table.className='univer-app-score-table'; table.setAttribute('role','table'); table.setAttribute('aria-label',text().totals);
        table.style.setProperty('--univer-columns',String(columns.length));
        var head=document.createElement('div'); head.className='univer-app-score-head'; head.setAttribute('role','row');
        var corner=document.createElement('span'); corner.setAttribute('role','columnheader'); corner.textContent=text().kind; head.appendChild(corner);
        columns.forEach(column=>{
            var name=document.createElement('span'); name.setAttribute('role','columnheader'); name.textContent=column.label;
            if (column.max) { var max=document.createElement('small'); max.textContent=text().outOf+' '+column.max; name.appendChild(max); }
            head.appendChild(name);
        });
        table.appendChild(head);
        rows.forEach(item=>{
            var row=document.createElement('div'); row.className='univer-app-type-row'; row.dataset.kind=item.type; row.setAttribute('role','row');
            var label=document.createElement('span'); label.className='univer-app-type-label'; label.setAttribute('role','rowheader'); label.textContent=text()[item.type]; row.appendChild(label);
            columns.forEach(column=>{
                var value=item.values.get(column.key)?.value||'';
                var score=cell('univer-app-score',value||'–'); score.setAttribute('aria-label',column.label+(column.max?' ('+column.max+')':'')+': '+(value||'–')); row.appendChild(score);
            });
            table.appendChild(row);
        });
        if (periods.length) {
            var total=document.createElement('div'); total.className='univer-app-score-total'; total.setAttribute('role','row');
            var name=document.createElement('span'); name.setAttribute('role','rowheader'); name.textContent=text().total; total.appendChild(name);
            columns.forEach(column=>{
                var found=periods.find(p=>periodKey(p.label)===column.key), value=found?.value||'';
                var said=text().total+', '+column.label+': '+(value||'–')+(found?.max?' / '+found.max:''), level=common.band(value,found?.max);
                var score=cell('univer-app-score');
                var number=document.createElement('b'); number.className='univer-app-score-value'; number.textContent=value||'–'; score.appendChild(number);
                var ratio=found?.max&&value?Number(value.replace(',','.'))/Number(found.max.replace(',','.')):NaN;
                if (isFinite(ratio)) { var bar=document.createElement('span'); bar.className='univer-app-score-bar'; bar.setAttribute('aria-hidden','true'); bar.style.setProperty('--univer-score',(Math.round(Math.max(0,Math.min(1,ratio))*1000)/10)+'%'); score.appendChild(bar); }
                // The course total out of 100 shows its band and what is left to the next mark.
                if (level) {
                    score.dataset.univerBand=level.band; said+='. '+common.bandWords(language)[level.band];
                    var note=finished?common.bandWords(language)[level.band]:common.bandNote(level,language), next=document.createElement('span'); next.className='univer-app-score-next'; next.setAttribute('aria-hidden','true'); next.textContent=note; score.appendChild(next);
                    // What is left is the part a parent looks for: it stands out; a reached goal or the top band is plain.
                    if (level.next&&!finished) next.dataset.univerLeft='true';
                    if (!finished&&(level.next||level.reached)) said+=', '+note;
                }
                score.setAttribute('aria-label',said);
                total.appendChild(score);
            });
            table.appendChild(total);
        }
        return table;
    }
    function id(node) { if (!identities.has(node)) identities.set(node,++sequence); return identities.get(node); }
    function kind(value) {
        if (/^(лекц|дәріс|lecture)/i.test(value)) return 'lecture';
        if (/^(семинар|seminar)/i.test(value)) return 'seminar';
        if (/^(ср[ос]|сро[п]?|с[өо]ж|б[өо]ж|independent|self[ -]?study)/i.test(value)) return 'sro';
        return '';
    }
    function before(a,b) { return !!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING); }
    function boundary(cell) {
        var row=cell.closest('tr');
        return row && Array.from(row.cells).every(c=>c===cell || !clean(c)) ? row : cell;
    }
    function model() {
        var root=document.querySelector('#l4'); if (!root) return [];
        var events=[];
        root.querySelectorAll('.ct').forEach(cell=>{
            if (cell.closest('#tools,.univer-app-attendance-summary')) return;
            // Observed course headings contain the teaching date range; summary cells contain bold RK totals.
            if (/\d{2}\.\d{2}\.\d{4}\s*[-–]\s*\d{2}\.\d{2}\.\d{4}/.test(clean(cell))) events.push({tag:'course',cell,start:boundary(cell)});
            else if (cell.querySelector('b,strong') && /(?:РК|RK|МБ|АБ)\s*[12]/i.test(clean(cell))) events.push({tag:'overall',cell,start:boundary(cell)});
        });
        root.querySelectorAll('a.lt[href*="/student/attendance/show/"],a[data-univer-lesson-label]').forEach(link=>{
            var type=kind(clean(link));
            var cell=link.closest('.ts') || link.parentElement;
            events.push({tag:'lesson',cell,link,type,start:boundary(cell)});
        });
        events.sort((a,b)=>a.start===b.start?0:before(a.start,b.start)?-1:1);
        // One walk of the page for every lesson's tables, not one per lesson.
        var inner=Array.from(root.querySelectorAll('table.inner')), groups=[], group=null;
        events.forEach((event,index)=>{
            if (event.tag==='course') {
                if (group) group.end=event.start;
                var source=headingText(event.cell);
                var name=source.match(/^(.*?)\s*(?:\(\[|\d{2}\.\d{2}\.\d{4})/)?.[1]?.trim()||source;
                group={heading:event.cell,start:event.start,end:null,token:source.normalize('NFC').toLocaleLowerCase(),name,lessons:[],overall:null,formula:common.examFormula(source)}; groups.push(group);
            }
            else if (event.tag==='overall') { if (group) group.overall=event.cell; }
            else {
                // A single-group attendance/show page may omit the full-course heading.
                if (!group) { group={heading:null,lessons:[],overall:null}; groups.push(group); }
                event.end=events[index+1]?.start || null; group.lessons.push(event);
                event.tables=inner.filter(table=>before(event.start,table) && (!event.end || before(table,event.end)) && !table.contains(event.start));
            }
        });
        return groups.filter(group=>group.heading||group.lessons.some(lesson=>lesson.type));
    }
    /* What each grade was given for. A graded cell carries only the teacher's label in its title ("семинар 2", "СРО1.");
       the date is the header above it. The topic and the maximum come from the student's own printed syllabus, matched
       by that label (syllabus-tasks.js matchWork), and the list says so; without that syllabus the label stands alone. */
    var SCORE=/^\d+(?:[.,]\d+)?$/;
    function graded(cell) { return cell.tagName==='TD' && !!(cell.getAttribute('title')||'').trim() && SCORE.test(clean(cell)); }
    function hasWorks(group) { return group.lessons.some(lesson=>lesson.tables.some(table=>Array.from(table.querySelectorAll('td[title]')).some(graded))); }
    // In the reading layout an open course shows its list first; the site's grid waits behind a button (Original: as it was).
    function hasRows(group) { return group.lessons.some(lesson=>lesson.tables.some(table=>ownRows(table).some(row=>Array.from(row.cells).some(cell=>absent(cell)||graded(cell))))); }
    // Classes the syllabus does not number are said once above the list, not under every grade.
    function workSource(group,plan,t) {
        var given=group.lessons.flatMap(lesson=>lesson.tables.flatMap(table=>worksOf(table,lesson.type))).filter(item=>!item.absent), known=given.filter(item=>window.__univerSyllabusV1?.matchWork?.(plan.entries,item.label)).length;
        return known===given.length?t.workNote:known?t.workGaps:t.workOther;
    }
    function gridHidden(group) { return !!group.heading&&!gridOpen.get(group.token)&&hasRows(group); }
    // An absence is a row of the list too: the journal's «н» (or an excused mark) in a class's date cell.
    function absent(cell) { var mark=cell.tagName==='TD'?clean(cell):''; return common.missed(mark)?'missed':EXCUSED.test(mark)?'excused':''; }
    function worksOf(table,type) {
        var rows=ownRows(table), grid=[], found=[];
        rows.forEach((row,r)=>{
            if (!grid[r]) grid[r]=[];
            var column=0;
            Array.from(row.cells).forEach(cell=>{
                while (grid[r][column]) column++;
                for (var y=r;y<r+cell.rowSpan;y++) { if (!grid[y]) grid[y]=[]; for (var x=column;x<column+cell.colSpan;x++) grid[y][x]=cell; }
                column+=cell.colSpan;
            });
        });
        // The control period (РК1, РК2) is the table's first header, «РК1 (100)».
        var first=rows[0]?.cells[0], period=first?.tagName==='TH'?(clean(first).match(/(?:РК|RK|МБ|АБ)\s*\d/i)?.[0]||''):'';
        rows.forEach((row,r)=>(grid[r]||[]).forEach((cell,c)=>{
            if (cell.parentElement!==row || grid[r][c-1]===cell) return;
            var miss=absent(cell); if (!miss && !graded(cell)) return;
            var head=null;
            for (var y=r-1;y>=0&&!head;y--) if (grid[y]?.[c]?.tagName==='TH') head=grid[y][c];
            var date=head?clean(head):'';
            found.push({date:date.match(/\d{1,2}\.\d{1,2}(?:\.\d{2,4})?/)?.[0]||date,label:(cell.getAttribute('title')||'').replace(/\s+/g,' ').trim(),value:clean(cell),cell,type:type||'',absent:miss,period:period.replace(/\s+/g,'').toUpperCase()});
        }));
        return found;
    }
    // «семинар 4», «СРО1.», «СРО/СРОП 8» read as «Семинар 4», «СРО 1», «СРО 8»; the teacher's own words stay in the title.
    function shortKind() { return language==='en'?{lecture:'Lecture',seminar:'Seminar',sro:'Self-study'}:language==='kz'?{lecture:'Дәріс',seminar:'Семинар',sro:'СӨЖ'}:{lecture:'Лекция',seminar:'Семинар',sro:'СРО'}; }
    function workName(item) {
        var type=kind(item.label)||item.type, number=item.label.match(/(\d+)\D*$/)?.[1], name=shortKind()[type];
        return name?(number?name+' '+number:name):item.label||'—';
    }
    // Class order inside a control period: by date (day.month; a term never runs from December into September), then by type.
    function dayOf(item) { var m=item.date.match(/^(\d{1,2})\.(\d{1,2})/); return m?Number(m[2])*100+Number(m[1]):9999; }
    function workRow(item,plan) {
        var t=text(), li=document.createElement('li'); li.className='univer-app-work'; li.tabIndex=0;
        var type=kind(item.label)||item.type; if (type) li.dataset.kind=type;
        var main=document.createElement('span'); main.className='univer-app-work-main';
        var head=document.createElement('span'); head.className='univer-app-work-head';
        var name=document.createElement('b'); name.className='univer-app-work-name'; name.textContent=workName(item); if (item.label) name.title=item.label;
        var date=document.createElement('span'); date.className='univer-app-work-date'; date.textContent=item.date;
        head.append(name,date); main.appendChild(head);
        var entry=!item.absent&&plan.state==='ready'?window.__univerSyllabusV1?.matchWork?.(plan.entries,item.label):null;
        if (entry) {
            var topic=document.createElement('span'); topic.className='univer-app-work-topic';
            topic.textContent=entry.topic.length>220?entry.topic.slice(0,220).replace(/\s+\S*$/,'')+'…':entry.topic; topic.title=entry.topic;
            main.appendChild(topic);
        }
        var score=document.createElement('span'); score.className='univer-app-work-score';
        if (item.absent) {
            li.dataset.absent=item.absent;
            var mark=document.createElement('b'); mark.textContent=item.value; score.appendChild(mark);
            var why=document.createElement('small'); why.textContent=item.absent==='excused'?t.workExcused:t.workMissed; score.appendChild(why);
        }
        else {
            var value=document.createElement('b'); value.textContent=item.value; score.appendChild(value);
            if (entry && entry.score>0) { var max=document.createElement('small'); max.textContent=t.outOf+' '+String(entry.score).replace('.',language==='en'?'.':','); score.appendChild(max); }
        }
        li.append(main,score);
        li.setAttribute('aria-label',[name.textContent,item.date,main.querySelector('.univer-app-work-topic')?.textContent,Array.from(score.children).map(n=>n.textContent).join(' ')].filter(Boolean).join(', '));
        // Pointing at a row lights its cell in the journal grid, when the grid is shown.
        var lit=on=>{ if (on) markCell(item.cell,'univer-app-work-lit'); else item.cell.classList.remove('univer-app-work-lit'); };
        li.addEventListener('mouseenter',()=>lit(true)); li.addEventListener('mouseleave',()=>lit(false));
        li.addEventListener('focus',()=>lit(true)); li.addEventListener('blur',()=>lit(false));
        return li;
    }
    // A course's grades and absences, one list per control period in class order, the period's total from the course row.
    function workList(lessons,group,plan) {
        var items=[]; lessons.forEach(lesson=>lesson.tables.forEach(table=>items.push(...worksOf(table,lesson.type))));
        if (!items.length) return null;
        var order=['lecture','seminar','sro'], t=text(), totals=group.overall?scores(clean(group.overall)):[];
        items.forEach((item,index)=>item.index=index);
        items.sort((a,b)=>(a.period===b.period?0:a.period<b.period?-1:1)||dayOf(a)-dayOf(b)||order.indexOf(a.type)-order.indexOf(b.type)||a.index-b.index);
        var box=document.createElement('div'); box.className='univer-app-works'; box.setAttribute('role','group'); box.setAttribute('aria-label',t.works);
        var part=null, current=null;
        items.forEach(item=>{
            if (!part || item.period!==current) {
                current=item.period;
                var heading=document.createElement('p'); heading.className='univer-app-works-period';
                var label=document.createElement('b'); label.textContent=current||t.works; heading.appendChild(label);
                var total=totals.find(p=>periodKey(p.label).toUpperCase()===current);
                if (current && total && total.value!=='') { var sum=document.createElement('span'); sum.textContent=t.periodSum+' '+total.value+(total.max?' '+t.outOf+' '+total.max:''); heading.appendChild(sum); }
                part=document.createElement('ul'); part.className='univer-app-works-list';
                box.append(heading,part);
            }
            part.appendChild(workRow(item,plan));
        });
        return box;
    }
    // One course's syllabus rows: found at once when the syllabus is known, otherwise asked of study-links.js one course
    // at a time; the page is drawn again when an answer comes.
    var plans=new Map(), planQueue=[], planBusy=false, planEpoch=0;
    function planFor(group) {
        var known=plans.get(group.token); if (known) return known;
        var study=window.__univerStudyV1, syllabus=window.__univerSyllabusV1;
        var href=study?.courseHref?.(group.name)||syllabus?.courseByName?.(group.name,language)||'';
        var entries=href?syllabus?.workPlan?.(href):null, exam=href?syllabus?.workExam?.(href):undefined;
        if (entries&&exam!==undefined) known={state:'ready',entries,exam};
        else if (typeof study?.ownPlan!=='function') return {state:entries?'ready':'none',entries:entries||null,exam:null};
        else { known={state:entries?'ready':'pending',entries:entries||null,exam:undefined}; planQueue.push(group); }
        plans.set(group.token,known); pumpPlans(); return known;
    }
    function pumpPlans() {
        if (planBusy || !planQueue.length) return;
        planBusy=true;
        var group=planQueue.shift(), epoch=planEpoch;
        var study=window.__univerStudyV1, had=plans.get(group.token)?.entries||null;
        // The rows, unless already known, then the exam's share from the same (now read) syllabus.
        Promise.resolve().then(()=>had||study.ownPlan(group.name)).then(entries=>Array.isArray(entries)?entries:null,()=>null).then(entries=>
            Promise.resolve().then(()=>entries&&typeof study.ownExam==='function'?study.ownExam(group.name):null).then(exam=>exam>=1?exam:null,()=>null).then(exam=>({entries,exam}))
        ).then(({entries,exam})=>{
            if (epoch!==planEpoch) return;
            planBusy=false; plans.set(group.token,{state:entries?'ready':'none',entries,exam});
            pumpPlans();
            if (state) apply(language);
        }).catch(()=>{}); // a page gone meanwhile (its document closed) has nothing to redraw
    }
    // A page without course headings (one class's page) keeps a list under each class type's tables.
    function placeWorks(groups) {
        groups.forEach(group=>{
            if (group.heading) return;
            group.lessons.forEach(lesson=>{
                var list=lesson.tables.length?workList([lesson],group,{state:'none',entries:null}):null; if (!list) return;
                var last=lesson.tables[lesson.tables.length-1], box=last.parentElement?.closest('td');
                var anchor=[last.closest('.univer-app-table-scroll'),last.closest('div.inner')].find(node=>node&&box?.contains(node))||last;
                anchor.after(list); owned.push(list);
            });
        });
    }
    function markSum(cell) { markCell(cell,'univer-app-sum'); }
    function markCell(cell,name) {
        if (!marked.has(cell)) marked.set(cell,!cell.hasAttribute('class'));
        cell.classList.add(name);
    }
    function clearTableMarks(table) {
        ownRows(table).forEach(row=>Array.from(row.cells).forEach(cell=>{
            if (!marked.has(cell)) return;
            cell.classList.remove('univer-app-sum','univer-app-absent','univer-app-excused','univer-app-empty-col','univer-app-work-lit');
        }));
    }
    function sums(table) {
        var rows=ownRows(table), entries=[], grid=[];
        // Logical columns account for the observed two-row RK label and any merged date headings.
        rows.forEach((row,r)=>{
            if (!grid[r]) grid[r]=[];
            var column=0;
            Array.from(row.cells).forEach(cell=>{
                while (grid[r][column]) column++;
                for (var y=r;y<r+cell.rowSpan;y++) {
                    if (!grid[y]) grid[y]=[];
                    for (var x=column;x<column+cell.colSpan;x++) grid[y][x]=cell;
                }
                column+=cell.colSpan;
            });
        });
        var sumCells=new Set();
        rows.forEach((row,r)=>{
            var last=grid[r]?.length-1, header=grid[r]?.[last];
            if (!header || header.tagName!=='TH' || !/^(сумма|sum|total|жиыны|барлығы)$/i.test(clean(header))) return;
            var period=clean(grid[r][0]); markSum(header); sumCells.add(header);
            for (var n=r+1;n<rows.length;n++) {
                var value=grid[n]?.[last];
                if (!value || value.tagName!=='TD') break;
                // A spanned value is a single server total, never count it twice.
                markSum(value); sumCells.add(value); if (!entries.some(e=>e.cell===value)) entries.push({period,value:clean(value),cell:value});
            }
        });
        // Columns without a date or a mark are hidden reversibly per RK section (header row(s) + following mark rows),
        // so an empty column in RK2 is hidden even when RK1 has a date at the same column index.
        var sections=[];
        for (var r=0;r<rows.length;r++) {
            var hasTh=Array.from(rows[r].cells).some(cell=>cell.tagName==='TH');
            var prevTd=r>0&&Array.from(rows[r-1].cells).some(cell=>cell.tagName==='TD');
            if (!sections.length || (hasTh && prevTd)) sections.push({start:r,end:r+1});
            else sections[sections.length-1].end=r+1;
        }
        sections.forEach(sec=>{
            var width=0;
            for (var y=sec.start;y<sec.end;y++) width=Math.max(width,grid[y]?.length||0);
            var blank=new Array(width).fill(false);
            for (var c=0;c<width;c++) {
                var seen=false, empty=true;
                for (var y=sec.start;y<sec.end;y++) {
                    var cell=grid[y]?.[c];
                    if (!cell) continue;
                    seen=true;
                    if (sumCells.has(cell) || clean(cell)) { empty=false; break; }
                }
                blank[c]=seen&&empty;
            }
            for (var c=0;c<width;c++) {
                if (!blank[c]) continue;
                var ok=true;
                for (var y=sec.start;y<sec.end;y++) {
                    var cell=grid[y]?.[c];
                    if (!cell) continue;
                    if (cell.colSpan>1) {
                        for (var k=0;k<width;k++) if (grid[y][k]===cell && !blank[k]) { ok=false; break; }
                        if (!ok) break;
                    }
                    if (cell.rowSpan>1) {
                        for (var ry=0;ry<grid.length;ry++) if ((ry<sec.start||ry>=sec.end)&&grid[ry]?.[c]===cell) { ok=false; break; }
                        if (!ok) break;
                    }
                }
                if (!ok) continue;
                for (var y=sec.start;y<sec.end;y++) { var cell=grid[y]?.[c]; if (cell) markCell(cell,'univer-app-empty-col'); }
            }
        });
        return entries;
    }
    // One read of a table's text stands for its totals until that text changes. Lengths plus the text fix each cell's
    // string, so a later pass can reuse the totals instead of walking the grid again.
    var tableFacts=new WeakMap();
    function factsFor(table) {
        var raw=table.textContent||'';
        var facts=tableFacts.get(table);
        if (!facts || facts.raw!==raw) { facts={raw:raw,text:raw.replace(/\s+/g,' ').trim(),snapshot:null,entries:null,absences:null}; tableFacts.set(table,facts); }
        return facts;
    }
    function snapshot(table) {
        var rows=ownRows(table), parts=[String(rows.length)];
        for (var r=0;r<rows.length;r++) {
            var cells=rows[r].cells; parts.push(String(cells.length));
            for (var c=0;c<cells.length;c++) { var cell=cells[c]; parts.push(cell.tagName,String(cell.rowSpan),String(cell.colSpan),String((cell.textContent||'').length)); }
        }
        return parts.join('\u0000');
    }
    function ensureTable(table) {
        var facts=factsFor(table), shot=snapshot(table);
        if (facts.entries && facts.snapshot===shot) return facts;
        clearTableMarks(table);
        facts.snapshot=shot; facts.entries=sums(table); facts.absences=absences(table); return facts;
    }
    function tableText(table) { return factsFor(table).text; }
    function tableSums(table) { return ensureTable(table).entries; }
    function tableAbsences(table) { return ensureTable(table).absences; }
    function setHidden(node,value) {
        if (!hidden.has(node)) hidden.set(node,{value:node.hidden,attribute:node.getAttribute('hidden'),classAbsent:!node.hasAttribute('class')});
        var next=hidden.get(node).value||value;
        if (node.hidden!==next) node.hidden=next;
        node.classList.add('univer-app-attendance-part');
    }
    // An open course's class log reads as one card with its course: the course row is the top, each class type's rows
    // follow (a type's first row carries its name and teacher), and the last row closes the card. Only the site's own
    // rows beside the course row are marked; release removes the marks.
    var journal=new Map(), closing=new Map(), shut=new Map(), pendingOpen=new Map(), rowAnims=new Map(), openSeq=0;
    function trackRowAnim(row,anim) {
        if (!anim) return;
        var set=rowAnims.get(row); if (!set) rowAnims.set(row,set=new Set());
        set.add(anim);
        var clear=()=>{ var cur=rowAnims.get(row); if (cur) { cur.delete(anim); if (!cur.size) rowAnims.delete(row); } };
        var prevFinish=anim.onfinish, prevCancel=anim.oncancel;
        anim.onfinish=function(){ clear(); prevFinish?.apply(this,arguments); };
        anim.oncancel=function(){ clear(); prevCancel?.apply(this,arguments); };
    }
    function cancelRowAnims(rows) {
        var list=rows||Array.from(rowAnims.keys());
        list.forEach(row=>{ var set=rowAnims.get(row); if (!set) return; rowAnims.delete(row); set.forEach(anim=>{ try { anim.cancel?.(); } catch (_) {} }); });
    }
    // A row about to grow, held shut by its own style (the row's style attribute as it was is kept and put back).
    function shutRow(row) { if (!shut.has(row)) shut.set(row,row.getAttribute('style')); row.style.setProperty('max-height','1px'); row.style.setProperty('margin-bottom','0px'); row.style.setProperty('visibility','hidden'); }
    function unshutRow(row) {
        if (!shut.has(row)) return;
        var was=shut.get(row); shut.delete(row);
        if (was===null) row.removeAttribute('style'); else row.setAttribute('style',was);
    }
    function markJournal(group,rows) {
        var top=group.start;
        if (!group.heading || top?.tagName!=='TR') return;
        var shown=rows.filter(row=>row.tagName==='TR' && row.parentElement===top.parentElement && !row.hidden && !row.querySelector(':scope>td.pd'));
        if (!shown.length) return;
        var starts=new Set(group.lessons.map(lesson=>lesson.start));
        [top].concat(shown).forEach(row=>{ row.setAttribute('data-univer-journal',row===top?'top':starts.has(row)?'head':'body'); journal.set(row,group.token); });
        shown[shown.length-1].setAttribute('data-univer-journal-end','');
    }
    function journalOf(token) { return Array.from(journal.keys()).filter(row=>journal.get(row)===token && row.getAttribute('data-univer-journal')!=='top'); }
    function unmarkJournal(token) {
        journal.forEach((owner,row)=>{ if (token===undefined || owner===token) { cancelRowAnims([row]); unshutRow(row); row.removeAttribute('data-univer-journal'); row.removeAttribute('data-univer-journal-end'); journal.delete(row); } });
    }
    // A fold still running is let go: its rows come back as they were, and its change is not made.
    function stopClosing() { pendingOpen.clear(); cancelRowAnims(); var runs=Array.from(closing.values()); closing.clear(); runs.forEach(rows=>rows.forEach(row=>window.__univerMotionUI?.stop(row))); }
    function resetVisibility() {
        unmarkJournal();
        hidden.forEach((record,node)=>{
            if (record.attribute===null) node.removeAttribute('hidden'); else node.setAttribute('hidden',record.attribute);
            node.classList.remove('univer-app-attendance-part');
            if (record.classAbsent&&!node.className) node.removeAttribute('class');
        }); hidden.clear();
    }
    function makeLabel(link) {
        if (!labels.has(link)) {
            var caption=document.createElement('span'); caption.className='univer-app-lesson-label';
            var attrs=['hidden','data-univer-lesson-label','aria-hidden','tabindex'].map(name=>[name,link.getAttribute(name)]);
            link.after(caption); link.hidden=true; link.setAttribute('data-univer-lesson-label','true'); link.setAttribute('aria-hidden','true'); link.tabIndex=-1;
            labels.set(link,{caption,attrs,signature:null});
        }
        var record=labels.get(link), signature=language+'|'+clean(link); if (record.signature===signature) return;
        record.signature=signature;record.caption.replaceChildren();
        var parts=clean(link).match(/^(.+?)\s+[-–—]\s+(.+)$/), title=document.createElement('strong'), type=kind(clean(link));
        if (type) record.caption.dataset.kind=type;
        if (!parts) {record.caption.textContent=clean(link);return;}
        title.textContent=text()[type+'Label'];record.caption.appendChild(title);
        if (parts) {var teacher=document.createElement('span');teacher.textContent=parts[2];record.caption.appendChild(teacher);}
    }
    // Keep source links and their listeners for Original mode, but prevent programmatic activation in Reading mode too.
    document.addEventListener('click',event=>{
        if (state && event.target.closest?.('a[data-univer-lesson-label]')) { event.preventDefault(); event.stopImmediatePropagation(); }
    },true);
    function insertAfterCell(cell,node,above) {
        if (cell.matches('td,th') && cell.parentElement?.tagName==='TR') {
            var row=document.createElement('tr'), holder=document.createElement('td'); row.className='univer-app-attendance-owned';
            holder.colSpan=Array.from(cell.parentElement.cells).reduce((sum,c)=>sum+c.colSpan,0); holder.appendChild(node); row.appendChild(holder); if(above)cell.parentElement.before(row);else cell.parentElement.after(row); owned.push(row); return row;
        } else { if(above)cell.before(node);else cell.after(node); owned.push(node); return node; }
    }
    function courseHeader(cell) { return Array.from(cell?.children||[]).find(node=>node.classList.contains('univer-app-course-heading'))||null; }
    // The heading text without the totals this module may have put into the same cell.
    function headingText(cell) {
        var source=cell.querySelector('.univer-app-course-source'); if (source) return clean(source);
        if (!cell.querySelector('.univer-app-attendance-summary')) return clean(cell);
        var copy=cell.cloneNode(true); copy.querySelectorAll('.univer-app-attendance-summary').forEach(node=>node.remove()); return clean(copy);
    }
    function compensate(anchor,mutate) {
        var top=anchor?.isConnected?anchor.getBoundingClientRect().top:null;
        var out=mutate();
        if (anchor?.isConnected && top!==null) {
            var delta=anchor.getBoundingClientRect().top-top;
            if (Math.abs(delta)>=1) {
                var y=Math.max(0,(window.scrollY||window.pageYOffset||0)+delta);
                try { window.scrollTo?.({top:Math.round(y),left:window.scrollX||0,behavior:'instant'}); } catch (_) {}
            }
        }
        return out;
    }
    // РК1 and РК2 of a course whose heading names the known formula, both set (0 is a period not graded yet) and no exam
    // score yet: what the exam calculator needs from the journal itself.
    function examInput(group) {
        if (!group.heading||!group.formula||!group.overall) return null;
        if (finalOf(group)) return null;
        var periods=periodsOf(group), find=n=>periods.find(p=>new RegExp('^(?:РК|АБ|RK)'+n+'$','i').test(p.label)&&p.max==='100');
        if (periods.some(p=>/^(?:Экз|Exam|Емтих)/i.test(p.label)&&Number(p.value)>0)) return null;
        var a=find(1), b=find(2);
        return a&&b&&Number(a.value.replace(',','.'))>0&&Number(b.value.replace(',','.'))>0?{rk1:a.value,rk2:b.value}:null;
    }
    // What the exam needs for each mark, with the share read from the student's own syllabus; null while it is unknown.
    function examFor(group) {
        var input=examInput(group); if (!input) return null;
        var plan=planFor(group), items=plan.exam>=1?common.examNeed(input.rk1,input.rk2,plan.exam):null;
        return items?{share:plan.exam,items}:null;
    }
    function examBlock(found) {
        var words=common.examWords(language), names=common.bandWords(language), wanted=common.goalMark(common.goal());
        var box=document.createElement('div'); box.className='univer-app-exam-need'; box.setAttribute('role','group'); box.setAttribute('aria-label',words.title);
        var title=document.createElement('p'); title.className='univer-app-exam-need-title'; title.textContent=words.title; title.setAttribute('aria-hidden','true');
        var list=document.createElement('ul'); list.className='univer-app-exam-need-list';
        found.items.forEach(item=>{
            var line=document.createElement('li'); line.dataset.state=item.state; line.dataset.univerBand=item.band;
            if (item.mark===wanted) line.dataset.univerGoal='true';
            var name=document.createElement('span'); name.className='univer-app-exam-need-name'; name.textContent=names[item.band]+' · '+item.mark;
            var value=document.createElement('b'); value.className='univer-app-exam-need-value'; value.textContent=common.examSays(item,language);
            line.append(name,value); list.appendChild(line);
        });
        var how=document.createElement('p'); how.className='univer-app-exam-need-how'; how.textContent=common.examHow(found.share,language);
        box.append(title,list,how); return box;
    }
    // A finished course: the exam and the course total with the site's letter, in the place of the exam calculator.
    function finalBlock(final) {
        var t=courseText(), box=document.createElement('div'); box.className='univer-app-exam-need univer-app-course-final'; box.setAttribute('role','group'); box.setAttribute('aria-label',t.total);
        var list=document.createElement('ul'); list.className='univer-app-exam-need-list';
        [[t.exam,final.exam,''],[t.total,final.total,final.letter]].forEach(part=>{
            var line=document.createElement('li'), level=common.band(part[1],'100');
            var bad=common.failed(part[2]), words=common.bandWords(language);
            if (level) line.dataset.univerBand=bad?'low':level.band;
            var name=document.createElement('span'); name.className='univer-app-exam-need-name'; name.textContent=part[0]+(part[2]&&level?' · '+words[bad?'failed':level.band].toLocaleLowerCase():'');
            var value=document.createElement('b'); value.className='univer-app-exam-need-value'; value.textContent=part[1]+' '+text().outOf+' 100';
            line.append(name,value);
            if (part[2]) { var letter=document.createElement('span'); letter.className='univer-app-course-letter'; letter.textContent=part[2]; value.appendChild(letter); }
            list.appendChild(line);
        });
        var how=document.createElement('p'); how.className='univer-app-exam-need-how';
        var link=document.createElement('a'); link.href='/student/attestation/'+(location.pathname.match(/\/full\/(\d{4}\/\d)\/?$/)?.[1]||''); link.textContent=t.source; how.appendChild(link);
        box.append(list,how); return box;
    }
    function summary(group,open) {
        var box=document.createElement('section'); box.className='univer-app-attendance-summary';
        var body=document.createElement('div'); body.className='univer-app-summary-body';
        // A class-type filter is about the class log; the course total would only repeat what the filter hides.
        if (group.overall && selected!=='all') setHidden(boundary(group.overall),true);
        var periods=[];
        if (group.overall && selected==='all') {
            periods=periodsOf(group);
            // The visible copy is passive text. Original restores the unchanged server nodes in their original place.
            setHidden(boundary(group.overall),true);
        }
        var types=selected==='all'?['lecture','seminar','sro']:[selected], any=false, rows=[];
        types.forEach(type=>{
            var lessons=group.lessons.filter(l=>l.type===type); if (!lessons.length) return;
            any=true;
            var values=new Map();
            lessons.forEach(lesson=>lesson.tables.forEach(table=>tableSums(table).forEach(entry=>{
                if (!values.has(entry.period)) values.set(entry.period,[]);
                values.get(entry.period).push(entry.value);
            })));
            var totals=new Map();
            values.forEach((items,period)=>{
                var numeric=items.every(value=>/^-?\d+(?:[.,]\d+)?$/.test(value));
                var precision=Math.max(...items.map(value=>(value.match(/[.,](\d+)$/)?.[1]||'').length)), scale=Math.pow(10,precision);
                numeric=numeric&&precision<=8&&items.every(value=>Math.abs(Number(value.replace(',','.')))*scale<Number.MAX_SAFE_INTEGER/items.length);
                var total=numeric?String(items.reduce((sum,v)=>sum+Math.round(Number(v.replace(',','.'))*scale),0)/scale):items.filter(Boolean).join(' + ');
                totals.set(periodKey(period),{period,value:total||''});
            });
            rows.push({type,values:totals});
        });
        var columns=periods.map(p=>({key:periodKey(p.label),label:p.label,max:p.max}));
        rows.forEach(row=>row.values.forEach((entry,key)=>{
            if (!columns.some(c=>c.key===key)) columns.push({key,label:key,max:entry.period.match(/\(\s*(\d+(?:[.,]\d+)?)\s*\)/)?.[1]||''});
        }));
        if (columns.length) body.appendChild(scoreTable(columns,rows,periods,!!finalOf(group)));
        else rows.forEach(item=>{
            var row=document.createElement('div'); row.className='univer-app-type-row'; row.dataset.kind=item.type;
            var label=document.createElement('span'); label.className='univer-app-type-label'; label.textContent=text()[item.type]; row.appendChild(label);
            var value=document.createElement('span'); value.className='univer-app-type-empty'; value.textContent=text().ungraded; row.appendChild(value);
            body.appendChild(row);
        });
        // What the exam needs for each mark, under the totals (all class types only: it is about the course total).
        if (selected==='all'&&answers.get(group.token)?.attested) { var taken=document.createElement('p'); taken.className='univer-app-attendance-taken'; taken.textContent=courseText().fromAttestation; body.appendChild(taken); }
        var final=selected==='all'?finalOf(group):null, exam=selected==='all'?examFor(group):null;
        if (final) body.appendChild(finalBlock(final)); else if (exam) body.appendChild(examBlock(exam));
        // Anything the server wrote that is not a recognised period stays readable as its own line.
        if (group.overall && selected==='all' && !periods.length) { var value=document.createElement('p');value.className='univer-app-attendance-overall-value';value.textContent=clean(group.overall);body.appendChild(value); }
        // Absences of the shown class types: hidden when both are zero; otherwise only non-zero kinds as tinted pills.
        var gone=types.map(type=>({type,count:missed(group,type)})).filter(item=>item.count>0);
        var away=selected==='all'?excused(group):types.reduce((n,type)=>n+excused(group,type),0);
        if (!any) { var empty=document.createElement('p'); empty.className='univer-app-attendance-nothing'; empty.textContent=selected==='all'?courseText().empty:text().empty; body.appendChild(empty); }
        var known=gone.reduce((n,item)=>n+item.count,0), sum=selected==='all'?missed(group):known;
        if (sum>0 || away>0) {
            var lost=document.createElement('p'), words=absenceText(); lost.className='univer-app-attendance-absences';
            var lostLabel=document.createElement('span'); lostLabel.className='univer-app-attendance-absences-label'; lostLabel.textContent=words.label;
            lost.appendChild(lostLabel);
            if (sum>0) {
                var unexcused=absencePair('unexcused',words.unexcused,sum);
                // Classes of no known type (labs) are in the total; the breakdown names them too, so its parts add up.
                if (sum>known&&gone.length) gone.push({type:'other',count:sum-known});
                if (gone.length>1) { var parts=document.createElement('small'); parts.textContent=gone.map(item=>words[item.type]+' '+item.count).join(', '); unexcused.appendChild(parts); }
                lost.appendChild(unexcused);
            }
            if (away>0) lost.appendChild(absencePair('excused',words.excused,away));
            body.appendChild(lost);
        }
        box.appendChild(body);
        // Where the topics under the grades come from; shown only while the class log is open.
        if (group.heading && hasWorks(group)) {
            var plan=planFor(group), t=text(), source=document.createElement('p'); source.className='univer-app-work-note'; source.dataset.state=plan.state;
            source.textContent=plan.state==='ready'?workSource(group,plan,t):plan.state==='pending'?t.workPending:t.workNone;
            box.appendChild(source);
        }
        if (group.heading && hasRows(group)) {
            var shownLessons=group.lessons.filter(lesson=>selected==='all'||lesson.type===selected);
            var works=workList(shownLessons,group,hasWorks(group)?planFor(group):{state:'none',entries:null}); if (works) box.appendChild(works);
            var gridButton=document.createElement('button'); gridButton.type='button'; gridButton.className='univer-app-attendance-grid-toggle';
            var gridShown=!gridHidden(group); gridButton.setAttribute('aria-expanded',String(gridShown)); gridButton.textContent=gridShown?text().hideGrid:text().showGrid;
            gridButton.addEventListener('click',event=>{
                gridOpen.set(group.token,!gridOpen.get(group.token)); focusGrid=group.token;
                compensate(group.heading,()=>render(model()));
                if (event.detail>0 && gridOpen.get(group.token)) journalOf(group.token).filter(row=>!row.hidden).forEach(row=>window.__univerMotionUI?.reveal(row,'content'));
            });
            box.appendChild(gridButton);
            if (focusGrid===group.token) { focusGrid=null; box.dataset.univerFocusGrid='true'; }
        }
        if (!any && !group.overall) box.classList.add('univer-app-attendance-summary-empty');
        if (group.heading && group.lessons.length && selected==='all') {
            var toggle=document.createElement('button'); toggle.type='button'; toggle.className='univer-app-attendance-details-toggle';
            toggle.setAttribute('aria-expanded',String(open)); toggle.textContent=open?text().hideDetails:text().showDetails;
            // The card keeps its header, totals and footer in place, and the button its place in the window: opening
            // unfolds the journal rows below, closing folds them shut before they are hidden.
            toggle.addEventListener('click',event=>{
                var motion=window.__univerMotionUI, animate=event.detail>0, token=group.token, leaving=closing.get(token);
                var moving=animate&&!!motion&&window.__univerMotion!==false&&!motion.reduced?.();
                var place=mutate=>compensate(toggle,mutate);
                if (leaving) {
                    closing.delete(token); expanded.set(token,true); toggle.setAttribute('aria-expanded','true'); toggle.textContent=text().hideDetails;
                    var heights=moving?leaving.map(row=>row.getBoundingClientRect().height):null;
                    cancelRowAnims(leaving);
                    leaving.forEach(row=>{ motion?.stop(row); unshutRow(row); });
                    if (moving && heights) {
                        var full=leaving.map(row=>row.getBoundingClientRect().height);
                        var leftDist=full.reduce((sum,h,i)=>sum+Math.max(0,h-heights[i]),0);
                        leaving.forEach((row,i)=>motion.resize(row,heights[i],{distance:leftDist}));
                    }
                    return;
                }
                var nextOpen=box.dataset.open!=='true'; expanded.set(token,nextOpen);
                var change=()=>{
                    unmarkJournal(token);
                    var excludeCourse=selectedCourse!=='all'&&selectedCourse!==token, shownRows=[];
                    group.lessons.forEach(lesson=>{
                        var exclude=excludeCourse||!nextOpen||(selected!=='all'&&selected!==lesson.type)||gridHidden(group);
                        hideRange(lesson.start,lesson.end,exclude,null,exclude?null:shownRows);
                    });
                    if (nextOpen&&!excludeCourse) markJournal(group,shownRows);
                    box.dataset.open=String(nextOpen);
                    toggle.setAttribute('aria-expanded',String(nextOpen));
                    toggle.textContent=nextOpen?text().hideDetails:text().showDetails;
                    if (toggle.focus) toggle.focus({preventScroll:true});
                    return box;
                };
                if (!nextOpen) {
                    pendingOpen.delete(token);
                    var shown=journalOf(token).filter(row=>!row.hidden), left=shown.length;
                    cancelRowAnims(shown);
                    toggle.setAttribute('aria-expanded','false');
                    toggle.textContent=text().showDetails;
                    if (!animate || !left || !motion?.collapse || shown.every(row=>shut.has(row))) { place(change); return; }
                    closing.set(token,shown);
                    // The rows fold at one pace, set by the whole log's height (the shared fold pace).
                    var distance=shown.reduce((sum,row)=>sum+row.getBoundingClientRect().height,0);
                    // A folded row stays out of the layout until the last one is folded: back at its full height it would
                    // throw what is below down and up again.
                    shown.forEach(row=>motion.collapse(row,()=>{
                        if (closing.get(token)!==shown) return;
                        shutRow(row); row.style.setProperty('display','none','important');
                        if (--left===0) { closing.delete(token); place(change); }
                    },{distance}));
                    return;
                }
                // The rows wait shut and grow in the next frame, after the layout adapter's pass, so the height they grow
                // to is final.
                var ease=motion?.easing||'cubic-bezier(.45,0,.25,1)';
                place(()=>{ change(); if (moving) journalOf(token).forEach(shutRow); });
                if (moving) {
                    var nonce=++openSeq; pendingOpen.set(token,nonce);
                    Promise.resolve().then(()=>common.frame(()=>{
                        if (pendingOpen.get(token)!==nonce || !expanded.get(token) || closing.has(token)) return;
                        pendingOpen.delete(token);
                        var grow=journalOf(token).filter(row=>shut.has(row)); grow.forEach(unshutRow);
                        var distance=grow.reduce((sum,row)=>sum+row.getBoundingClientRect().height,0);
                        var dur=motion.span?motion.span(distance):240;
                        grow.forEach(row=>{
                            motion.resize(row,1,{distance}); motion.reveal(row,'content');
                            var room=row.hasAttribute('data-univer-journal-end')&&row.animate?getComputedStyle(row).marginBottom:'';
                            if (parseFloat(room)>0) trackRowAnim(row,row.animate([{marginBottom:'0px'},{marginBottom:room}],{duration:dur,easing:ease}));
                        });
                    }));
                }
                else if (animate) {
                    journalOf(token).forEach(row=>{ motion?.resize(row,1); motion?.reveal(row,'content'); });
                }
            });
            box.appendChild(toggle);
            if (focusToggle===group.token) { focusToggle=null; box.dataset.univerFocus='true'; }
        }
        // The course is a card: its totals sit inside its heading cell.
        // Without the reading heading the totals stay in their own row, as before.
        box.dataset.open=String(open);
        var header=courseHeader(group.heading);
        if (header) { header.after(box); owned.push(box); return box; }
        return insertAfterCell(group.heading||group.lessons[0].cell,box);
    }
    function overview(groups) {
        var list=state.overview;
        list.replaceChildren(); list.hidden=!listed(groups);
        if (list.hidden) return;
        var title=document.createElement('p'); title.className='univer-app-attendance-overview-title'; title.textContent=text().overview;
        // What the colours of the numbers mean, in one line.
        var words=common.bandWords(language), scale=document.createElement('p'); scale.className='univer-app-attendance-legend';
        ['low','fair','good','top'].forEach(name=>{ var item=document.createElement('span'); item.dataset.univerBand=name; item.textContent=common.bandRange(name)+' '+words[name].toLocaleLowerCase(); scale.appendChild(item); });
        var rows=document.createElement('ul'); rows.className='univer-app-attendance-overview-list';
        groups.filter(group=>group.heading).forEach(group=>{
            var row=document.createElement('li'), main=document.createElement('div'); main.className='univer-app-overview-course-main';
            // The whole row opens the course: the button's own area covers it (desktop.js).
            var name=document.createElement('button'); name.type='button'; name.className='univer-app-attendance-overview-name'; name.textContent=group.name; name.title=courseText().open; name.dataset.course=group.token;
            name.addEventListener('click',event=>chooseCourse(group.token,event)); main.appendChild(name); row.appendChild(main);
            // The same marks as on the home page (overview.js), so a grade looks alike wherever it is read.
            var periods=periodsOf(group), shown=periods.length?window.__univerOverviewV1.marks({scores:periods,final:finalOf(group)},language):null;
            if (shown) {
                if (shown.parts) { var parts=document.createElement('span'); parts.className='univer-app-overview-course-parts'; parts.textContent=shown.parts; main.appendChild(parts); }
                row.appendChild(shown.chips);
            }
            else { var none=document.createElement('span'); none.className='univer-app-attendance-overview-empty'; none.textContent=group.overall?clean(group.overall):text().ungraded; row.appendChild(none); }
            rows.appendChild(row);
        });
        list.append(title,scale,rows);
    }
    // Every course as the grade summary (grade-report.js) shows it: its name and the server's control periods, or the
    // server's own words when it wrote no period.
    function reportCourses(groups) {
        return groups.filter(group=>group.heading).map(group=>{
            var periods=periodsOf(group), final=finalOf(group), t=courseText();
            var shown=periods.map(p=>({label:p.label,max:p.max,value:p.value}));
            if (final) shown=shown.filter(p=>/[12]$/.test(p.label)).concat({label:t.exam,max:'100',value:final.exam},{label:text().total,max:'100',value:final.total,letter:final.letter});
            return {name:group.name,finished:!!final,periods:shown,note:!periods.length&&group.overall?clean(group.overall):'',absences:missed(group),excused:excused(group),exam:examFor(group)};
        });
    }
    function reportText() { return language==='en'?'Print and PDF':language==='kz'?'Басып шығару және PDF':'Печать и PDF'; }
    /* Opening a course from the summary leaves a mark in the browser's history, so Back returns to the summary as it does
       from any page (popstate below); a course handed over by another page has none, and Back goes to that page. */
    function chooseCourse(token,event) {
        var was=selectedCourse, marked=!!history.state?.univerCourse;
        show(token,event);
        if (token===was) return;
        try {
            if (token==='all') { if (marked) history.back(); }
            else if (marked) history.replaceState({univerCourse:token},'');
            else if (was==='all') history.pushState({univerCourse:token},'');
        } catch (_) {}
    }
    window.addEventListener('popstate',event=>{
        if (!state) return;
        var token=event.state?.univerCourse||'all'; if (token!==selectedCourse) show(token,{detail:1});
    });
    function show(token,event) {
        var from=document.activeElement, was=selectedCourse;
        selectedCourse=token;render(model());
        // The pressed row or button is gone: keyboard focus moves to the same course in the list or among the buttons.
        if (from&&from!==document.body&&(!from.isConnected||from.closest('[hidden]'))) {
            var target=selectedCourse==='all'?Array.from(state.overview.querySelectorAll('button[data-course]')).find(button=>button.dataset.course===was):state.courseButtons.get(selectedCourse);
            target?.focus?.({preventScroll:true});
        }
        if (event?.detail>0) {
            var motion=window.__univerMotionUI;
            if (selectedCourse==='all') motion?.reveal(state.overview,'back');
            else owned.filter(node=>!node.closest('[hidden]')).forEach(node=>motion?.reveal(node,'forward'));
        }
        if (state.host.getBoundingClientRect().top<0) state.host.scrollIntoView?.({block:'start'});
    }
    function courseControls(groups) {
        var courses=groups.filter(group=>group.heading);
        // A mark of a course the page no longer has goes too, or «All courses» would lead off the page.
        if(selectedCourse!=='all'&&!courses.some(group=>group.token===selectedCourse)){selectedCourse='all';try{if(history.state?.univerCourse)history.replaceState(null,'');}catch(_){}}
        // The switch between courses and the class-type filter are about an open course; the summary needs neither.
        var list=listed(groups);
        state.courses.hidden=courses.length<2||list;state.courses.setAttribute('aria-label',courseText().label);
        if (state.allLabel.textContent!==courseText().all) state.allLabel.textContent=courseText().all;
        // A course with its final mark has nothing left to aim at.
        var opened=courses.length===1?courses[0]:courses.find(group=>group.token===selectedCourse);
        state.caption.hidden=state.bar.hidden=list; state.goal.hidden=list||!!opened&&!!finalOf(opened); state.filters.toggleAttribute('data-univer-list',list); state.term.parentElement.hidden=selectedCourse!=='all';
        var keep=new Set();
        courses.forEach((group,index)=>{
            keep.add(group.token);var button=state.courseButtons.get(group.token);
            if(!button){button=document.createElement('button');button.type='button';button.dataset.course=group.token;button.addEventListener('click',event=>chooseCourse(group.token,event));state.courseButtons.set(group.token,button);}
            if(button.textContent!==group.name)button.textContent=group.name;
            button.setAttribute('aria-pressed',String(selectedCourse===group.token));
            var position=state.courseList.children[index+1];
            if(position!==button)state.courseList.insertBefore(button,position||null);
        });
        state.courseButtons.forEach((button,token)=>{if(!keep.has(token)){button.remove();state.courseButtons.delete(token);}});
    }
    // The next element after `node` in document order, skipping the descendants just hidden with it.
    function nextAfter(node,root) {
        while (node && node!==root) { if (node.nextElementSibling) return node.nextElementSibling; node=node.parentElement; }
        return null;
    }
    function follows(node,bound) { return !!(node.compareDocumentPosition(bound)&Node.DOCUMENT_POSITION_FOLLOWING); }
    function discard(node) {
        if (!node) return;
        window.__univerMotionUI?.stop(node);
        var index=owned.indexOf(node); if (index>=0) owned.splice(index,1);
        node.remove();
    }
    // Hide the blocks that sit wholly between two boundaries: the lesson's own rows, or, on a page with no rows,
    // the element and its following siblings. One position check up front; the walk then stops when it meets the bound.
    function hideRange(start,end,exclude,last,shown) {
        if (!start) return;
        var root=document.querySelector('#l4');
        if (!root || !root.contains(start)) return;
        if (end && end!==start && !start.contains(end) && !follows(start,end)) return;
        if (last && last!==start && !start.contains(last) && !last.contains(start) && !follows(start,last)) return;
        var node=start;
        while (node && node!==root && root.contains(node)) {
            if (node===end) return;
            if (end && node.contains(end)) { node=node.firstElementChild; if (!node) return; continue; }
            if (last && node!==last && node.contains(last)) { node=node.firstElementChild; if (!node) return; continue; }
            setHidden(node,exclude); if (shown) shown.push(node);
            if (node===last) return;
            node=nextAfter(node,root);
        }
    }
    function focusSummary() {
        var root=document.querySelector('#l4'); if (!root) return;
        var grid=root.querySelector('.univer-app-attendance-summary[data-univer-focus-grid] .univer-app-attendance-grid-toggle');
        if (grid) { grid.closest('.univer-app-attendance-summary').removeAttribute('data-univer-focus-grid'); if (grid.focus) grid.focus({preventScroll:true}); }
        var focused=root.querySelector('.univer-app-attendance-summary[data-univer-focus] .univer-app-attendance-details-toggle');
        if (!focused) return;
        focused.closest('.univer-app-attendance-summary').removeAttribute('data-univer-focus');
        if (focused.focus) focused.focus({preventScroll:true});
    }
    function render(groups) {
        stopClosing(); resetVisibility(); owned.forEach(node=>{window.__univerMotionUI?.stop(node);node.remove();}); owned=[];
        courseControls(groups);
        groups.forEach(group=>group.lessons.forEach(lesson=>{if(lesson.type)makeLabel(lesson.link);}));
        var root=document.querySelector('#l4');
        // The summary lists the courses; the one chosen (or a page's only one) stands below as a card with its class log open.
        var list=listed(groups);
        groups.forEach(group=>{
            var excludeCourse=list&&!!group.heading||selectedCourse!=='all'&&selectedCourse!==group.token;
            // Choosing lectures, seminars or independent work opens every course's log of that type.
            var open=!group.heading||selected!=='all'||expanded.get(group.token)!==false;
            var rows=[];
            group.lessons.forEach(lesson=>{
                var exclude=excludeCourse||!open||(selected!=='all'&&selected!==lesson.type)||gridHidden(group);
                hideRange(lesson.start,lesson.end,exclude,null,exclude?null:rows);
            });
            if(excludeCourse&&group.heading)hideRange(group.start,group.end,true,!group.end&&group.overall?boundary(group.overall):null);
            else if(open)markJournal(group,rows);
            // A course that is not shown has no card: its rows are hidden with its totals.
            if (excludeCourse) { if (group.overall) setHidden(boundary(group.overall),true); }
            else summary(group,open);
        });
        placeWorks(groups);
        overview(groups);
        // The summary is offered once a course has a grade; an open one follows new numbers and the language.
        var report=reportCourses(groups);
        // Only where the app takes the summary's buttons (SitePolicy.Grades: numeric parts after full/show).
        state.report.hidden=!REPORT_PAGE.test(location.pathname)||!report.some(course=>course.periods.length);
        state.reportLabel.textContent=reportText();
        // The goal is offered with the same numbers the summary needs; it speaks the page's language.
        if (state.goalLanguage!==language) { var picker=common.goalPicker(language); picker.hidden=state.goal.hidden; state.goal.replaceWith(picker); state.goal=picker; state.goalLanguage=language; }
        common.goalPressed(state.goal);
        window.__univerReportV1?.update(report,language);
        state.bar.querySelectorAll('button').forEach(button=>{button.textContent=text()[button.dataset.kind];button.setAttribute('aria-pressed',String(selected===button.dataset.kind));});
        state.bar.setAttribute('aria-label',text().filter);
        // The note explains a type filter, so it appears only while one is active.
        state.caption.textContent=text().filter;state.note.textContent=text().note;state.note.hidden=selected==='all';
        focusSummary();
    }
    var REPORT_PAGE=/^\/student\/attendance\/(full|show)(\/\d+)*\/?$/;
    function apply(lang) {
        language=lang;
        if (document.readyState==='loading') return;
        if (!/^\/student\/attendance\/(full|show)(\/|$)/.test(location.pathname)) return;
        var groups=model(); if (!groups.length) { if(state)release(); return; }
        if(state&&!state.host.isConnected){release();groups=model();}
        var signature=language+'|'+answerRound+'|'+groups.map(g=>id(g.heading||g.lessons[0].cell)+':'+(courseHeader(g.heading)?'h':'')+(g.token||'')+g.lessons.map(l=>id(l.link)+clean(l.link)+l.tables.map(t=>id(t)+tableText(t)).join('|')).join('/')+(g.overall?clean(g.overall): '')).join(';')+'|'+groups.map(g=>g.heading&&(hasWorks(g)||examInput(g))?planFor(g).state+(planFor(g).exam||''):'').join(',');
        if (!state) {
            var bar=document.createElement('div'); bar.className='univer-app-attendance-filters'; bar.setAttribute('role','group');
            var caption=document.createElement('p');caption.className='univer-app-attendance-filter-caption';
            ['all','lecture','seminar','sro'].forEach(type=>{
                var button=document.createElement('button'); button.type='button'; button.dataset.kind=type;
                button.addEventListener('click',event=>{selected=type;render(model());if(event.detail>0)owned.filter(node=>!node.closest('[hidden]')).forEach(node=>window.__univerMotionUI?.reveal(node,'content'));}); bar.appendChild(button);
            });
            var tools=document.createElement('div');tools.className='univer-app-attendance-tools';
            var limit=document.createElement('p');limit.className='univer-app-attendance-limit';limit.dataset.univerBand='low';limit.setAttribute('role','status');limit.hidden=true;
            var term=document.createElement('p');term.className='univer-app-attendance-term';term.hidden=true;
            var calendar=document.createElement('section');calendar.className='univer-app-calendar';calendar.hidden=true;
            var courses=document.createElement('nav');courses.className='univer-app-attendance-courses';
            var courseList=document.createElement('div');courseList.className='univer-app-attendance-course-list';
            // The way back to the summary stands first, apart from the courses.
            var allCourse=document.createElement('button');allCourse.type='button';allCourse.dataset.course='all';allCourse.addEventListener('click',event=>chooseCourse('all',event));courseList.appendChild(allCourse);
            var allArrow=document.createElement('span');allArrow.className='univer-app-attendance-back';allArrow.setAttribute('aria-hidden','true');
            var allLabel=document.createElement('span');allCourse.append(allArrow,allLabel);
            courses.append(courseList);
            courses.addEventListener('keydown',event=>{
                if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||!event.target.matches('button[data-course]'))return;
                var buttons=Array.from(courseList.children).slice(1),index=buttons.indexOf(event.target);if(index<0)return;
                event.preventDefault();
                index=event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+(event.key==='ArrowRight'?1:-1)));
                buttons[index].focus();buttons[index].click();
            });
            var note=document.createElement('p');note.className='univer-app-attendance-filter-note';
            var summaryList=document.createElement('section');summaryList.className='univer-app-attendance-overview';
            var actions=document.createElement('div');actions.className='univer-app-attendance-actions';
            var report=document.createElement('button');report.type='button';report.className='univer-app-attendance-report';report.setAttribute('aria-haspopup','dialog');
            // The printer icon, node by node: the stores' checks refuse HTML text written into the page.
            var svgNs='http://www.w3.org/2000/svg',printIcon=document.createElementNS(svgNs,'svg');printIcon.setAttribute('viewBox','0 0 24 24');printIcon.setAttribute('aria-hidden','true');
            [['path',{d:'M6 9V3h12v6'}],['rect',{x:'3',y:'9',width:'18',height:'8',rx:'2'}],['path',{d:'M7 14h10v7H7z'}]].forEach(part=>{
                var shape=document.createElementNS(svgNs,part[0]);Object.keys(part[1]).forEach(key=>shape.setAttribute(key,part[1][key]));printIcon.appendChild(shape);
            });
            report.append(printIcon,document.createElement('span'));
            var reportLabel=report.lastChild;
            report.addEventListener('click',()=>window.__univerReportV1?.open(reportCourses(model()),language,report));
            var goalBox=common.goalPicker(language);
            actions.append(goalBox,report);
            // The class-type switch and the summary's button share one row: filters on the left, the action on the right.
            var filterRow=document.createElement('div');filterRow.className='univer-app-attendance-filter-row';filterRow.append(bar,actions);
            // The grades come first; the term's absences and the grades by date follow them.
            var more=document.createElement('div');more.className='univer-app-attendance-more';more.append(term,calendar);
            tools.append(limit,courses,caption,filterRow,note,summaryList,more);
            insertAfterCell(groups[0].heading||groups[0].lessons[0].cell,tools,true);
            // The filter bar has its own lifetime; summary rebuilds must not remove it.
            var host=owned.pop(); state={bar,host,filters:filterRow,limit,term,calendar,caption,note,courses,courseList,allCourse,allLabel,courseButtons:new Map(),overview:summaryList,report:actions,reportLabel,goal:goalBox,goalLanguage:language,signature:null};
        }
        if (state.signature!==signature) { state.signature=signature; render(groups); showLimit(groups); showCalendar(groups); }
        askAttestation(groups);
    }
    function release() {
        tableFacts=new WeakMap(); plans.clear(); planQueue=[]; planBusy=false; planEpoch++;
        window.__univerReportV1?.close();
        marked.forEach((absent,cell)=>{cell.classList.remove('univer-app-sum','univer-app-absent','univer-app-excused','univer-app-empty-col','univer-app-work-lit');if(absent&&!cell.className)cell.removeAttribute('class');}); marked.clear();
        stopClosing(); resetVisibility(); owned.forEach(node=>{window.__univerMotionUI?.stop(node);node.remove();}); owned=[];
        labels.forEach((record,link)=>{record.caption.remove();record.attrs.forEach(a=>{if(a[1]===null)link.removeAttribute(a[0]);else link.setAttribute(a[0],a[1]);});}); labels.clear();
        state?.host.remove(); state=null; answers=new Map(); askedTerm='';
        calendarView={open:false,month:'',day:''};
    }
    // Another goal: the totals and an open summary count what is left to it.
    common.onGoal(()=>{ if (state&&state.host.isConnected) render(model()); });
    window.__univerAttendanceV1={apply,release};
})();
