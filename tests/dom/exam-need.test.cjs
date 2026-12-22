const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const read=name=>fs.readFileSync('src/Univer.Desktop/Assets/'+name,'utf8');

// The exam calculator (owner's plan, stage 2): the journal heading names the course formula «([РК1 + РК2 + Экз] (100))»,
// the student's own printed syllabus gives the exam's share («Итоговый контроль (экзамен) 40» over «ИТОГО 100»).
function common() {
 const dom=new JSDOM('',{url:'https://univer.kaznu.kz/student/attendance/full/',runScripts:'outside-only'});
 dom.window.eval(read('page-common.js'));
 return {c:dom.window.__univerCommonV1,close:()=>dom.window.close()};
}
// The exact total ×10000, so every part is whole: (rk1+rk2)/2·(100−w)/100 + x·w/100 with rk in tenths.
const total100=(t1,t2,w,x)=>(t1+t2)*(100-w)*5+x*w*100;
// A small seeded generator, so a failure names a case that can be run again.
function random(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

test('for any РК1, РК2, share and mark the answer is within 50…100: the least exam score that reaches the mark, never below the exam\'s own 50',()=>{
 const {c,close}=common(),next=random(20261213);
 for (let i=0;i<4000;i++) {
  const t1=1+Math.floor(next()*1000),t2=1+Math.floor(next()*1000); // tenths: 0.1 … 100.0
  const w=i<1000?40:1+Math.floor(next()*99), rk1=(t1/10).toString().replace('.',i%2?',':'.'), rk2=(t2/10).toString();
  const items=c.examNeed(rk1,rk2,w);
  assert.deepEqual(Array.from(items,x=>x.mark),[50,70,90]);
  items.forEach(item=>{
   const goal=item.mark*10000, reached=x=>total100(t1,t2,w,x)>=goal, at=`rk1=${rk1} rk2=${rk2} w=${w} mark=${item.mark}`;
   if (item.state==='out') { assert.equal(item.need,null,at); assert.ok(!reached(100),at); return; }
   assert.ok(item.need>=50&&item.need<=100&&Number.isInteger(item.need),'within 50…100: '+at);
   // Below 50 the formula alone would do: the answer is the exam's own 50.
   if (item.state==='floor') { assert.equal(item.need,50,at); assert.ok(reached(49),at); }
   else {
    assert.equal(item.state,'need',at);
    assert.ok(reached(item.need),'the answer reaches the mark: '+at); assert.ok(!reached(item.need-1),'one point less does not: '+at);
   }
  });
 }
 close();
});

test('the site\'s own weights: 40 % exam reproduces the grades page sum, and the bands follow the marks',()=>{
 const {c,close}=common();
 // 63 and 82 make 43.5 before the exam (the site shows 44): 50 needs 16.25 → 17, but the exam itself needs 50; 70 needs 66.25 → 67, 90 needs 116.25: out.
 assert.deepEqual(JSON.parse(JSON.stringify(c.examNeed('63','82',40))),[
  {mark:50,band:'fair',need:50,state:'floor'},{mark:70,band:'good',need:67,state:'need'},{mark:90,band:'top',need:null,state:'out'}]);
 // Full РК marks alone give 60: the satisfactory mark still asks the exam's own 50, never "already there".
 assert.deepEqual(JSON.parse(JSON.stringify(c.examNeed('100','100',40).map(x=>[x.need,x.state]))),[[50,'floor'],[50,'floor'],[75,'need']]);
 assert.equal(c.examSays(c.examNeed('100','100',40)[0],'ru'),'50 из 100');
 ['ru','kz','en'].forEach(lang=>assert.match(c.examHow(40,lang),/50/));
 assert.equal(c.examSays(c.examNeed('63','82',40)[1],'kz'),'100-ден 67');
 assert.equal(c.examSays(c.examNeed('63','82',40)[2],'en'),'out of reach');
 assert.match(c.examHow(35,'ru'),/по 32,5 %, экзамен — 35 %/);
 close();
});

test('nothing is guessed: a missing РК, a share out of range or another formula gives no answer',()=>{
 const {c,close}=common();
 [['0','80',40],['','80',40],['63','82',0],['63','82',100],['63','82',40.5],['63','x',40],['120','82',40]].forEach(args=>assert.equal(c.examNeed(...args),null,args.join(' ')));
 assert.equal(c.examFormula('История ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026'),true);
 assert.equal(c.examFormula('История ([РК1+РК2+Экз] (100))'),true);
 // The same heading in Kazakh and English (seen by the Android build on 13 Dec 2026).
 assert.equal(c.examFormula('Тарих ([АБ1 + АБ2 + Емтих] (100))'),true);
 assert.equal(c.examFormula('History ([RK1 + RK2 + Exam] (100))'),true);
 // Seen live with a state commission instead of an exam: another formula, no calculator.
 assert.equal(c.examFormula('Практика ([РК1+РК2+ ГЭК] (100))'),false);
 assert.equal(c.examFormula('История ([РК1 + РК2 + Экз] (200))'),false);
 assert.equal(c.examFormula('История 01.09.2026 - 12.12.2026'),false);
 close();
});

// The journal: a course card shows the answer once the student's syllabus gives the share.
const lesson=(id,name)=>`<tr><td class="ts"><a class="lt" href="/student/attendance/show/1/2026/1">${name} - Преподаватель</a></td></tr><tr><td><div class="inner"><table class="inner" id="${id}"><tr><th rowspan="2">РК1 (100)</th><th>01.10</th><th>Сумма</th></tr><tr><td>5</td><td>5</td></tr></table></div></td></tr>`;
const journal=(formula='([РК1 + РК2 + Экз] (100))',totals='<b>РК1 (100): </b>63 <b>РК2 (100): </b>82')=>`<table><tr id="l4"><td><table class="mt">`+
 `<tr><td class="ct">История Казахстана ${formula} 01.09.2026 - 12.12.2026</td></tr>${lesson('a','семинар')}<tr><td class="ct">${totals}</td></tr>`+
 `<tr><td class="ct">Философия ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>${lesson('b','семинар')}<tr><td class="ct"><b>РК1 (100): </b>91 <b>РК2 (100): </b></td></tr></table></td></tr></table>`;
async function page(html,{share=40,lang='ru'}={}) {
 const dom=new JSDOM(html,{url:'https://univer.kaznu.kz/student/attendance/full/',runScripts:'outside-only'});
 Object.defineProperty(dom.window.document,'readyState',{value:'complete',configurable:true});
 dom.window.__univerNative=()=>{};
 const asked=[];
 dom.window.__univerStudyV1={courseHref:()=>'',ownPlan:async name=>{asked.push('plan:'+name);return [];},ownExam:async name=>{asked.push('exam:'+name);return share;}};
 dom.window.eval(['page-common.js','overview.js','attendance.js','grade-report.js'].map(read).join('\n'));
 dom.window.__univerAttendanceV1.apply(lang);
 for (let i=0;i<20;i++) await new Promise(r=>setTimeout(r,0));
 return {w:dom.window,d:dom.window.document,asked,close:()=>dom.window.close()};
}
// The page opens as the summary: a course's card is there once the course is chosen (1 is the first one).
function choose(p,index) {p.d.querySelectorAll('.univer-app-attendance-courses button')[index].click();}
const rows=p=>Array.from(p.d.querySelectorAll('.univer-app-exam-need li'),li=>[li.querySelector('.univer-app-exam-need-name').textContent,li.querySelector('.univer-app-exam-need-value').textContent,li.dataset.univerGoal||'']);

test('the course card shows what the exam needs for each mark, the chosen goal stands out, and a course without РК2 shows nothing',async()=>{
 const p=await page(journal());
 choose(p,2);assert.equal(p.d.querySelector('.univer-app-exam-need'),null,'only the course with both РК');choose(p,1);
 const blocks=p.d.querySelectorAll('.univer-app-exam-need');
 assert.equal(blocks[0].getAttribute('aria-label'),'Сколько нужно на экзамене');
 assert.deepEqual(rows(p),[['Удовлетворительно · 50','50 из 100',''],['Хорошо · 70','67 из 100',''],['Отлично · 90','не набрать','']]);
 assert.match(blocks[0].querySelector('.univer-app-exam-need-how').textContent,/РК1 и РК2 — по 30 %, экзамен — 40 %/);
 assert.ok(p.asked.includes('exam:История Казахстана')&&!p.asked.includes('exam:Философия'));
 p.d.querySelector('.univer-app-goal button[data-goal=good]').click();
 assert.deepEqual(rows(p).map(r=>r[2]),['','true',''],'the goal\'s mark is marked');
 // The summary sheet carries the same line.
 p.d.querySelector('.univer-app-attendance-report').click();
 const sheet=p.d.getElementById('univer-app-report')?.shadowRoot;
 assert.ok(sheet,'the sheet opened');
 const line=sheet.querySelector('.exam');
 assert.ok(line,'the sheet shows the exam line');
 assert.deepEqual(Array.from(line.querySelectorAll('.need'),n=>[n.textContent,n.classList.contains('goal')]),[['Удовлетворительно · 5050 из 100',false],['Хорошо · 7067 из 100',true],['Отлично · 90не набрать',false]]);
 p.close();
});

test('no share in the syllabus, another formula or an exam already scored: no calculator',async()=>{
 let p=await page(journal(),{share:null}); choose(p,1); assert.equal(p.d.querySelectorAll('.univer-app-exam-need').length,0); p.close();
 p=await page(journal('([РК1+РК2+ ГЭК] (100))')); choose(p,1); assert.equal(p.d.querySelectorAll('.univer-app-exam-need').length,0); p.close();
 p=await page(journal(undefined,'<b>РК1 (100): </b>63 <b>РК2 (100): </b>82 <b>Экз (100): </b>70')); choose(p,1); assert.equal(p.d.querySelectorAll('.univer-app-exam-need').length,0); p.close();
});

test('the calculator speaks Kazakh and English',async()=>{
 let p=await page(journal(),{lang:'kz'}); choose(p,1);
 assert.deepEqual(rows(p).map(r=>r[1]),['100-ден 50','100-ден 67','жету мүмкін емес']); p.close();
 p=await page(journal(),{lang:'en'}); choose(p,1);
 assert.deepEqual(rows(p).map(r=>r[0]),['Satisfactory · 50','Good · 70','Excellent · 90']); p.close();
 // A Kazakh page names the periods АБ1/АБ2 and the exam Емтих.
 p=await page(journal('([АБ1 + АБ2 + Емтих] (100))','<b>АБ1 (100): </b>63 <b>АБ2 (100): </b>82'),{lang:'kz'}); choose(p,1);
 assert.deepEqual(rows(p).map(r=>r[1]),['100-ден 50','100-ден 67','жету мүмкін емес']); p.close();
});
