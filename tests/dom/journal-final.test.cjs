const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const read=name=>fs.readFileSync('src/Univer.Desktop/Assets/'+name,'utf8');
const script=['page-common.js','overview.js','attendance.js','grade-report.js'].map(read).join('\n');
const course=(name,first,second)=>`<tr><td class="ct">${name} ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>`+
 `<tr><td class="ts"><a class="lt" href="/student/attendance/show/1/2026/1">лекция - Преподаватель</a></td></tr>`+
 `<tr><td><div class="inner"><table class="inner"><tr><th rowspan="2">РК1 (100)</th><th>01.10</th><th>Сумма</th></tr><tr><td>5</td><td>5</td></tr></table></div></td></tr>`+
 `<tr><td class="ct"><b>РК1 (100): </b>${first} <b>РК2 (100): </b>${second}</td></tr>`;
const journal=`<table><tr id="l4"><td><table class="mt">${course('Социология',87,50)}${course('Философия',90,56)}${course('Иностранный язык',0,0)}${course('Психология',90,90)}</table></td></tr></table>`;
const attestation='<div id="l4"><table><tr><th>№</th><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th></tr>'+
 [['Социология',87,50,65,67,2.33,'C+'],['Философия',90,56,28,55,0.5,'FX'],['Иностранный язык',99,80,0,54,0,'F'],['Психология',90,90,0,54,0,'F']]
  .map((r,i)=>`<tr><td>${i+1}</td><td>${r[0]}</td><td>3</td>${r.slice(1).map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')+'</table></div>';
const wait=(ms=30)=>new Promise(resolve=>setTimeout(resolve,ms));
async function page(answer=()=>attestation,path='/student/attendance/full/') {
 const dom=new JSDOM(journal,{url:'https://univer.kaznu.kz'+path,runScripts:'outside-only'}),w=dom.window,asked=[];
 Object.defineProperty(w.document,'readyState',{value:'complete',configurable:true});
 w.__univerNative=()=>{};
 w.fetch=async url=>{asked.push(String(url));const html=answer(String(url));if(html===null)throw new Error('offline');return {ok:true,status:200,redirected:false,url:'https://univer.kaznu.kz'+url,headers:{get:()=>null},text:async()=>html};};
 w.eval(script.replace(/typeof __univerNative === 'function'/g,"typeof window.__univerNative === 'function'").replace(/__univerNative\('/g,"window.__univerNative('"));
 w.__univerAttendanceV1.apply('ru');await wait();
 return {w,d:w.document,asked,close:()=>w.close(),row:name=>Array.from(w.document.querySelectorAll('.univer-app-attendance-overview-list>li')).find(li=>li.textContent.includes(name)),
  open(name){Array.from(w.document.querySelectorAll('button[data-course]')).find(b=>b.textContent===name).click();}};
}
const chips=li=>Array.from(li.querySelectorAll('.univer-app-overview-score'),n=>[n.querySelector('.univer-app-overview-score-label').textContent,n.querySelector('.univer-app-overview-score-value').textContent,n.dataset.univerBand]);

test('the journal\'s summary shows the course total once the exam is graded, and a failed course is red whatever its number',async()=>{
 const p=await page();
 try {
  assert.deepEqual(p.asked,['/student/attestation/'],'one request for the page');
  assert.deepEqual(chips(p.row('Социология')),[['Итог','67','fair']]);
  assert.equal(p.row('Социология').querySelector('.univer-app-overview-course-parts').textContent,'РК1 87 · РК2 50 · Экзамен 65');
  const failed=p.row('Философия').querySelector('.univer-app-overview-score');
  assert.deepEqual(chips(p.row('Философия')),[['Итог','55','low']]);assert.equal(failed.title,'Не сдано');assert.match(failed.getAttribute('aria-label'),/FX\. Не сдано/);
  // An exam that is still 0 is not graded: the site's F there says nothing yet.
  assert.deepEqual(chips(p.row('Психология')),[['РК1','90','top'],['РК2','90','top']]);
 } finally { p.close(); }
});

test('marks the journal still shows as 0 come from the attestation, and the course says so',async()=>{
 const p=await page();
 try {
  assert.deepEqual(chips(p.row('Иностранный язык')),[['РК1','99','top'],['РК2','80','good']]);
  p.open('Иностранный язык');
  assert.match(p.d.querySelector('.univer-app-attendance-taken').textContent,/взяты из аттестации/);
  assert.deepEqual(Array.from(p.d.querySelectorAll('.univer-app-score-total .univer-app-score-value'),n=>n.textContent),['99','80']);
  p.open('Социология');assert.equal(p.d.querySelector('.univer-app-attendance-taken'),null);
 } finally { p.close(); }
});

test('an opened finished course says its exam and total with the letter in words, and nothing is left to earn',async()=>{
 const p=await page();
 try {
  p.open('Социология');
  const block=()=>p.d.querySelector('.univer-app-course-final'),lines=()=>Array.from(block().querySelectorAll('li'),li=>[li.dataset.univerBand,li.children[0].textContent,li.children[1].textContent]);
  assert.deepEqual(lines(),[['fair','Экзамен','65 из 100'],['fair','Итог по предмету · удовлетворительно','67 из 100C+']]);
  assert.equal(block().querySelector('.univer-app-course-letter').textContent,'C+');
  assert.equal(block().querySelector('a').getAttribute('href'),'/student/attestation/');
  assert.equal(p.d.querySelector('.univer-app-exam-need:not(.univer-app-course-final)'),null,'no «what the exam needs»');
  assert.deepEqual(Array.from(p.d.querySelectorAll('.univer-app-score-next'),n=>[n.textContent,n.dataset.univerLeft]),[['Хорошо',undefined],['Удовлетворительно',undefined]]);
  p.open('Философия');assert.deepEqual(lines()[1],['low','Итог по предмету · не сдано','55 из 100FX']);
  for(const [lang,want] of [['kz','тапсырылмаған'],['en','not passed']]){p.w.__univerAttendanceV1.apply(lang);await wait();assert.ok(lines()[1][1].endsWith(want),lang);}
  p.open('Психология');assert.equal(block(),null);
 } finally { p.close(); }
});

test('the goal is offered only while a course has something left; the summary keeps the print button in its heading row',async()=>{
 const p=await page();
 try {
  const goal=()=>p.d.querySelector('.univer-app-goal'),row=()=>p.d.querySelector('.univer-app-attendance-filter-row');
  assert.ok(goal().hidden);assert.ok(row().hasAttribute('data-univer-list'));
  assert.equal(row().compareDocumentPosition(p.d.querySelector('.univer-app-attendance-overview'))&4,4,'the button is read before the list it prints');
  p.open('Социология');assert.ok(goal().hidden,'a course with its final mark');assert.ok(!row().hasAttribute('data-univer-list'));
  p.open('Психология');assert.ok(!goal().hidden);
  p.w.__univerAttendanceV1.apply('kz');await wait();assert.ok(!goal().hidden);
  p.open('Социология');p.w.__univerAttendanceV1.apply('en');await wait();assert.ok(goal().hidden,'another language keeps it so');
 } finally { p.close(); }
});

test('the printed summary carries the exam and the total with the letter, without what is left',async()=>{
 const p=await page();
 try {
  p.d.querySelector('.univer-app-attendance-report').click();
  const courses=Array.from(p.d.getElementById('univer-app-report').shadowRoot.querySelectorAll('.course'));
  const rows=i=>Array.from(courses[i].querySelectorAll('.row'),r=>[r.querySelector('.label').textContent,r.dataset.band,r.querySelector('.value').textContent,r.querySelector('.note').textContent]);
  assert.deepEqual(rows(0),[['РК1','good','87из 100','Хорошо'],['РК2','fair','50из 100','Удовлетворительно'],['Экзамен','fair','65из 100','Удовлетворительно'],['Итого','fair','67из 100C+','Удовлетворительно']]);
  assert.deepEqual(rows(1)[3],['Итого','low','55из 100FX','Не сдано']);
  assert.match(rows(3)[0][3],/Отлично/);assert.equal(courses[3].querySelectorAll('.row').length,2);
 } finally { p.close(); }
});

test('another term asks for its own attestation; a sign-in page or a failure leaves the journal as it is',async()=>{
 const past=await page(()=>attestation,'/student/attendance/full/2025/2');
 assert.deepEqual(past.asked,['/student/attestation/2025/2']);past.open('Социология');
 assert.equal(past.d.querySelector('.univer-app-course-final a').getAttribute('href'),'/student/attestation/2025/2');past.close();
 for(const answer of [()=>null,()=>'<form id="login_frm"></form>',()=>'<div id="l4"></div>']){
  const p=await page(answer);
  assert.deepEqual(chips(p.row('Социология')),[['РК1','87','good'],['РК2','50','fair']]);assert.deepEqual(chips(p.row('Иностранный язык')).map(c=>c[1]),['0','0']);p.close();
 }
});
