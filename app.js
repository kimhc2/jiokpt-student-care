'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let board={rows:[],dates:[],notes:{},captures:[],activeRows:[],risk:[]},teacher='',date='2026-12-08',view='schedule',config,toastTimer;const drafts=new Map(),saveTimers=new Map();
const kindNames={renewal15:'15일 전 소통',renewal7:'7일 전 소통',renewal3:'3일 전 소통',pre:'개강 전 상담',first:'첫수업 소통',class:'수업점검',gap:'수업 중 공백',request:'학생 요청',written:'직접 작성한 피드백',riskAction:'이탈 위험 대응'};
async function api(path,options={}){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json','X-PT-Request':'1',...options.headers}});const d=await r.json();if(!r.ok)throw Error(d.error||'저장하지 못했습니다. 다시 시도해 주세요.');return d;}
const post=(path,data)=>api(path,{method:'POST',body:JSON.stringify(data)});
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3500);}
function preferences(){try{localStorage.setItem('pt-view',JSON.stringify({teacher,date}));}catch{}}
function setupControls(){const roster=board.roster?.students?.length?logic.rosterEntries(board):null;const names=[...new Set([...(roster||[]),...board.rows,...board.activeRows||[],...board.risk||[]].map(r=>r.teacher))].filter(Boolean);if(!names.includes(teacher))teacher=names[0]||'';const source=view==='risk'?board.risk||[]:view==='active'?board.activeRows||[]:board.rows;$('#teachers').innerHTML=names.map(t=>`<button type="button" data-teacher="${esc(t)}" class="${t===teacher?'selected':''}" aria-pressed="${t===teacher}">${esc(t)}<span>${(roster||source).filter(r=>r.teacher===t&&(roster||view==='risk'||r.date===date)).length}</span></button>`).join('');$('#date').innerHTML=board.dates.map(d=>`<option value="${d}" ${d===date?'selected':''}>${new Date(d+'T12:00:00').toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'})}</option>`).join('');$('#date').disabled=view==='risk';$('#date').hidden=view==='risk';$('#previous').hidden=view==='risk';$('#next').hidden=view==='risk';}
function timeMarkup(s){return /^\d/.test(s)?esc(s):'<small>'+esc(s.replace('학생 매칭 미확인','시간 미확인').replace('요일시간 미등록','시간 미등록'))+'</small>';}
function textCell(v,extra=''){return `<td class="${extra} ${!v||v==='-'?'dash':''}">${esc(v||'-')}</td>`;}
function autoHeight(el){el.style.height='28px';el.style.height=Math.min(76,Math.max(28,el.scrollHeight))+'px';}
const logic=PTBoard,sortState={roster:{key:'attendanceTime',direction:'asc'},student:{key:'time',direction:'asc'},risk:{key:'student',direction:'asc'},performance:{key:'missing',direction:'desc'}};let adminSection='overview',adminDate='',adminTeacher='';
const riskDrafts=new Map(),riskTimers=new Map();
function responseValue(r){return r?(riskDrafts.get(r.id)??board.riskResponses?.[r.id]??''):'';}
function responseCell(r){return r?`<td><textarea class="note response-note" data-response="${r.id}" maxlength="2000" rows="1" aria-label="${esc(r.student)} 이탈 선제대응" placeholder="학생 관리 메모">${esc(responseValue(r))}</textarea></td>`:'<td class="dash">-</td>';}
function studentValue(r,key){const risk=logic.riskFor(r,board.risk);if(key==='time'){const m=r.time?.match(/(\d{1,2}):(\d{2})/);return m?Number(m[1])*60+Number(m[2]):null;}if(key==='issues')return view==='active'?r.stage:r.issues?.join(', ');if(key==='note')return drafts.get(r.id)??board.notes[r.id]??'';if(key==='capture')return logic.missing(r,board.captures).length;if(key==='response')return responseValue(risk);return r[key];}
function riskValue(r,key){if(key==='response')return responseValue(r);if(key==='next')return r.next||r.reason;if(key.startsWith('signal'))return r.signals[Number(key.slice(-1))];return r[key];}
function sortableHeaders(id,type,keys){const t=document.getElementById(id);t.querySelectorAll('thead th').forEach((th,i)=>{const key=keys[i],state=sortState[type];if(!key)return;const label=th.dataset.label||th.textContent;th.dataset.label=label;th.setAttribute('aria-sort',key===state.key?(state.direction==='asc'?'ascending':'descending'):'none');th.innerHTML=`<button class="sort-heading" data-sort="${type}" data-key="${key}">${esc(label)} <span aria-hidden="true">${key===state.key?(state.direction==='asc'?'↑':'↓'):'↕'}</span></button>`;});}
let inspectedTeacher='';
const ownStudentView=()=>!config?.admin&&!config?.preview&&!config?.rosterPreview;
function teacherName(boardData,user){
  const configured=boardData.teacherForAccount;
  if(configured)return configured;
  const names=new Set(logic.rosterEntries(boardData).map(row=>row.teacher));
  const display=String(user?.name||'').trim().normalize('NFC');
  return [...names].find(name=>name&&name.normalize('NFC')===display)||'';
}
function teacherContext(){
  if(inspectedTeacher)return inspectedTeacher;
  return ownStudentView()?teacherName(board,config.user):'';
}
function pendingForTeacher(name){
  return logic.remainingWork(board,{teacher:name}).length;
}
function renderWorkspaceAccess(admin){
  const own=ownStudentView();
  $('#app').classList.toggle('own-student-view',own);
  $('#workspace-switch').hidden=!config?.admin;
  $('#teacher-inspection').hidden=admin||!inspectedTeacher;
  $('#teacher-inspection-label').textContent=inspectedTeacher?inspectedTeacher+' 선생님 화면':'';
  $('#inspection-pending').textContent=inspectedTeacher?'남은 일 '+pendingForTeacher(inspectedTeacher)+'건':'';
  const accountLayout=own?$('#header-account'):$('#sidebar-account');
  $('#header-account').hidden=!own;
  if($('#workspace-account').parentElement!==accountLayout)accountLayout.append($('#workspace-account'));
  const name=teacherContext(), myWork=$('#my-work-open');
  myWork.hidden=admin||!name;
  myWork.textContent=name?'남은 일 '+logic.remainingWork(board,{teacher:name,date:todayInKorea()}).length+'건':'남은 일';
  $('#roster-search').placeholder=own?'학생 이름':'이름 또는 담당 선생님';
  $('#roster-search').setAttribute('aria-label',own?'학생 이름 검색':'이름 또는 담당 선생님 검색');
  document.querySelectorAll('[data-admin-workspace]').forEach(button=>button.hidden=own||!!inspectedTeacher);
}
function render(){const renewal=view==='renewal',lesson=['prepare','schedule','review'].includes(view);if(view!=='admin'&&view!=='roster'&&!lesson&&!renewal){if(!board.dates.includes(date))date=board.dates.at(-1)||date;setupControls();}const admin=view==='admin',common=view==='risk',roster=view==='roster'||lesson,consoleOpen=!!lessonConsoleRoute&&!admin;$('#roster').hidden=!roster||consoleOpen;$('#renewal-board').hidden=!renewal;$('#admin-panel').hidden=!admin;$('#board').hidden=admin||roster||renewal||consoleOpen;$('#source-status').hidden=admin||roster||renewal||consoleOpen;$('#view-tabs').hidden=admin||renewal||view==='prepare'||view==='review';$('#lesson-workflow').hidden=admin;document.querySelectorAll('[data-lesson-view]').forEach(button=>{const active=!admin&&(button.dataset.lessonView===view||!lesson&&!renewal&&button.dataset.lessonView==='schedule');button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));});$('#teachers').hidden=admin||common||renewal||consoleOpen||ownStudentView()||!!inspectedTeacher;$('#teacher-label').hidden=$('#teachers').hidden;renderWorkspaceAccess(admin);$('#teacher-workspace').classList.toggle('selected',!admin);$('#integration-open').classList.toggle('selected',admin);document.querySelector('main h1').textContent=admin?'관리자 대시보드':renewal?'도래자 관리':common?'전체 공유 · 이탈 위험신호':view==='prepare'?'수업 준비':view==='review'?'수업 회고':view==='schedule'?'수업 중':roster?(ownStudentView()||inspectedTeacher?'담당 학생':'전체 학생'):'학생 참고사항';renderLessonConsole();if(renewal){renderRenewal();return;}if(consoleOpen)return;if(admin){renderDashboard();return;}if(roster){document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('selected',button.dataset.view===view));renderRoster();return;}const query=$('#search').value.trim();$('#student-table').hidden=common;$('#risk-table').hidden=!common;$('#teacher-name').textContent=common?'모든 선생님 공통 확인':teacher+' 선생님';const payment=board.sources?.payments;const freshness=payment?.retrievedAt?'결제 갱신 '+new Date(payment.retrievedAt).toLocaleString('ko-KR'):'결제내역은 기존 시트 저장본 · Redash 미연결';$('#source-status').textContent=common?'전체 선생님 공통 · 원본에 위험 신호가 있는 학생은 빨간 이름 · 미채점·판정 보류는 정상으로 간주하지 않습니다.':`${freshness} · 빨간색 · 대응 캡처 미등록`;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===view));if(common){const list=logic.sorted((board.risk||[]).filter(r=>!query||r.student.includes(query)||r.teacher.includes(query)),sortState.risk.key,sortState.risk.direction,riskValue);$('#risk-rows').innerHTML=list.map(r=>`<tr>${textCell(r.date||'-')}<td class="student ${logic.risky(r)?'danger-name':''}">${esc(r.student)}${logic.risky(r)?'<small class="risk-label">이탈 위험</small>':''}</td>${textCell(r.teacher)}${r.signals.map(v=>`<td class="${v==='위험 신호'?'risk-signal':'risk-note'}">${esc(v||'미채점')}</td>`).join('')}${responseCell(r)}${textCell(r.next||r.reason)}<td><a href="${esc(r.source)}" target="_blank" rel="noopener">시트 ↗</a></td></tr>`).join('');$('#count').textContent=list.length+'명 · 위험 '+list.filter(logic.risky).length+'명';$('#empty').hidden=list.length>0;$('#previous').disabled=true;$('#next').disabled=true;setupControls();sortableHeaders('risk-table','risk',['date','student','teacher','signal0','signal1','signal2','response','next','source']);document.querySelectorAll('.response-note').forEach(autoHeight);return;}
const source=view==='active'?board.activeRows||[]:board.rows;const list=logic.sorted(source.filter(r=>r.teacher===teacher&&r.date===date&&(!query||r.student.includes(query))&&(view!=='special'||r.trait&&r.trait!=='-'||logic.kinds(r).length||board.notes[r.id])),sortState.student.key,sortState.student.direction,studentValue);$('#count').textContent=list.length+'명'+(view==='class'?' · 수업 참고 기록':view==='special'?' · 특이사항 기록':' · 관리진행 기록');const issueHeader=$('#student-table thead th:nth-child(7)');issueHeader.dataset.label=view==='active'?'관리 현황':'수업점검';$('#rows').innerHTML=list.map(r=>{const count=board.captures.filter(c=>c.record===r.id).length,missing=logic.missing(r,board.captures),required=logic.captureKinds(r),risk=logic.riskFor(r,board.risk);const feedback=(key,value)=>`<td class="${missing.includes(key)?'missing-feedback':''}">${esc(value||'-')}${missing.includes(key)?'<small class="missing-label">캡처 미등록</small>':''}</td>`;return `<tr><td class="time">${timeMarkup(r.time)}</td><td class="student ${logic.risky(risk)?'danger-name':''}">${esc(r.student)}${logic.risky(risk)?'<small class="risk-label">이탈 위험</small>':''}</td>${textCell(r.trait)}${feedback('request',r.request)}${feedback('pre',r.pre)}${feedback('first',r.first)}${view==='active'?'<td><span class="pill">관리진행</span></td>':feedback('class',[logic.feedbackText(r,'class'),logic.feedbackText(r,'gap')].filter(Boolean).join(' · '))}<td><textarea class="note" data-note="${r.id}" aria-label="${esc(r.student)} 메모" placeholder="메모" rows="1" maxlength="2000">${esc(drafts.get(r.id)??board.notes[r.id]??'')}</textarea></td><td>${required.length?`<button class="capture-button ${missing.length?'missing-capture':'has'}" data-capture="${r.id}">${missing.length?'미등록 '+missing.length+'건':'등록 완료'}<small>${count?'캡처 '+count+'장':'＋ 캡처 올리기'}</small></button>`:'<span class="dash">-</span>'}</td>${responseCell(risk)}</tr>`;}).join('');$('#empty').hidden=list.length>0;document.querySelectorAll('.note').forEach(autoHeight);const i=board.dates.indexOf(date);$('#previous').disabled=i<=0;$('#next').disabled=i>=board.dates.length-1;setupControls();sortableHeaders('student-table','student',['time','student','trait','request','pre','first','issues','note','capture','response']);preferences();}
function renderDashboard(){
  const owner=config.owner!==false;
  if(adminSection==='keys'&&!owner)adminSection='overview';
  document.querySelectorAll('#admin-tabs [data-admin="keys"]').forEach(button=>{button.hidden=!owner;});
  document.querySelectorAll('[data-admin]').forEach(button=>button.classList.toggle('selected',button.dataset.admin===adminSection));
  for(const section of ['overview','captures','risk-work','data','keys'])$('#admin-'+section).hidden=adminSection!==section;
  if(adminSection==='captures'){renderAdminCaptures();return;}
  if(adminSection==='risk-work'){renderAdminRisk();return;}
  if(adminSection==='data'){renderAdmin();return;}
  if(adminSection==='keys'){renderUserKey();return;}

  const dates=[...new Set([...board.rows,...board.lessonTasks||[]].map(row=>row.date).filter(Boolean))].sort().reverse();
  $('#admin-date').innerHTML='<option value="">전체 날짜</option>'+dates.map(day=>`<option value="${esc(day)}">${esc(day)}</option>`).join('');
  if(adminDate&&!dates.includes(adminDate))adminDate='';
  $('#admin-date').value=adminDate;
  const records=board.rows.filter(row=>!adminDate||row.date===adminDate);
  const confidentCaptures=logic.reviewedCaptures(board.captures,board.captureReviews).valid;
  const metrics=logic.metrics(records,confidentCaptures,board.taskDone);
  const allWork=logic.remainingWork(board,{includeDone:true}).filter(item=>!adminDate||item.date===adminDate);
  for(const item of allWork.filter(item=>!item.record)){
    const teacher=metrics.find(row=>row.teacher===item.teacher);
    if(!teacher)continue;
    teacher.total++;
    if(item.done)teacher.done++;
    else {
      const student=teacher.pendingStudents.find(row=>row.studentId&&row.studentId===item.studentId||!row.studentId&&row.student===item.student);
      if(student)student.pending.push(item);
      else teacher.pendingStudents.push({student:item.student,studentId:item.studentId,pending:[item]});
      teacher.missing++;
    }
    teacher.rate=Math.round(teacher.done/teacher.total*100);
  }
  const measured=new Set(metrics.map(row=>row.teacher));
  const rosterByTeacher=new Map();
  for(const row of logic.rosterEntries(board))if(row.teacher&&row.teacher!=='미배정')rosterByTeacher.set(row.teacher,(rosterByTeacher.get(row.teacher)||0)+1);
  for(const [name,students] of rosterByTeacher)if(!measured.has(name)){
    const tasks=allWork.filter(item=>item.teacher===name&&!item.record);
    const byStudent=new Map();
    for(const task of tasks.filter(item=>!item.done)){
      const items=byStudent.get(task.studentId)||[];
      items.push(task);
      byStudent.set(task.studentId,items);
    }
    const missing=tasks.filter(item=>!item.done).length;
    const done=tasks.length-missing;
    metrics.push({teacher:name,students,total:tasks.length,done,missing,rate:tasks.length?Math.round(done/tasks.length*100):null,
      pendingStudents:[...byStudent].map(([studentId,pending])=>({studentId,student:pending[0].student,pending}))});
  }
  const revisions=new Map(allWork.filter(item=>item.revision).map(item=>[item.id,item.revision]));
  for(const teacher of metrics)for(const student of teacher.pendingStudents)for(const item of student.pending){
    item.revision=revisions.get(JSON.stringify([item.record,item.kind]));
  }
  const all=metrics.reduce((counts,row)=>({total:counts.total+row.total,done:counts.done+row.done,missing:counts.missing+row.missing}),{total:0,done:0,missing:0});
  $('#performance-summary').innerHTML=[
    ['전체 대응',all.total+'건'],['완료',all.done+'건'],['미완료',all.missing+'건','danger'],
    ['완료율',all.total?Math.round(all.done/all.total*100)+'%':'—'],
  ].map(([label,value,color])=>`<article class="metric ${color||''}"><span>${label}</span><strong>${value}</strong></article>`).join('');
  const {key,direction}=sortState.performance;
  $('#performance-rows').innerHTML=logic.sorted(metrics,key,direction).map(row=>`<tr>
    <td><button type="button" class="admin-teacher-view" data-inspect-teacher="${esc(row.teacher)}">${esc(row.teacher)} <span aria-hidden="true">›</span></button></td>${textCell(row.students+'명')}${textCell(row.total+'건')}${textCell(row.done+'건')}
    <td>${row.missing?`<button type="button" class="admin-pending-button" data-admin-teacher="${esc(row.teacher)}" aria-label="${esc(row.teacher)} 미완료 ${row.missing}건 보기"><strong>${row.missing}건</strong><small>${row.pendingStudents.length}명</small></button>`:'0건'}</td>
    <td><b>${row.rate===null?'—':row.rate+'%'}</b><div class="rate-track"><i style="width:${row.rate||0}%"></i></div></td>
  </tr>`).join('')||'<tr><td colspan="6">해당 날짜의 피드백이 없습니다.</td></tr>';
  sortableHeaders('performance-table','performance',['teacher','students','total','done','missing','rate']);
  renderAdminPending(metrics);
}

function renderAdminPending(metrics){
  const teachers=logic.sorted(metrics,'teacher');
  if(adminTeacher&&!teachers.some(row=>row.teacher===adminTeacher))adminTeacher='';
  const teacherSelect=$('#admin-teacher');
  teacherSelect.innerHTML='<option value="">전체 선생님</option>'+teachers.map(row=>`<option value="${esc(row.teacher)}">${esc(row.teacher)} · ${row.missing}건</option>`).join('');
  teacherSelect.value=adminTeacher;
  const query=$('#admin-student-search').value.trim().toLocaleLowerCase('ko');
  const rows=teachers.filter(row=>!adminTeacher||row.teacher===adminTeacher).flatMap(row=>row.pendingStudents.map(student=>({...student,teacher:row.teacher})))
    .filter(row=>String(row.student||'').toLocaleLowerCase('ko').includes(query));
  rows.sort((a,b)=>b.pending.length-a.pending.length||a.teacher.localeCompare(b.teacher,'ko')||String(a.student||'').localeCompare(String(b.student||''),'ko'));
  const total=rows.reduce((count,row)=>count+row.pending.length,0);
  $('#admin-pending-count').textContent=`${rows.length}명 · ${total}건`;
  $('#admin-pending-list').innerHTML=rows.map(row=>`<details class="admin-pending-student" ${adminTeacher?'open':''}>
    <summary><strong>${esc(row.student||'이름 미등록')}</strong><span>${esc(row.teacher)}</span><span class="lesson-status pending">미완료 ${row.pending.length}건</span></summary>
    <ul>${logic.sorted(row.pending,'date','desc').map(item=>{
      const record=item.record&&board.rows.find(row=>row.id===item.record);
      const advice=record&&logic.feedbackAdvice(board,record,item.kind);
      return `<li><time datetime="${esc(item.date)}">${esc(item.date)}</time><strong>${esc(item.revision?'보완 요청':kindNames[item.kind]||item.title||'후속 확인')}</strong>
        <p>${esc(item.revision?.note||advice||item.text||item.detail||'')}</p>
        ${record?feedbackEditButton(record,item.kind):item.riskId?`<button class="button feedback-edit-button" type="button" data-risk-pending="${esc(item.riskId)}">대응 기록 보기</button>`:''}</li>`;
    }).join('')}</ul>
  </details>`).join('')||'<p class="lesson-empty">조건에 맞는 남은 일이 없습니다.</p>';
}

const captureDateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const captureTimeFormat=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
let adminCaptureId='',adminCaptureGroup=[];
const adminReviewDrafts=new Map();
const reviewNames={approved:'검수 완료',revise:'보완 요청'};
const renewalGradeNames={graded:'채점 완료',waiting_reply:'학생 답변 대기',needs_evidence:'근거 확인 필요',
  needs_review:'관리자 확인 필요',queued:'채점 대기',regrade:'추가 캡처 · 다시 채점 대기',missing:'캡처 미등록'};

function captureTime(iso){
  const time=Date.parse(iso);
  return Number.isFinite(time)?captureTimeFormat.format(time):'등록 시각 미확인';
}

function clearAdminCaptures(){
  adminCaptureId='';
  adminCaptureGroup=[];
  adminReviewDrafts.clear();
  $('#admin-capture-nav').hidden=true;
  for(const id of ['#admin-capture-list','#admin-capture-detail'])$(id).replaceChildren();
  $('#admin-full-image').removeAttribute('src');
  for(const id of ['#admin-capture-date','#admin-capture-teacher','#admin-capture-search','#admin-capture-type'])$(id).value='';
}

function renewalGradeCard(record,kind){
  const grade=logic.renewalGrade(board,record,kind);
  const stages=logic.renewalStages.map(stage=>logic.renewalGrade(board,record,stage.kind));
  const allGraded=stages.every(stage=>stage.status==='graded');
  const earned=stages.reduce((sum,stage)=>sum+(stage.earned||0),0);
  const excluded=stages.reduce((sum,stage)=>sum+(stage.excluded||0),0);
  const unavailable=['unconfigured','unavailable'].includes(board.renewalGradeSource);
  const title=grade.items?grade.earned+' / '+grade.maximum+'점':'';
  const total=allGraded?'총점 '+Math.round(earned*100/(100-excluded))+' / 100점':'현재 확인 '+earned+'점 · 총점 집계 중';
  const labels={met:'충족',missed:'미충족',pending:'보류',excluded:'적용 제외'};
  return `<section class="lesson-feedback-step renewal-grade-card">
    <header><h3>자동 채점</h3><strong>${esc(title||renewalGradeNames[grade.status])}</strong></header>
    <p>${esc(unavailable?'채점 자료를 불러오지 못했습니다.':renewalGradeNames[grade.status])} · ${esc(total)}</p>
    ${grade.items?`<ul>${logic.renewalGrading[kind].map(([key,label,points])=>{
      const item=grade.items[key];
      if(!item)return '';
      const score=item.state==='met'?points:item.state==='missed'?0:null;
      return `<li><div><strong>${esc(label)}</strong><span>${score===null?labels[item.state]:score+' / '+points+'점'}</span></div>
        <p>${esc(item.reason)}</p></li>`;
    }).join('')}</ul><small class="quiet">채점 ${esc(captureTime(grade.at))} · 반영한 캡처 ${grade.captureIds.length}장</small>`:''}
  </section>`;
}

function renderAdminCaptures(){
  const records=new Map([...board.activeRows||[],...board.rows,...board.riskEvidence||[],...Object.values(board.renewalCases||{})].map(record=>[record.id,record]));
  const captures=logic.sorted(board.captures,'at','desc',item=>Number.isFinite(Date.parse(item.at))?Date.parse(item.at):null)
    .map(capture=>({capture,record:records.get(capture.record)}));
  const teacherOf=record=>record?.teacher?.trim()||'담당 미확인';
  const teachers=[...new Set(captures.map(({record})=>teacherOf(record)))].sort((a,b)=>a.localeCompare(b,'ko'));
  const teacherFilter=$('#admin-capture-teacher'), currentTeacher=teacherFilter.value;
  teacherFilter.innerHTML='<option value="">전체 선생님</option>'+teachers.map(teacher=>`<option value="${esc(teacher)}">${esc(teacher)}</option>`).join('');
  teacherFilter.value=teachers.includes(currentTeacher)?currentTeacher:'';
  const day=$('#admin-capture-date').value, teacher=teacherFilter.value, type=$('#admin-capture-type').value;
  const name=$('#admin-capture-search').value.trim().toLocaleLowerCase('ko');
  const rows=captures.filter(({capture,record})=>(!teacher||teacherOf(record)===teacher)
    &&(!type||Object.hasOwn(logic.renewalGrading,capture.kind))
    &&(!name||String(record?.student||'').toLocaleLowerCase('ko').includes(name))
    &&(!day||(Number.isFinite(Date.parse(capture.at))&&captureDateFormat.format(new Date(capture.at))===day)));
  const selected=rows.find(({capture})=>capture.id===adminCaptureId)||rows[0];
  adminCaptureId=selected?.capture.id||'';
  const pairs=new Set(rows.map(({capture})=>JSON.stringify([capture.record,capture.kind])));
  const awaiting=rows.filter(({capture})=>!board.captureReviews?.[capture.id]?.status).length;
  $('#admin-capture-count').textContent=`${rows.length}장 · 검수 대기 ${awaiting}장 · 피드백 ${pairs.size}건`;
  const groups=new Map();
  for(const item of rows){
    const owner=teacherOf(item.record);
    if(!groups.has(owner))groups.set(owner,[]);
    groups.get(owner).push(item);
  }
  const list=$('#admin-capture-list');
  list.innerHTML=[...groups].map(([owner,items])=>`<section class="admin-audit-group"><h4>${esc(owner)} <span>${items.length}장</span></h4>
    ${items.map(({capture,record})=>`<button type="button" class="admin-capture-select" data-admin-capture="${esc(capture.id)}" aria-pressed="${capture.id===adminCaptureId}">
      <span><strong>${esc(record?.student||'학생 기록 미확인')}</strong><time>${esc(captureTime(capture.at))}</time></span>
      <small>${esc(kindNames[capture.kind]||'피드백')} · ${Object.hasOwn(logic.renewalGrading,capture.kind)?renewalGradeNames[logic.renewalGrade(board,capture.record,capture.kind).status]:reviewNames[board.captureReviews?.[capture.id]?.status]||'검수 대기'}</small>
    </button>`).join('')}</section>`).join('')||'<p class="lesson-empty">조건에 맞는 캡처가 없습니다.</p>';
  const detail=$('#admin-capture-detail'),nav=$('#admin-capture-nav');
  nav.hidden=!selected;
  adminCaptureGroup=selected?groups.get(teacherOf(selected.record)):[];
  if(!selected){detail.replaceChildren();return;}
  const position=adminCaptureGroup.findIndex(item=>item.capture.id===adminCaptureId);
  nav.querySelector('[data-audit-step="-1"]').disabled=position===0;
  nav.querySelector('[data-audit-step="1"]').disabled=position===adminCaptureGroup.length-1;
  $('#admin-capture-position').textContent=`${teacherOf(selected.record)} · ${position+1} / ${adminCaptureGroup.length}장`;
  const {capture,record}=selected;
  const text=record&&logic.feedbackText(record,capture.kind);
  const review=board.captureReviews?.[capture.id];
  detail.innerHTML=`<div class="admin-audit-item-heading"><div><h3>${esc(record?.student||'학생 기록 미확인')}</h3>
      <p>${esc(kindNames[capture.kind]||'피드백')} · ${esc(captureTime(capture.at))} 등록</p></div>
      <span class="lesson-status ${review?.status==='approved'?'done':'pending'}">${reviewNames[review?.status]||'검수 대기'}</span></div>
    <div class="admin-audit-inspection">
      <div class="admin-image-panel">
        <p id="admin-image-status" role="status">캡처를 불러오는 중입니다…</p>
        <img id="admin-audit-image" alt="선택한 피드백 대응 캡처" hidden>
        <button id="admin-image-enlarge" class="button" type="button" disabled>캡처 확대</button>
      </div>
      <div class="admin-audit-feedback">
        ${record?.id?.startsWith('renewal:')?renewalAuditMarkup(record,capture.kind):text?lessonFeedbackOverview({record,kind:capture.kind,text}):'<p class="lesson-empty">연결된 원래 피드백을 찾을 수 없습니다.</p>'}
        ${Object.hasOwn(logic.renewalGrading,capture.kind)?renewalGradeCard(capture.record,capture.kind):''}
        ${record?.responseText||capture.text?`<section class="lesson-feedback-step admin-proof-response"><h3>선생님 대응 기록</h3><p>${esc(record?.responseText||capture.text)}</p></section>`:''}
        <div class="capture-verdict">
          ${capture.kind==='renewal3'?'<label class="renewal-link-exception"><input id="renewal-link-exception" type="checkbox" '+(review?.renewalLinkException?'checked':'')+'> 결제 완료·미연장 확인으로 링크 발송 예외 승인</label>':''}
          <label for="review-note">보완할 내용 <span class="quiet">(선택)</span></label>
          <input id="review-note" maxlength="500" value="${esc(adminReviewDrafts.get(capture.id)??review?.note??'')}">
          <button type="button" class="button" data-capture-verdict="revise" disabled>보완 요청</button>
          <button type="button" class="button primary" data-capture-verdict="approved" disabled>검수 완료</button>
        </div>
      </div>
    </div>`;
  const image=$('#admin-audit-image'), status=$('#admin-image-status'), enlarge=$('#admin-image-enlarge');
  void captureSource(capture).then(source=>{
    if(!image.isConnected)return;
    image.onload=()=>{
      image.hidden=false;status.hidden=true;enlarge.disabled=false;
      detail.querySelectorAll('[data-capture-verdict]').forEach(button=>button.disabled=!config.sheetMode||config.offline);
    };
    image.onerror=()=>{status.textContent='캡처 이미지를 표시할 수 없습니다.';};
    image.src=source;
  }).catch(error=>{if(image.isConnected)status.textContent=error.message;});
}

function renderUserKey(){const s=integrationStatus[$('#user-key-kind').value]||{};$('#user-key-status').textContent=config.offline?'화면 확인용 · 실제 키를 입력하지 마세요. 로그인된 서버에서 저장할 수 있습니다.':s.cacheOnly?'서버에 User 키 저장됨':s.hasUserKey?'User 키 저장됨 · 키는 다시 표시하지 않습니다.':s.configured?'User 키 미등록':'먼저 Redash 연결에서 기존 쿼리와 기본 키를 연결해 주세요.';$('#admin-user-key').disabled=!!config.offline;$('#save-user-key').disabled=!!config.offline||!s.configured||s.cacheOnly;}
let workReadBusy=false,workReadAt=0,workRefreshTimer;
async function refreshLessonWork(force=false){
  if(!globalThis.PTSheets||!config?.user||$('#app').hidden||document.hidden||workReadBusy||
    captureSaving||websiteRefresh||$('#refresh').disabled||document.querySelector('dialog[open]')||
    document.activeElement?.matches('input,textarea,[contenteditable="true"]'))return;
  if(!force&&Date.now()-workReadAt<25000)return;
  workReadBusy=true;
  workReadAt=Date.now();
  const currentBoard=board;
  try{
    const updated=await api('/api/lesson-work');
    if(!updated||currentBoard!==board||$('#app').hidden||document.querySelector('dialog[open]')||
      document.activeElement?.matches('input,textarea,[contenteditable="true"]'))return;
    const changed=Object.keys(updated).some(key=>JSON.stringify(updated[key])!==JSON.stringify(board[key]));
    if(!changed)return;
    Object.assign(board,updated);
    render();
  }catch(error){
    if(force&&!$('#app').hidden)toast(error.message);
  }finally{workReadBusy=false;}
}
function startWorkRefresh(){
  if(!globalThis.PTSheets||workRefreshTimer)return;
  let lastDay=todayInKorea();
  workRefreshTimer=setInterval(()=>{
    const current=todayInKorea();
    if(current!==lastDay&&!document.hidden&&!document.querySelector('dialog[open]')&&!websiteRefresh&&!captureSaving){
      if(rosterDate===lastDay){rosterDate=current;scheduleSlot='';}
      lastDay=current;
      void loadBoard();
    }else void refreshLessonWork();
  },30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshLessonWork();});
}
async function loadBoard(){
  const button=$('#refresh');
  button.disabled=true;
  try{
    board=await api('/api/board');
    if(!teacher)teacher=board.preferredTeacher||'';
    render();
    return true;
  }catch(error){toast(error.message);return false;}
  finally{button.disabled=!!websiteRefresh;}
}
async function saveNote(id){const text=drafts.get(id);if(text===undefined)return;$('#save-status').textContent='메모 저장 중…';try{await post('/api/notes',{record:id,text});board.notes[id]=text;if(drafts.get(id)===text)drafts.delete(id);$('#save-status').textContent=drafts.size?'메모 저장 중…':'메모 저장됨';}catch(e){$('#save-status').textContent='저장 실패 · 입력 내용은 화면에 남아 있습니다.';toast(e.message);throw e;}}
const captureDrafts=new Map(), captureResponseDrafts=new Map();
let activeRecord,captureSaving=false,captureReadVersion=0,captureSession=0;
function captureSelection(){
  const kind=$('#capture-kind').value;
  return activeRecord&&kind?{record:activeRecord.id,kind,key:JSON.stringify([activeRecord.id,kind])}:null;
}

async function captureSource(entry){
  return entry.url||(globalThis.PTSheets?PTSheets.captureUrl(entry.id):'/api/captures/'+encodeURIComponent(entry.id));
}

function showCaptures(){
  const selected=captureSelection();
  const entries=selected?board.captures.filter(c=>c.record===selected.record&&c.kind===selected.kind):[];
  $('#captures').innerHTML=entries.length?entries.map(c=>{
    const date=Number.isNaN(Date.parse(c.at))?'':new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(c.at));
    return `<article class="capture-item"><div><span>${esc(kindNames[c.kind])}</span><span class="capture-item-tools"><time>${esc(date)}</time><button type="button" data-enlarge-capture aria-expanded="false">크게 보기</button></span></div><img data-capture-image="${esc(c.id)}" alt="등록된 대응 캡처" loading="lazy">${c.text?'<p>'+esc(c.text)+'</p>':''}</article>`;
  }).join(''):'<p class="quiet small">등록된 캡처가 없습니다.</p>';
  $('#captures').querySelectorAll('[data-capture-image]').forEach(async img=>{
    const entry=entries.find(c=>c.id===img.dataset.captureImage);
    try{
      const source=await captureSource(entry);
      if(img.isConnected)img.src=source;
    }catch(error){if(img.isConnected)img.alt=error.message;}
  });
}

function syncCaptureDraft(message){
  const selected=captureSelection(), draft=selected&&captureDrafts.get(selected.key);
  $('#pending-image').hidden=!draft;
  if(draft)$('#pending-image').src=draft.preview;
  else $('#pending-image').removeAttribute('src');
  $('#save-capture').disabled=!draft||captureSaving;
  $('#upload-state').textContent=message??(draft?'저장 전 · 캡처 선택됨':'');
}

function bindCapture(record,host,kind,{readOnly=false}={}){
  const before=captureSelection()?.key;
  activeRecord=record;
  const options=kind?[kind]:logic.captureKinds(record);
  $('#capture-kind').innerHTML=options.map(k=>`<option value="${k}">${kindNames[k]}${kind?'':' · '+esc(logic.feedbackText(record,k))}</option>`).join('');
  if(!kind&&before){
    const [recordId,previousKind]=JSON.parse(before);
    if(recordId===record.id&&options.includes(previousKind))$('#capture-kind').value=previousKind;
  }
  $('#capture-form').hidden=readOnly;
  $('#capture-response-field').hidden=$('#capture-kind').value==='riskAction';
  $('#capture-response-text').value=captureResponseDrafts.get(captureSelection()?.key)||'';
  $('#capture-kind-field').hidden=!!kind;
  if($('#capture-workspace').parentElement!==host)host.append($('#capture-workspace'));
  if(before!==captureSelection()?.key)$('#capture-file').value='';
  syncCaptureDraft();
  showCaptures();
}

function openCapture(id,{readOnly=false}={}){
  const record=[...board.rows,...board.activeRows||[],...board.riskEvidence||[]].find(row=>row.id===id);
  if(!record||!logic.captureKinds(record).length)return;
  $('#capture-student').textContent=record.student+' · '+record.date;
  $('#capture-review-copy').hidden=true;
  bindCapture(record,$('#capture-dialog-body'),undefined,{readOnly});
  $('#capture-dialog').showModal();
}

async function selectFile(file){
  const selected=captureSelection();
  if(!file||!selected)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>6*1024*1024){
    syncCaptureDraft('PNG·JPG·WEBP 이미지를 6MB 이하로 선택해 주세요.');
    return;
  }
  const readVersion=++captureReadVersion, session=captureSession, url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const scale=Math.min(1,(config.sheetMode?1200:1800)/Math.max(img.width,img.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.width*scale));
    canvas.height=Math.max(1,Math.round(img.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const preview=canvas.toDataURL('image/jpeg',config.sheetMode ? .82 : .88);
    const data=preview.split(',')[1];
    if(!data||config.sheetMode&&data.length>1400000)throw Error('이미지를 작게 저장한 뒤 다시 선택해 주세요.');
    if(readVersion!==captureReadVersion||session!==captureSession)return;
    captureDrafts.set(selected.key,{preview,data,mime:'image/jpeg'});
    if(captureSelection()?.key===selected.key)syncCaptureDraft();
  }catch(error){
    if(captureSelection()?.key===selected.key&&session===captureSession)syncCaptureDraft(error.message||'이미지를 읽을 수 없습니다.');
  }finally{URL.revokeObjectURL(url);}
}

function clearCaptureSession(){
  captureSession++;
  activeRecord=null;
  captureDrafts.clear();
  $('#capture-file').value='';
  $('#captures').replaceChildren();
  $('#capture-review-copy').replaceChildren();
  $('#capture-student').textContent='';
  syncCaptureDraft();
}
$('#rows').addEventListener('input',e=>{const id=e.target.dataset.note;if(!id)return;drafts.set(id,e.target.value);autoHeight(e.target);clearTimeout(saveTimers.get(id));saveTimers.set(id,setTimeout(()=>saveNote(id).catch(()=>{}),650));});
$('#rows').addEventListener('click',e=>{const b=e.target.closest('[data-capture]');if(b)openCapture(b.dataset.capture);});
$('#teachers').addEventListener('click',e=>{const b=e.target.closest('[data-teacher]');if(b){if(view==='roster'||isLessonView()){rosterTeacher=b.dataset.teacher;scheduleSlot='';}else teacher=b.dataset.teacher;render();}});
$('#view-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b){if(b.dataset.view==='admin'){openAdmin();return;}if((ownStudentView()||inspectedTeacher)&&!['schedule','roster'].includes(b.dataset.view))return;lessonConsoleRoute='';view=b.dataset.view;render();}});
$('#date').addEventListener('change',()=>{date=$('#date').value;render();});$('#search').addEventListener('input',render);$('#previous').addEventListener('click',()=>{date=board.dates[board.dates.indexOf(date)-1]||date;render();});$('#next').addEventListener('click',()=>{date=board.dates[board.dates.indexOf(date)+1]||date;render();});$('#refresh').addEventListener('click',()=>config.admin&&globalThis.PTSheets?refreshWebsite(['payments','lms','feeds']):loadBoard());
$('#close-capture').addEventListener('click',()=>$('#capture-dialog').close());
$('#capture-dialog').addEventListener('close',()=>{
  if(view==='schedule')renderLessonStudent();
  if(view==='renewal')renderRenewal();
  if(returnRiskOnCaptureClose){
    const id=returnRiskOnCaptureClose;
    returnRiskOnCaptureClose='';
    openRiskWork(id);
  }
});
$('#capture-file').addEventListener('change',e=>selectFile(e.target.files[0]));
$('#capture-kind').addEventListener('change',()=>{
  $('#capture-response-field').hidden=$('#capture-kind').value==='riskAction';
  $('#capture-response-text').value=captureResponseDrafts.get(captureSelection()?.key)||'';
  syncCaptureDraft();
  showCaptures();
});
$('#capture-response-text').addEventListener('input',event=>{
  const key=captureSelection()?.key;
  if(key)captureResponseDrafts.set(key,event.target.value);
});
document.addEventListener('paste',e=>{
  const dialog=document.querySelector('dialog[open]');
  const panelVisible=dialog
    ?dialog.id==='capture-dialog'&&!$('#capture-form').hidden
    :view==='schedule'&&!$('#app').hidden&&!$('#lesson-capture-host').hidden;
  if(!panelVisible||e.target.closest?.('textarea,[contenteditable],input:not([type="file"])'))return;
  const file=[...(e.clipboardData?.items||[])].find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile();
  if(file){e.preventDefault();selectFile(file);}
});
$('#captures').addEventListener('click',event=>{
  const button=event.target.closest('[data-enlarge-capture]');
  if(!button)return;
  const expanded=button.getAttribute('aria-expanded')==='true';
  button.setAttribute('aria-expanded',String(!expanded));
  button.textContent=expanded?'크게 보기':'접기';
});
$('#drop').addEventListener('dragover',e=>{e.preventDefault();$('#drop').classList.add('dragging');});
$('#drop').addEventListener('dragleave',()=>$('#drop').classList.remove('dragging'));
$('#drop').addEventListener('drop',e=>{e.preventDefault();$('#drop').classList.remove('dragging');selectFile(e.dataTransfer.files[0]);});
$('#capture-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const selected=captureSelection(), draft=selected&&captureDrafts.get(selected.key);
  if(!draft||captureSaving)return;
  const session=captureSession;
  captureSaving=true;
  syncCaptureDraft('저장 중…');
  let message='';
  try{
    const {record,kind}=selected, {data,mime}=draft;
    const text=kind==='riskAction'?'':(captureResponseDrafts.get(selected.key)||'').trim();
    const saved=await post('/api/captures',{record,kind,data,mime,text});
    if(session!==captureSession)return;
    if(saved.renewalCase)(board.renewalCases??={})[record]=saved.renewalCase;
    board.captures.unshift({id:saved.id,record,kind,mime,text,at:new Date().toISOString(),...(config.offline?{url:draft.preview}:{})});
    if(captureDrafts.get(selected.key)===draft)captureDrafts.delete(selected.key);
    if((captureResponseDrafts.get(selected.key)||'').trim()===text)captureResponseDrafts.delete(selected.key);
    render();
    if($('#capture-dialog').open)showCaptures();
    message='대응 캡처를 저장했습니다.';
    toast(message);
  }catch(error){
    if(session===captureSession){
      message='저장하지 못했습니다. 선택한 캡처는 유지됩니다.';
      toast(error.message);
    }
  }finally{
    captureSaving=false;
    if(session===captureSession)syncCaptureDraft(captureSelection()?.key===selected.key?message:undefined);
  }
});
$('#logout').addEventListener('click',async()=>{try{for(const id of drafts.keys())await saveNote(id);for(const id of riskDrafts.keys())await saveResponse(id);await post('/api/logout',{});location.reload();}catch(e){toast(e.message);}});
async function showLogin(){ $('#startup').hidden=true;$('#login').hidden=false;$('#app').hidden=true;if(globalThis.PTSheets){PTSheets.onLogin=start;PTSheets.onExpired=()=>{board={rows:[],dates:[],notes:{},captures:[],activeRows:[],risk:[]};$('#app').hidden=true;hideRosterFullText();clearCaptureSession();clearAdminCaptures();clearPresetFeeds();clearLessonConsole();lessonConsoleRoute='';$('#renewal-list').replaceChildren();$('#renewal-detail').replaceChildren();$('#renewal-search').value='';$('#lesson-student-list').replaceChildren();$('#lesson-student-copy').replaceChildren();$('#lesson-other-list').replaceChildren();$('#admin-pending-list').replaceChildren();$('#admin-student-search').value='';$('#roster-full-text').textContent='';document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());$('#roster-rows').replaceChildren();$('#roster-detail-fields').replaceChildren();$('#roster-note').value='';$('#roster-response').value='';rosterSelection=[];rosterDetailEntry=null;showLogin();};PTSheets.showLogin();return;}if(!config.clientId){$('#login-message').textContent='회사 로그인 설정을 연결한 뒤 사용할 수 있습니다.';return;}const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=()=>{google.accounts.id.initialize({client_id:config.clientId,nonce:config.nonce,hd:config.domain,auto_select:false,callback:async response=>{try{await post('/api/login',{credential:response.credential});location.reload();}catch(e){$('#login-message').textContent=e.message;}}});google.accounts.id.renderButton($('#google-signin'),{type:'standard',theme:'outline',size:'large',text:'signin_with'});};script.onerror=()=>$('#login-message').textContent='Google 로그인 화면을 불러오지 못했습니다. 새로고침해 주세요.';document.head.append(script);}
let integrationStatus={},selectedSource='payments';const refreshInFlight=new Set();let integrationPoll;
const sourceNames={payments:'결제내역 Redash',lms:'LMS Redash'};
const phaseNames={queued:'Google 스크립트 실행 대기 중',requesting:'실행 요청 중',running:'쿼리 실행 완료 대기 중',fetching:'결과 가져오는 중','retrying-user-key':'등록된 User 키로 재시도 중',importing:'학생 자료에 반영 중',done:'반영 완료',failed:'실패 · 기존 자료 유지'};
const formatStamp=s=>s?new Date(s).toLocaleString('ko-KR'):'아직 없음';
function renderAdmin(){const s=integrationStatus[selectedSource]||{},busy=s.running||refreshInFlight.has(selectedSource);$('#source-tabs').innerHTML=Object.entries(sourceNames).map(([kind,title])=>`<button data-source="${kind}" class="${kind===selectedSource?'selected':''}">${title}<span>${integrationStatus[kind]?.configured?'연결됨':'미연결'}</span></button>`).join('');$('#redash-detail').innerHTML=`<article class="redash-card"><h3>${sourceNames[selectedSource]}</h3><p class="redash-query">${s.queryUrl?esc(s.queryUrl):selectedSource==='lms'?'추후 전달받을 LMS 쿼리를 여기에 연결합니다.':'기존 결제내역 쿼리를 여기에 연결합니다.'}</p>${config.offline?'<p class="redash-error">화면 확인용 파일입니다. 실제 키 입력·갱신은 로그인된 서버의 관리자 탭에서 가능합니다.</p>':''}<dl class="redash-stats"><div><dt>쿼리 결과 생성 시각</dt><dd>${formatStamp(s.queryRetrievedAt)}</dd></div><div><dt>사이트 반영 시각</dt><dd>${formatStamp(s.lastSuccess)}</dd></div><div><dt>키 보관 상태</dt><dd>${s.configured?(s.cacheOnly?'비공개 User 키':s.keyType==='user'?'User 키':'쿼리 키')+' 저장됨'+(s.hasUserKey?' · 대체 User 키 저장됨':''):'등록 전'}</dd></div><div><dt>${s.cacheOnly?'저장 결과 자동 가져오기':'자동 실행 후 가져오기'}</dt><dd>${s.configured&&s.autoRefresh!==false?(s.intervalMinutes||30)+'분 간격':'사용 안 함'}</dd></div><div><dt>최근 반영 건수</dt><dd>${s.lastRows??'-'}</dd></div><div><dt>최근 사용한 키 종류</dt><dd>${s.lastKeyUsed==='user'?'User 키':s.lastKeyUsed==='query'?'쿼리 키':'-'}</dd></div></dl>${s.lastError?'<p class="redash-error">'+esc(s.lastError)+'</p>':''}<p class="redash-progress" role="status">${phaseNames[s.phase]||(s.configured?'연결 설정 완료':'연결 설정 필요')}</p><div class="redash-actions">${s.cacheOnly?'':`<button class="button primary" data-run-source="${selectedSource}" ${!s.configured||busy||config.offline?'disabled':''}>최신 실행 후 가져오기</button>`}<button class="button ${s.cacheOnly?'primary':''}" data-cache-source="${selectedSource}" ${!s.configured||busy||config.offline?'disabled':''}>저장된 결과만 가져오기</button>${s.cacheOnly||config.owner===false?'':`<button class="button" data-edit-source="${selectedSource}" ${busy||config.offline?'disabled':''}>${s.requiresUserKey?'User 키 등록 / 설정':'연결 설정 / 키 변경'}</button>`}</div></article>`;}
let integrationRequest;function updateIntegrationStatus(){if(config.offline)return Promise.resolve();if(integrationRequest)return integrationRequest;integrationRequest=api('/api/integrations').then(value=>{integrationStatus=value;if(view==='admin'&&adminSection==='data')renderDashboard();}).catch(e=>toast(e.message)).finally(()=>integrationRequest=null);return integrationRequest;}function openAdmin(){if(!config.admin)return;inspectedTeacher='';lessonConsoleRoute='';view='admin';render();void refreshLessonWork(true);void updateIntegrationStatus();}
let websiteRefresh;
const refreshLabels={payments:'결제',lms:'LMS 시간표',feeds:'피드'};

async function refreshWebsite(kinds,fresh=true){
  if(websiteRefresh||!config.admin||config.offline)return;
  const label=kinds.map(kind=>refreshLabels[kind]).join(' · ');
  const progress=$('#refresh-progress');
  const button=$('#refresh');
  const refreshUrl=config.owner!==false?globalThis.PTSheets?.refreshUrl:'';
  const popup=refreshUrl?window.open('','pt-redash-refresh','popup,width=430,height=180'):null;
  if(popup){
    popup.opener=null;
    if(popup.document.body)popup.document.body.textContent='자료 갱신을 준비하고 있습니다.';
  }
  const job={};
  websiteRefresh=job;
  for(const kind of kinds)refreshInFlight.add(kind);
  button.disabled=true;
  progress.textContent=label+' 갱신 요청 중…';
  const started=Date.now();
  try{
    const request=await post('/api/website-refresh',{kinds,fresh});
    if(popup&&!popup.closed){
      const target=new URL(refreshUrl);
      target.searchParams.set('request',request.id);
      popup.location.replace(target.href);
    }
    const pending=new Set(request.kinds);
    const failures=[];
    while(pending.size&&Date.now()-started<180000){
      const states=await api('/api/website-refresh/'+request.id);
      let needBoard=false,needFeeds=false;
      for(const kind of pending){
        const state=states[kind];
        if(state.phase==='done'){
          pending.delete(kind);
          needBoard||=kind!=='feeds';
          needFeeds||=kind==='feeds';
        }else if(['failed','replaced'].includes(state.phase)){
          pending.delete(kind);
          failures.push(refreshLabels[kind]+': '+(state.error||'다른 갱신 요청으로 바뀌었습니다.'));
        }
      }
      if(needBoard&&!await loadBoard())failures.push('학생 자료를 다시 읽지 못했습니다.');
      if(needFeeds){
        if(presetFeedRequest)await presetFeedRequest;
        await loadPresetFeeds(true);
        if(presetFeedError)failures.push('새 피드 자료를 다시 읽지 못했습니다.');
      }
      if(pending.size){
        const running=[...pending].some(kind=>states[kind].phase==='running');
        const pendingLabel=[...pending].map(kind=>refreshLabels[kind]).join(' · ');
        progress.textContent=pendingLabel+(running?' 최신 결과 가져오는 중…':popup?' 실행 시작 중…':' 정기 실행 대기 중…');
        await new Promise(resolve=>setTimeout(resolve,2200));
      }
    }
    if(pending.size)progress.textContent='아직 Redash 갱신 중입니다. 완료되면 다시 자료를 읽어 주세요.';
    else progress.textContent=failures.join(' / ')||label+' 최신화 완료 · '+captureTime(new Date().toISOString());
    if(!pending.size&&!failures.length)popup?.close();
  }catch(error){
    progress.textContent=error.message;
    popup?.close();
  }finally{
    if(websiteRefresh===job)websiteRefresh=null;
    for(const kind of kinds)refreshInFlight.delete(kind);
    button.disabled=false;
    if(view==='admin'&&adminSection==='data')void updateIntegrationStatus();
  }
}

async function refreshSource(kind,fresh=true){if(config.sheetMode&&globalThis.PTSheets)return refreshWebsite([kind],fresh);if(config.offline||refreshInFlight.has(kind))return;refreshInFlight.add(kind);integrationStatus[kind]={...integrationStatus[kind],phase:'requesting',running:true};if(view==='admin')renderAdmin();if(!integrationPoll)integrationPoll=setInterval(async()=>{try{integrationStatus=await api('/api/integrations');if(view==='admin')renderAdmin();}catch{}},2000);try{integrationStatus=await post('/api/integrations/'+kind+'/refresh',{fresh});await loadBoard();toast(sourceNames[kind]+' 반영 완료');}catch(e){try{integrationStatus=await api('/api/integrations');}catch{}toast(e.message);}finally{refreshInFlight.delete(kind);if(!refreshInFlight.size){clearInterval(integrationPoll);integrationPoll=null;}if(view==='admin')renderAdmin();}}
$('#source-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-source]');if(b){selectedSource=b.dataset.source;renderAdmin();}});
$('#redash-detail').addEventListener('click',e=>{const run=e.target.closest('[data-run-source]'),cache=e.target.closest('[data-cache-source]'),edit=e.target.closest('[data-edit-source]');if(run)refreshSource(run.dataset.runSource,true);if(cache)refreshSource(cache.dataset.cacheSource,false);if(edit&&!config.offline){$('#integration-kind').value=edit.dataset.editSource;fillIntegration();$('#integration-dialog').showModal();}});
function fillIntegration(){const s=integrationStatus[$('#integration-kind').value]||{};$('#query-url').value=s.queryUrl||'';$('#query-key').value='';$('#query-user-key').value='';$('#query-key-type').value=s.keyType||'query';$('#query-auto').checked=s.autoRefresh!==false;$('#query-clear-user-key').checked=false;$('#query-user-key').placeholder=s.hasUserKey?'저장됨 · 비워두면 기존 키 유지':'선택 · 실행 권한 부족 시 사용';$('#query-interval').value=s.intervalMinutes||30;$('#query-mapping').value=JSON.stringify(s.mapping||{},null,2);$('#query-parameters').value=JSON.stringify(s.parameters||{},null,2);$('#query-active').value=s.activeValue||'관리진행';$('#integration-state').textContent=s.lastError||s.lastSuccess&&('마지막 성공: '+new Date(s.lastSuccess).toLocaleString('ko-KR'))||(s.configured?'연결 저장됨 · 결과 갱신 전':'아직 연결하지 않았습니다.');}
$('#integration-open').addEventListener('click',()=>{adminSection='overview';openAdmin();});$('#teacher-workspace').addEventListener('click',()=>{inspectedTeacher='';lessonConsoleRoute='';view='schedule';render();});$('#integration-close').addEventListener('click',()=>$('#integration-dialog').close());$('#integration-kind').addEventListener('change',fillIntegration);
async function saveIntegration(fresh){const kind=$('#integration-kind').value;let input;try{input={queryUrl:$('#query-url').value,apiKey:$('#query-key').value,keyType:$('#query-key-type').value,userApiKey:$('#query-user-key').value,clearUserKey:$('#query-clear-user-key').checked,autoRefresh:$('#query-auto').checked,intervalMinutes:Number($('#query-interval').value),mapping:JSON.parse($('#query-mapping').value||'{}'),parameters:JSON.parse($('#query-parameters').value||'{}'),activeValue:$('#query-active').value};}catch{return toast('열 연결·파라미터 JSON을 확인해 주세요.');}const buttons=[...$('#integration-form').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{$('#integration-state').textContent='연결 저장 중…';integrationStatus=await post('/api/integrations/'+kind,input);$('#query-key').value='';$('#query-user-key').value='';$('#integration-dialog').close();selectedSource=kind;await refreshSource(kind,fresh);}catch(e){$('#query-key').value='';$('#query-user-key').value='';$('#integration-state').textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}}
$('#integration-form').addEventListener('submit',e=>{e.preventDefault();saveIntegration(true);});$('#query-cache').addEventListener('click',()=>saveIntegration(false));
async function start(){try{try{const p=JSON.parse(localStorage.getItem('pt-view')||'{}');teacher=p.teacher||teacher;date=p.date||date;}catch{}const startup=await api('/api/bootstrap');const initialBoard=startup.board;const {board:unused,...settings}=startup;config=settings;if(!config.user)return showLogin();if(!config.admin&&view==='admin')view='schedule';$('#login').hidden=true;$('#app').hidden=false;$('#mode').textContent=config.preview?'이 컴퓨터 미리보기':'회사 계정으로 이용 중';$('#account').textContent=config.user.name;$('#logout').hidden=config.preview;$('#integration-open').hidden=!config.admin;$('#refresh').textContent=config.admin&&globalThis.PTSheets?'Redash 최신화':'자료 새로고침';$('#refresh-progress').textContent='';if(initialBoard){board=initialBoard;if(!teacher)teacher=board.preferredTeacher||'';render();}else await loadBoard();$('#startup').hidden=true;if(!config.offline&&globalThis.navigator?.serviceWorker)navigator.serviceWorker.register('./sw.js').catch(()=>{});startWorkRefresh();if(config.admin&&!config.offline)setTimeout(()=>updateIntegrationStatus(),0);const setup=new URLSearchParams(location.search).get('setup');if(config.admin&&config.owner!==false&&!config.offline&&['payments','lms'].includes(setup)){selectedSource=setup;adminSection='data';await openAdmin();$('#integration-kind').value=setup;fillIntegration();$('#integration-dialog').showModal();}}catch(e){$('#startup').hidden=true;$('#login').hidden=false;$('#login-message').textContent='화면을 불러오지 못했습니다. 서버 연결을 확인해 주세요.';}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-sort]');if(!b)return;const state=sortState[b.dataset.sort];state.direction=state.key===b.dataset.key&&state.direction==='asc'?'desc':'asc';state.key=b.dataset.key;render();});
$('#admin-tabs').addEventListener('click',event=>{
  const button=event.target.closest('[data-admin]');
  if(!button)return;
  adminSection=button.dataset.admin;
  $('#admin-user-key').value='';
  renderDashboard();
  if(['overview','captures','risk-work'].includes(adminSection))void refreshLessonWork(true);
});
$('#admin-date').addEventListener('change',()=>{adminDate=$('#admin-date').value;renderDashboard();});
$('#admin-teacher').addEventListener('change',event=>{adminTeacher=event.target.value;renderDashboard();});
$('#admin-student-search').addEventListener('input',renderDashboard);
for(const id of ['#admin-capture-date','#admin-capture-teacher','#admin-capture-type'])$(id).addEventListener('change',renderAdminCaptures);
$('#admin-capture-search').addEventListener('input',renderAdminCaptures);
$('#admin-capture-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-admin-capture]');
  if(!button)return;
  adminCaptureId=button.dataset.adminCapture;
  renderAdminCaptures();
  $('#admin-capture-list').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
});
function moveAdminCapture(step){
  const nav=$('#admin-capture-nav'), hadNavFocus=nav.contains(document.activeElement);
  const index=adminCaptureGroup.findIndex(item=>item.capture.id===adminCaptureId);
  const next=adminCaptureGroup[index+step];
  if(index<0||!next)return;
  adminCaptureId=next.capture.id;
  renderAdminCaptures();
  if(!matchMedia('(max-width:760px)').matches){
    $('#admin-capture-list [aria-pressed="true"]')?.scrollIntoView({block:'nearest'});
  }
  if(hadNavFocus&&(!nav.contains(document.activeElement)||document.activeElement.disabled))nav.querySelector('button:not([disabled])')?.focus();
}

$('#admin-capture-nav').addEventListener('click',event=>{
  const step=event.target.closest('[data-audit-step]');
  if(step)moveAdminCapture(Number(step.dataset.auditStep));
});
$('#admin-capture-viewer').addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||
    event.target.closest('input,textarea,select,[contenteditable]'))return;
  event.preventDefault();
  moveAdminCapture(event.key==='ArrowLeft'?-1:1);
});
let auditTouch;
$('#admin-capture-detail').addEventListener('touchstart',event=>{
  auditTouch=event.touches.length===1&&event.target.closest('#admin-audit-image')?event.touches[0]:null;
},{passive:true});
$('#admin-capture-detail').addEventListener('touchend',event=>{
  const end=event.changedTouches[0];
  if(!auditTouch||!end)return;
  const dx=end.clientX-auditTouch.clientX,dy=end.clientY-auditTouch.clientY;
  auditTouch=null;
  if(Math.abs(dx)>=50&&Math.abs(dx)>1.5*Math.abs(dy))moveAdminCapture(dx<0?1:-1);
},{passive:true});
$('#admin-capture-detail').addEventListener('input',event=>{
  if(event.target.id==='review-note')adminReviewDrafts.set(adminCaptureId,event.target.value);
});
$('#admin-capture-detail').addEventListener('click',async event=>{
  const verdict=event.target.closest('[data-capture-verdict]');
  if(verdict){
    const id=adminCaptureId, status=verdict.dataset.captureVerdict;
    const note=status==='revise'?$('#review-note').value:'';
    const renewalLinkException=status==='approved'&&$('#renewal-link-exception')?.checked===true;
    const buttons=[...$('#admin-capture-detail').querySelectorAll('[data-capture-verdict]')];
    buttons.forEach(button=>button.disabled=true);
    try{
      const response=await post('/api/capture-review',{id,status,note,renewalLinkException});
      (board.captureReviews??={})[id]=response.value;
      adminReviewDrafts.delete(id);
      if(view==='admin'&&adminSection==='captures'&&adminCaptureId===id)renderAdminCaptures();
      toast(status==='revise'?'담당 선생님의 남은 일에 보완 요청을 추가했습니다.':'캡처 검수를 완료했습니다.');
    }catch(error){toast(error.message);buttons.forEach(button=>button.disabled=false);}
    return;
  }
  if(event.target.id!=='admin-image-enlarge')return;
  $('#admin-full-image').src=$('#admin-audit-image').src;
  $('#admin-capture-zoom').showModal();
});
$('#admin-capture-zoom').addEventListener('close',()=>$('#admin-full-image').removeAttribute('src'));

$('#performance-rows').addEventListener('click',event=>{
  const inspect=event.target.closest('[data-inspect-teacher]');
  if(inspect){
    inspectedTeacher=inspect.dataset.inspectTeacher;
    adminTeacher=inspectedTeacher;
    lessonConsoleRoute='';
    scheduleSlot='';
    view='schedule';
    render();
    return;
  }
  const button=event.target.closest('[data-admin-teacher]');
  if(!button)return;
  adminTeacher=button.dataset.adminTeacher;
  $('#admin-student-search').value='';
  renderDashboard();
  $('#admin-teacher').focus();
});
$('#inspection-pending').addEventListener('click',()=>{
  adminTeacher=inspectedTeacher;
  adminDate='';
  adminSection='overview';
  $('#admin-student-search').value='';
  openAdmin();
  $('#admin-teacher').focus();
});

$('#user-key-kind').addEventListener('change',()=>{$('#admin-user-key').value='';$('#user-key-message').textContent='';renderUserKey();});
$('#user-key-form').addEventListener('submit',async e=>{e.preventDefault();if(config.offline)return;const kind=$('#user-key-kind').value,s=integrationStatus[kind];if(!s?.configured)return;const input=$('#admin-user-key'),button=$('#save-user-key');button.disabled=true;try{integrationStatus=await post('/api/integrations/'+kind,{...s,userApiKey:input.value});$('#user-key-message').textContent='회사 전용 시트에 User 키를 저장했습니다.';}catch(e){$('#user-key-message').textContent=e.message;}finally{input.value='';renderUserKey();}});
async function saveResponse(id){const text=riskDrafts.get(id);if(text===undefined)return;$('#save-status').textContent='이탈 선제대응 저장 중…';try{await post('/api/risk-response',{record:id,text});board.riskResponses||={};board.riskResponses[id]=text;if(riskDrafts.get(id)===text)riskDrafts.delete(id);$('#save-status').textContent='이탈 선제대응 저장됨';}catch(e){$('#save-status').textContent='저장 실패 · 입력 내용은 화면에 남아 있습니다.';toast(e.message);throw e;}}
$('#board').addEventListener('input',e=>{const id=e.target.dataset.response;if(!id)return;riskDrafts.set(id,e.target.value);autoHeight(e.target);clearTimeout(riskTimers.get(id));riskTimers.set(id,setTimeout(()=>saveResponse(id).catch(()=>{}),650));});
const todayInKorea=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
let rosterDate=todayInKorea(),rosterTeacher='',rosterFilter='all',scheduleSlot='',rosterDetailEntry;
let lessonStudentKey='',lessonStudentStart='',lessonFeedbackKey='',reviewMissing=false;
let rosterSelection=[];
const rosterStatusFilters=[
  ['all','전체 학생',()=>true],
  ['attended','정규 출석 확인',row=>!!row.attendanceTime],
  ['risk','이탈 위험',row=>logic.risky(row.risk)],
  ['capture','캡처 미등록',row=>row.captureMissing>0],
];
function shiftRosterDate(days){
  const day=new Date(rosterDate+'T12:00:00Z');
  day.setUTCDate(day.getUTCDate()+days);
  rosterDate=day.toISOString().slice(0,10);
  scheduleSlot='';
  renderRoster();
}
const rosterFeedback=row=>[row?.pre,row?.first,logic.feedbackText(row||{},'class'),logic.feedbackText(row||{},'gap')].filter(value=>value&&value!=='-');
const rosterNote=row=>board.notes?.[row.noteKey]??row.legacyNote??'';
const rosterText=(value,label='기록 없음')=>value?esc(value):'<span class="roster-muted">'+label+'</span>';
const rosterCalendar=row=>row.studentId?'https://lms.mildang.kr/calendar?studentId='+encodeURIComponent(row.studentId):'';

function setupRosterTeachers(rows,scheduled){
  const counts=new Map();
  for(const row of rows)counts.set(row.teacher,(counts.get(row.teacher)||0)+Number(!scheduled||row.scheduledStarts.length>0));
  if(ownStudentView()||inspectedTeacher){$('#teachers').replaceChildren();return;}
  if(rosterTeacher&&!counts.has(rosterTeacher))rosterTeacher='';
  const options=[['',[...counts.values()].reduce((total,count)=>total+count,0)],...[...counts].sort(([a],[b])=>a.localeCompare(b,'ko'))];
  $('#teachers').innerHTML=options.map(([name,count])=>`<button type="button" data-teacher="${esc(name)}" class="${name===rosterTeacher?'selected':''}" aria-pressed="${name===rosterTeacher}">${esc(name||'전체 담당')}<span>${count}</span></button>`).join('');
}

function renderRoster(){
  hideRosterFullText();
  const rows=logic.rosterForDate(board,rosterDate);
  const scheduled=isLessonView();
  setupRosterTeachers(rows,scheduled);
  const context=teacherContext();
  const scoped=rows.filter(row=>ownStudentView()||inspectedTeacher?!!context&&row.teacher===context:!rosterTeacher||row.teacher===rosterTeacher);
  const cards=$('#roster-summary');
  cards.hidden=scheduled;
  const focusKey=cards.contains(document.activeElement)?document.activeElement.dataset.rosterFilter:null;
  cards.innerHTML=rosterStatusFilters.map(([id,label,condition])=>`<button type="button" class="roster-metric" data-roster-filter="${id}" aria-pressed="${id===rosterFilter}"><span>${label}</span><strong>${scoped.filter(condition).length}<small>명</small></strong></button>`).join('');
  if(focusKey)cards.querySelector(`[data-roster-filter="${focusKey}"]`)?.focus({preventScroll:true});
  $('#roster-date').value=rosterDate;
  $('#roster-import-open').hidden=view!=='roster'||!config?.admin||!config?.sheetMode;
  $('#roster-lms-link').hidden=view==='review';
  const query=$('#roster-search').value.trim().toLocaleLowerCase('ko');
  const matches=scheduled?row=>row.scheduledStarts.length>0:rosterStatusFilters.find(([id])=>id===rosterFilter)[2];
  const filtered=scoped.filter(row=>matches(row)&&(!query||[row.student,row.teacher,row.grade].some(value=>String(value||'').toLocaleLowerCase('ko').includes(query))));
  const sort=sortState.roster;
  const ordered=logic.sorted(filtered,sort.key,sort.direction,(row,key)=>{
    if(key==='status')return Number(logic.risky(row.risk))*10+Number(!!row.captureMissing);
    if(key==='feedback')return row.latest?.date;
    if(key==='note')return rosterNote(row);
    return row[key];
  });
  const slots=$('#schedule-slots');
  const activeSlot=slots.contains(document.activeElement)?document.activeElement.dataset.scheduleSlot:null;
  slots.hidden=!scheduled;
  $('#roster-empty').hidden=scheduled||scoped.length>0;
  const groups=scheduled?logic.scheduleGroups(filtered):[];
  if(scheduled&&scheduleSlot&&!groups.some(group=>group.slot===scheduleSlot))scheduleSlot='';
  const visibleGroups=scheduleSlot?groups.filter(group=>group.slot===scheduleSlot):groups;
  const scheduledTotal=scoped.filter(row=>row.scheduledStarts.length>0).length;
  const slotButtons=[['','전체 시간',filtered.length],...groups.map(group=>[group.slot,group.slot,group.students.length])];
  slots.innerHTML=scheduled?slotButtons.map(([key,label,count])=>`<button type="button" data-schedule-slot="${key}" aria-pressed="${key===scheduleSlot}">${label}<span>${count}명</span></button>`).join(''):'';
  if(activeSlot!==null)slots.querySelector(`[data-schedule-slot="${activeSlot}"]`)?.focus({preventScroll:true});
  rosterSelection=scheduled?visibleGroups.flatMap(group=>group.students):ordered;
  const visibleCount=scheduled?new Set(rosterSelection.map(row=>row.key)).size:filtered.length;
  const detailCount=scheduled?`${visibleCount}명 / 정규 수업 예정 ${scheduledTotal}명`:`${filtered.length} / ${scoped.length}명`;
  $('#roster-count').textContent=`${context||(ownStudentView()?'담당 명단 미연결':rosterTeacher||'전체 담당')} · ${detailCount}`;
  const source=board.sources?.payments?.queryId===2595?'결제내역 · 관리진행':board.roster?.students?.length?`명단 기준 ${board.roster.date}`:'기존 관리진행 자료 · 최신 명단 등록 전';
  $('#roster-source').hidden=ownStudentView()||!!inspectedTeacher;
  $('#roster-source').textContent=`${source} · ${scheduled?(board.sources?.lms?.queryId===2622?'LMS 요일별 정규 시작 · 날짜별 LMS 일정 우선':'요일별 정규 시간표 · 날짜별 LMS 예정 시간이 있으면 우선 표시'):'정규반 LMS 출석 기록만 집계'}`;
  $('#roster-scroll').hidden=scheduled;
  $('#lesson-split').hidden=view!=='schedule';
  $('#lesson-other').hidden=view!=='prepare'&&view!=='review';
  $('#my-work-panel').hidden=view!=='review';
  if(scheduled){
    if(view==='schedule')renderLessonSplit(visibleGroups);
    else renderLessonOther(visibleGroups);
    return;
  }
  $('#roster-empty').hidden=rosterSelection.length>0;
  $('#roster-empty').textContent=ownStudentView()&&!context?'담당 명단을 연결해 달라고 관리자에게 요청해 주세요.':'조건에 맞는 학생이 없습니다.';
  const rowMarkup=(row,index)=>{
    const risk=logic.risky(row.risk), calendar=rosterCalendar(row);
    const summary=rosterFeedback(row.latest);
    const detail=[row.trait,row.request].filter(Boolean).join(' · ');
    const identity=[row.teacher,row.grade].filter(Boolean).join(' · ');
    const status=[
      risk?'<span class="roster-badge risk">이탈 위험</span>':'',
      row.captureMissing?`<span class="roster-badge pending">캡처 ${row.captureMissing}건 미등록</span>`:'',
      !risk&&!row.captureMissing&&row.risk?.signals?.some(signal=>!signal||/미채점|보류|미확보/.test(signal))?'<span class="roster-badge pending">위험 평가 미확인</span>':'',
    ].join('');
    return `<tr class="roster-student-row"><td><button type="button" class="roster-name ${risk?'danger-name':''}" data-roster-student="${index}">${esc(row.student)} <span aria-hidden="true">›</span></button><small class="roster-sub">${esc(identity)}</small></td>
      <td>${row.attendanceTime?`<strong class="roster-time">${esc(row.attendanceTime)}</strong>`:rosterText('','출석 미확인')}</td>
      <td class="roster-state">${status||rosterText('', '—')}</td>
      <td>${calendar?`<a class="roster-calendar" href="${calendar}" target="_blank" rel="noopener noreferrer" aria-label="${esc(row.student)} LMS 일정 및 피드">일정 ↗</a>`:rosterText('', '—')}</td>
      <td>${detail?`<button type="button" class="roster-clip roster-text-button" data-roster-full-text>${esc(detail)}</button>`:rosterText('', '—')}</td>
      <td><span class="roster-clip" title="${esc(summary.join(' · '))}">${rosterText(summary.join(' · '), '—')}</span>${summary.length?`<small class="roster-sub">${esc(row.latest.date.slice(5))}</small>`:''}</td>
      <td><span class="roster-clip" title="${esc(rosterNote(row))}">${rosterText(rosterNote(row), '—')}</span></td></tr>`;
  };
  $('#roster-rows').innerHTML=rosterSelection.map(rowMarkup).join('');
  const sortKey=document.activeElement?.dataset.sort==='roster'?document.activeElement.dataset.key:'';
  sortableHeaders('roster-table','roster',['student','attendanceTime','status',null,'trait','feedback','note']);
  if(sortKey)$('#roster-table').querySelector(`[data-key="${sortKey}"]`)?.focus({preventScroll:true});
}

function openRosterDetail(row){
  rosterDetailEntry=row;
  const latest=row.latest, calendar=rosterCalendar(row), risk=row.risk;
  $('#roster-detail-student').textContent=row.student;
  $('#roster-detail-meta').textContent=[row.teacher,row.grade].filter(Boolean).join(' · ');
  const entries=[
    ['정규 출석 시각',row.attendanceTime||'출석 미확인'],
    ['학생 특징',row.trait],['학생 요청',row.request],
    [latest?.date?'최근 피드백 · '+latest.date:'최근 피드백',rosterFeedback(latest).join(' · ')],
    ['수행 캡처',row.captureMissing?row.captureMissing+'건 미등록':logic.captureKinds(latest||{}).length?'등록 완료':''],
    ['이탈 위험신호',risk?.signals?.filter(Boolean).join(' · ')],
    ['기존 수업 메모',row.legacyNote&&row.legacyNoteDate+' · '+row.legacyNote],
  ];
  $('#roster-detail-fields').innerHTML=`<dl class="roster-detail-fields">${entries.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${rosterText(value)}</dd></div>`).join('')}</dl>${studentExamSchedule(row)}${calendar?`<a class="button roster-lms" href="${calendar}" target="_blank" rel="noopener noreferrer">LMS 일정 · 피드 열기 ↗</a>`:''}
    ${logic.captureKinds(latest||{}).length?'<button type="button" class="button" data-roster-captures>수행 캡처 관리</button>':''}
    ${config.sheetMode&&row.studentId?'<button type="button" class="button" data-write-feedback>피드백 작성</button>':''}
    ${lessonRiskNotice(row)}`;
  const editor=$('#roster-note-form');
  editor.hidden=!row.noteKey||!(config.sheetMode||config.rosterPreview);
  $('#roster-note').value=board.notes?.[row.noteKey]||'';
  $('#roster-response-form').hidden=!risk;
  $('#roster-response').value=risk?(riskDrafts.get(risk.id)??board.riskResponses?.[risk.id]??risk.response??''):'';
  $('#roster-response-status').textContent='';
  $('#roster-note-status').textContent='';
  $('#roster-detail').showModal();
}

const lmsConsoleOrigin='chrome-extension://eniemhopphfblgfpbkaghdnldiejpkoj';
const consoleTools={
  prepare:[['feed','피드 현황'],['','수업 예정 학생']],
  review:[],
};
const consoleTitles={today:'LMS 출석부',feed:'날짜별 피드 현황',setting:'피드 세팅',regular:'정규 시간표 변경',log:'LMS 처리 내역'};
let lessonConsoleRoute='',lessonConsoleUrl='',lessonConsoleTimer;

function clearLessonConsole(){
  clearTimeout(lessonConsoleTimer);
  if(lessonConsoleUrl){
    const frame=$('#lesson-console-frame');
    frame.hidden=true;
    frame.removeAttribute('src');
    lessonConsoleUrl='';
  }
}

function renderLessonConsole(retry=false){
  const tools=consoleTools[view];
  const stageTools=$('#lesson-tools');
  stageTools.hidden=!tools?.length;
  if(tools?.length){
    stageTools.innerHTML=tools.map(([route,label])=>`<button type="button" data-lesson-console="${route}" class="${route===lessonConsoleRoute?'selected':''}" aria-pressed="${route===lessonConsoleRoute}">${label}</button>`).join('');
  }
  $('#view-tabs').querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('selected',!lessonConsoleRoute&&button.dataset.view===view));
  const panel=$('#lesson-console');
  const feed=lessonConsoleRoute==='feed';
  $('#preset-feeds').hidden=!feed;
  panel.hidden=!lessonConsoleRoute||feed;
  if(feed){clearLessonConsole();renderPresetFeeds();void loadPresetFeeds();return;}
  if(!lessonConsoleRoute){clearLessonConsole();return;}
  $('#lesson-console-title').textContent=consoleTitles[lessonConsoleRoute];
  const status=$('#lesson-console-status'), reconnect=$('#lesson-console-retry');
  status.hidden=false;
  if(location.origin!=='https://kimhc2.github.io'){
    status.textContent='LMS 실시간 조회는 담임 콘솔 연동판을 설치한 Chrome에서 운영 사이트를 열면 사용할 수 있습니다.';
    reconnect.hidden=true;
    return;
  }
  const url=lmsConsoleOrigin+'/console.html?'+new URLSearchParams({view:lessonConsoleRoute,date:rosterDate});
  if(!retry&&url===lessonConsoleUrl)return;
  clearLessonConsole();
  status.textContent='담임 콘솔을 연결하는 중입니다…';
  reconnect.hidden=true;
  lessonConsoleUrl=url;
  $('#lesson-console-frame').src=url;
  lessonConsoleTimer=setTimeout(()=>{
    status.textContent='Chrome에서 지옥PT 담임 콘솔 연동판을 설치하고 LMS에 로그인한 뒤 다시 연결해 주세요.';
    reconnect.hidden=false;
  },3500);
}

for(const id of ['#lesson-tools','#view-tabs']){
  $(id).addEventListener('click',event=>{
    const button=event.target.closest('[data-lesson-console]');
    if(!button)return;
    lessonConsoleRoute=button.dataset.lessonConsole;
    if(id==='#view-tabs')view='schedule';
    render();
    if(id==='#lesson-tools')$(id).querySelector(`[data-lesson-console="${lessonConsoleRoute}"]`)?.focus();
  });
}
$('#lesson-console-retry').addEventListener('click',()=>renderLessonConsole(true));
globalThis.addEventListener?.('message',event=>{
  const frame=$('#lesson-console-frame');
  if(event.origin!==lmsConsoleOrigin||event.source!==frame.contentWindow||!lessonConsoleUrl||
     event.data?.type!=='pt-console-ready'||event.data.view!==lessonConsoleRoute)return;
  clearTimeout(lessonConsoleTimer);
  frame.hidden=false;
  $('#lesson-console-status').hidden=true;
  $('#lesson-console-retry').hidden=true;
});

let presetFeedSnapshot,presetFeedRequest,presetFeedError='',presetFeedSession=0;
let presetFeedTeacher=null,presetFeedGrade='',presetFeedEntries=[];
const presetDateLabel=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'});

function presetFeedShift(date,days){
  const next=new Date(date+'T12:00:00Z');
  next.setUTCDate(next.getUTCDate()+days);
  return next.toISOString().slice(0,10);
}

function presetFeedDayLabel(day){
  return presetDateLabel.format(new Date(day+'T03:00:00Z'));
}

function clearPresetFeeds(){
  presetFeedSession++;
  presetFeedSnapshot=null;
  presetFeedRequest=null;
  presetFeedError='';
  presetFeedEntries=[];
  presetFeedTeacher=null;
  presetFeedGrade='';
  $('#preset-feed-search').value='';
  $('#preset-feed-grid').replaceChildren();
  $('#preset-feed-detail-body').replaceChildren();
  $('#preset-feed-detail-title').textContent='';
}

function loadPresetFeeds(refresh=false){
  if(presetFeedRequest||!refresh&&(presetFeedSnapshot||presetFeedError))return presetFeedRequest;
  const session=presetFeedSession;
  presetFeedError='';
  presetFeedRequest=api('/api/preset-feeds')
    .then(data=>{if(session===presetFeedSession)presetFeedSnapshot=data;})
    .catch(error=>{if(session===presetFeedSession)presetFeedError=error.message;})
    .finally(()=>{
      if(session!==presetFeedSession)return;
      presetFeedRequest=null;
      if(lessonConsoleRoute==='feed')renderPresetFeeds();
    });
  if(lessonConsoleRoute==='feed')renderPresetFeeds();
  return presetFeedRequest;
}

function presetFeedCounts(items){
  const totals={all:0,regular:0,hell:0,formative:0,wrong:0,reserved:0};
  for(const item of items){
    const [,,kind,,,formative,wrong,,status]=item;
    totals.all++;
    if(kind==='정규')totals.regular++;
    if(kind==='지옥방')totals.hell++;
    if(formative)totals.formative++;
    if(wrong)totals.wrong++;
    if(status==='예약')totals.reserved++;
  }
  return totals;
}

function presetGradeOrder(grade){
  const match=/([초중고])\s*(\d)/.exec(grade||'');
  return match?({초:0,중:10,고:20}[match[1]]+Number(match[2])):99;
}

function renderPresetFeeds(){
  const snapshot=presetFeedSnapshot;
  const date=$('#preset-feed-date');
  date.value=rosterDate;
  $('#preset-feed-reload').disabled=!!presetFeedRequest;
  const source=$('#preset-feed-source');
  const status=$('#preset-feed-status');
  const metrics=$('#preset-feed-metrics');
  const grid=$('#preset-feed-grid');
  source.textContent=snapshot?`Redash 2643번 · ${snapshot.source.start} ~ ${snapshot.source.end} · 조회 ${captureTime(snapshot.source.retrievedAt)}`:'Redash 2643번';
  if(!snapshot){
    status.textContent=presetFeedError?'피드 자료를 읽지 못했습니다. '+presetFeedError:'저장된 피드 자료를 불러오는 중입니다…';
    metrics.replaceChildren();
    grid.replaceChildren();
    return;
  }
  const covered=day=>day>=snapshot.source.start&&day<=snapshot.source.end;
  const weekday=new Date(rosterDate+'T12:00:00Z').getUTCDay();
  const start=presetFeedShift(rosterDate,-((weekday+6)%7));
  const days=Array.from({length:7},(_,index)=>presetFeedShift(start,index));
  const friday=days[4];
  const roster=logic.rosterEntries(board);
  const context=teacherContext();
  const fixedTeacher=ownStudentView()||!!inspectedTeacher;
  const activeRoster=roster.filter(row=>row.studentId&&(!fixedTeacher||!!context&&row.teacher===context));
  const names=[...new Set(activeRoster.map(row=>row.teacher).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
  const grades=[...new Set(activeRoster.map(row=>row.grade).filter(Boolean))].sort((a,b)=>presetGradeOrder(a)-presetGradeOrder(b)||a.localeCompare(b,'ko',{numeric:true}));
  const teacherSelect=$('#preset-feed-teacher'), gradeSelect=$('#preset-feed-grade');
  teacherSelect.innerHTML='<option value="">전체 선생님</option>'+names.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
  gradeSelect.innerHTML='<option value="">전체 학년</option>'+grades.map(grade=>`<option value="${esc(grade)}">${esc(grade)}</option>`).join('');
  if(presetFeedTeacher===null){
    const accountName=String(config.user?.name||'').trim();
    presetFeedTeacher=[accountName,rosterTeacher].find(name=>names.includes(name))||'';
  }
  teacherSelect.value=fixedTeacher?context||'':names.includes(presetFeedTeacher)?presetFeedTeacher:'';
  teacherSelect.closest('label').hidden=fixedTeacher;
  gradeSelect.closest('label').hidden=ownStudentView();
  $('#preset-feed-sort').closest('label').hidden=ownStudentView();
  $('#preset-feed-reload').hidden=!config.admin;
  if(ownStudentView())presetFeedGrade='';
  gradeSelect.value=grades.includes(presetFeedGrade)?presetFeedGrade:'';
  const term=$('#preset-feed-search').value.trim().toLocaleLowerCase('ko');
  const filtered=activeRoster.filter(row=>(!teacherSelect.value||row.teacher===teacherSelect.value)&&(!gradeSelect.value||row.grade===gradeSelect.value)&&String(row.student||'').toLocaleLowerCase('ko').includes(term));
  const byName=(a,b)=>String(a.student||'').localeCompare(String(b.student||''),'ko');
  if($('#preset-feed-sort').value==='name')filtered.sort(byName);
  else filtered.sort((a,b)=>presetGradeOrder(a.grade)-presetGradeOrder(b.grade)||byName(a,b));
  const schedules=new Map(days.map(day=>[day,new Set(logic.rosterForDate(board,day).filter(row=>row.scheduledStarts.length).map(row=>String(row.studentId||'').toLowerCase()))]));
  const indexByDay=new Map(days.map(day=>{
    const byStudent=new Map();
    for(const entry of snapshot.days[day]||[]){
      const list=byStudent.get(entry[1])||[];
      list.push(entry);
      byStudent.set(entry[1],list);
    }
    return [day,byStudent];
  }));
  presetFeedEntries=filtered.map(row=>({row,id:String(row.studentId).trim().toLowerCase()}));
  const totals=new Map(days.map(day=>[day,presetFeedCounts(presetFeedEntries.flatMap(({id})=>indexByDay.get(day).get(id)||[]))]));
  const selected=totals.get(rosterDate), fridayTotal=totals.get(friday);
  const wrongValue=!covered(friday)?'—':snapshot.source.hasWrongType?fridayTotal.wrong+'건 조회':fridayTotal.wrong?fridayTotal.wrong+'건 확인':'확인 불가';
  const hasReservations=snapshot.source.hasReservationStatus;
  const canCheckFriday=covered(friday)&&hasReservations&&snapshot.source.hasWrongType;
  const expectedFriday=board.feedRequirements?.[friday]||{};
  const missingFriday=new Map();
  if(canCheckFriday&&teacherSelect.value){
    for(const {id} of presetFeedEntries){
      const counts=presetFeedCounts(indexByDay.get(friday).get(id)||[]);
      const missing=[];
      const expected=expectedFriday[id];
      if(!counts.formative&&expected?.formative===true)missing.push('형성평가');
      if(!counts.wrong&&expected?.wrong===true)missing.push('오답');
      if(missing.length)missingFriday.set(id,missing.join('·')+' 미세팅');
    }
  }
  const weekdayName=presetFeedDayLabel(rosterDate);
  const value=(day,count)=>covered(day)?count+'건':'—';
  metrics.innerHTML=[
    [weekdayName+' 전체 피드',value(rosterDate,selected.all)],
    [weekdayName+' 정규 · 지옥방',covered(rosterDate)?selected.regular+'건 · '+selected.hell+'건':'—'],
    [weekdayName+' 발송 · 예약',covered(rosterDate)&&hasReservations?(selected.all-selected.reserved)+'건 · '+selected.reserved+'건':'—'],
    [presetFeedDayLabel(friday)+' 형성평가',value(friday,fridayTotal.formative)],
    [presetFeedDayLabel(friday)+' 오답',wrongValue],
  ].map(([label,count])=>`<div><span>${esc(label)}</span><strong>${count}</strong></div>`).join('');
  status.textContent=presetFeedError?'조회 실패 · 마지막으로 가져온 결과를 표시합니다. '+presetFeedError:
    !covered(rosterDate)?'선택한 날짜는 가져온 조회 기간 밖입니다.':
    hasReservations?(canCheckFriday
      ?(teacherSelect.value?'주황색은 금요일 발송·예약 기록에서 비어 있는 항목입니다. 날짜 칸을 누르면 피드 상세를 볼 수 있습니다.':'선생님을 선택하면 담당 학생의 금요일 미세팅 항목이 주황색으로 표시됩니다.')
      :'학습 예정일 기준입니다. 날짜 칸을 누르면 커리 제목과 예약 발송 시각을 볼 수 있습니다.'):
    '이전 조회분에는 예약 상태가 없습니다. 날짜 칸을 누르면 피드 제목을 볼 수 있습니다.';
  if(ownStudentView()&&!context)status.textContent='담당 명단을 연결해 달라고 관리자에게 요청해 주세요.';

  grid.innerHTML=`<table class="preset-feed-table"><thead><tr><th scope="col">학생 ${filtered.length}명</th>${days.map(day=>`<th scope="col" ${day===rosterDate?'class="current"':''}><button type="button" data-feed-date="${day}" aria-pressed="${day===rosterDate}">${presetFeedDayLabel(day)}</button></th>`).join('')}</tr></thead>
    <tbody>${presetFeedEntries.map(({row,id},index)=>`<tr${missingFriday.has(id)?' class="preset-feed-needs-setup"':''}><th scope="row"><strong>${esc(row.student)}</strong><small>${esc((fixedTeacher?[row.grade]:[row.grade,row.teacher]).filter(Boolean).join(' · '))}</small><a class="feed-setup-link" href="${rosterCalendar(row)}" target="_blank" rel="noopener noreferrer">피드 세팅 ↗</a></th>
    ${days.map(day=>{
      if(!covered(day))return '<td class="preset-feed-muted">—</td>';
      const entries=indexByDay.get(day).get(id)||[];
      const counts=presetFeedCounts(entries);
      const scheduled=schedules.get(day).has(id);
      const warning=day===friday?missingFriday.get(id):'';
      return `<td class="${scheduled?'preset-feed-scheduled':''} ${day===rosterDate?'current':''} ${warning?'preset-feed-missing':''}">
        ${entries.length?`<button type="button" class="preset-feed-cell" data-feed-student="${index}" data-feed-day="${day}" aria-label="${esc(row.student)} ${presetFeedDayLabel(day)} 피드 ${counts.all}건">
          <strong>${counts.all}건</strong><span class="preset-feed-kinds">${counts.regular?`<span class="regular">정규 ${counts.regular}</span>`:''}${counts.hell?`<span class="hell">지옥방 ${counts.hell}</span>`:''}</span>
          ${counts.reserved?`<small class="preset-feed-reserved">예약 ${counts.reserved}건</small>`:''}
          ${counts.formative||counts.wrong?`<small>${counts.formative?'형성평가 '+counts.formative:''}${counts.formative&&counts.wrong?' · ':''}${counts.wrong?'오답 '+counts.wrong:''}</small>`:''}</button>`:`<span class="preset-feed-muted">${scheduled?'조회 0건':'—'}</span>`}
        ${warning?`<small class="preset-feed-warning">${esc(warning)}</small>`:''}
      </td>`;
    }).join('')}</tr>`).join('')||`<tr><td colspan="8" class="lesson-empty">조건에 맞는 학생이 없습니다.</td></tr>`}</tbody>
    <tfoot><tr><th scope="row">합계</th>${days.map(day=>`<td>${value(day,totals.get(day).all)}</td>`).join('')}</tr></tfoot></table>`;
}

function openPresetFeedDetail(index,day){
  const entry=presetFeedEntries[index];
  if(!entry)return;
  const items=(presetFeedSnapshot?.days[day]||[]).filter(item=>item[1]===entry.id);
  if(!items.length)return;
  $('#preset-feed-detail-title').textContent=entry.row.student+' · '+presetFeedDayLabel(day);
  const counts=presetFeedCounts(items);
  const hasReservations=presetFeedSnapshot.source.hasReservationStatus;
  const countLabel=hasReservations?`발송 ${counts.all-counts.reserved}건 · 예약 ${counts.reserved}건`:items.length+'건';
  $('#preset-feed-detail-meta').textContent=[entry.row.teacher,countLabel].filter(Boolean).join(' · ');
  $('#preset-feed-detail-body').innerHTML=`<ul class="preset-feed-detail-list">${items.map(([, ,kind,title,curriculum,formative,wrong,complete,status,scheduledAt])=>`<li>
    <div><span class="preset-feed-kind ${kind==='지옥방'?'hell':'regular'}">${esc(kind)}</span> <strong>${esc(title||'제목 없음')}</strong> ${hasReservations?`<span class="preset-feed-kind ${status==='예약'?'reserved':'sent'}">${status==='예약'?'예약':'발송'}</span>`:''}</div>
    <small>${esc([curriculum,formative?'형성평가':'',wrong?'오답':'',complete?'이행률 100%':'',status==='예약'&&scheduledAt?'발송 예정 '+captureTime(scheduledAt.replace(' ','T')+'+09:00'):''].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>`;
  $('#preset-feed-detail').showModal();
}

function changePresetFeedDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date)))return;
  rosterDate=date;
  scheduleSlot='';
  renderPresetFeeds();
}
$('#preset-feed-prev-week').addEventListener('click',()=>changePresetFeedDate(presetFeedShift(rosterDate,-7)));
$('#preset-feed-next-week').addEventListener('click',()=>changePresetFeedDate(presetFeedShift(rosterDate,7)));
$('#preset-feed-prev').addEventListener('click',()=>changePresetFeedDate(presetFeedShift(rosterDate,-1)));
$('#preset-feed-next').addEventListener('click',()=>changePresetFeedDate(presetFeedShift(rosterDate,1)));
$('#preset-feed-today').addEventListener('click',()=>changePresetFeedDate(todayInKorea()));
$('#preset-feed-date').addEventListener('change',event=>changePresetFeedDate(event.target.value));
$('#preset-feed-detail-close').addEventListener('click',()=>$('#preset-feed-detail').close());
$('#preset-feed-reload').addEventListener('click',()=>config.admin&&globalThis.PTSheets?refreshWebsite(['feeds']):loadPresetFeeds(true));
$('#preset-feed-teacher').addEventListener('change',event=>{presetFeedTeacher=event.target.value;renderPresetFeeds();});
$('#preset-feed-grade').addEventListener('change',event=>{presetFeedGrade=event.target.value;renderPresetFeeds();});
$('#preset-feed-sort').addEventListener('change',renderPresetFeeds);
$('#preset-feed-search').addEventListener('input',renderPresetFeeds);
$('#preset-feed-grid').addEventListener('click',event=>{
  const date=event.target.closest('[data-feed-date]')?.dataset.feedDate;
  if(date){changePresetFeedDate(date);$('#preset-feed-grid').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});return;}
  const button=event.target.closest('[data-feed-student]');
  if(button)openPresetFeedDetail(Number(button.dataset.feedStudent),button.dataset.feedDay);
});

function isLessonView(){
  return ['prepare','schedule','review'].includes(view);
}

function feedbackKey(item){
  return JSON.stringify([item.record.id,item.kind]);
}

function needsFeedbackCheck(item){
  return !item.done&&!item.acknowledged;
}

function feedbackState(item){
  if(item.checkOnly)return item.done?'확인 완료':'확인 필요';
  return item.done?'기록 완료':item.acknowledged?'확인함 · 캡처 필요':'확인 필요';
}

function lessonStatus(row,{showEmpty=false}={}){
  const check=row.feedbackItems.filter(needsFeedbackCheck).length;
  const capture=row.feedbackItems.filter(item=>!item.done&&!item.checkOnly).length;
  if(check||capture)return `<span class="lesson-status-group">
    ${check?`<span class="lesson-status pending">확인 필요 ${check}건</span>`:''}
    ${capture?`<span class="lesson-status capture-pending">캡처 필요 ${capture}건</span>`:''}
  </span>`;
  if(row.feedbackItems.length)return '<span class="lesson-status done">기록 완료</span>';
  return showEmpty?'<span class="lesson-status muted">피드백 없음</span>':'';
}

function sourceLink(url,label='원본 열기'){
  try{
    const parsed=new URL(url);
    if(parsed.protocol==='https:'&&['docs.google.com','docs.superhuman.com','coda.io'].includes(parsed.hostname))
      return `<a class="evidence-link" href="${esc(parsed.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
  }catch{}
  return '';
}
function excerptMarkup(value){
  if(!value)return '';
  const lines=String(value).trim().split(/\r?\n/);
  const lead=lines.slice(0,2).join('\n');
  const rest=lines.slice(2).join('\n');
  return `<figure class="evidence-quote"><figcaption>대화 원문 발췌</figcaption><blockquote>${esc(lead)}</blockquote>
    ${rest?`<details><summary>발췌 이어서 보기</summary><blockquote>${esc(rest)}</blockquote></details>`:''}</figure>`;
}
function observationMarkup(item){
  const meta=[item.time?item.time+' 기록':'',item.status].filter(Boolean).join(' · ');
  return `<article class="evidence-observation">
    <header><strong>${esc(logic.lessonRule(item.category)?.finding||item.category)}</strong> <span>${esc(meta)}</span></header>
    <p>${esc(item.detail)}</p>${excerptMarkup(item.excerpt)}${sourceLink(item.url,'원본 기록 열기')}
  </article>`;
}
function lessonStage(title,step,body,{meta='',guidance=false}={}){
  return `<section class="lesson-feedback-step${guidance?' lesson-feedback-guidance':''}">
    <header><h3><span class="lesson-step-number" aria-hidden="true">${step}</span> ${title}</h3>${meta?`<span class="lesson-feedback-origin">${meta}</span>`:''}</header>
    ${body}</section>`;
}

function feedbackEditButton(record,kind){
  return config.admin&&config.sheetMode&&kind!=='riskAction'&&logic.kinds(record).includes(kind)
    ?`<button class="button feedback-edit-button" type="button" data-edit-feedback="${esc(record.id)}" data-edit-kind="${esc(kind)}">피드백 수정</button>`:'';
}
function revisionMarkup(revision){
  return revision?`<section class="lesson-feedback-step feedback-revision"><h3>보완 요청</h3><p>${esc(revision.note||'기존 대응 캡처를 확인하고 보완해 주세요.')}</p></section>`:'';
}
function feedbackParagraphs(text){
  return text.split(/\n\s*\n/).map(part=>`<p>${esc(part)}</p>`).join('');
}
function lessonFeedbackOverview(item,{editable=true}={}){
  const {record,kind}=item;
  const observations=(Array.isArray(record.evidence)?record.evidence:[]).filter(entry=>entry.kind===kind);
  let original='';
  if(observations.length)original=observations.map(observationMarkup).join('');
  else if(kind==='gap')original='<p>수업 중 공백이 기록됐습니다. 공백 시각과 대화 발췌는 연결되지 않았습니다.</p>';
  else if(kind==='class'){
    const notes=(record.issues||[]).map(text=>String(text).trim()).filter(text=>text&&text!=='-'&&text!=='공백');
    const findings=[...new Set((notes.length?notes:[item.text]).map(text=>logic.lessonRule(text)?.finding||text))];
    original=`<ul class="evidence-notes">${findings.map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`;
  }else if(kind==='riskAction')original=`<p>${esc(record.reason||'위험 판단 근거는 이탈 위험 대응 메뉴에서 확인할 수 있습니다.')}</p>`;
  else if(kind==='written')original=`<p>${esc(record.finding||item.text)}</p>`;
  else original=`<p>${esc(item.text)}</p>${sourceLink(record.coda,'관련 코다 기록 열기')}`;
  const meta=`${esc(kindNames[kind]||'피드백')} · <time datetime="${esc(record.date)}">${esc(record.date)}</time>`;
  const custom=board.feedbackGuidance?.[logic.actionKey(record.id,kind)]?.text;
  const advice=logic.feedbackAdvice(board,record,kind);
  const origin=custom?'관리자 수정':advice&&!['written','riskAction'].includes(kind)?'자동 피드백':'';
  const feedback=advice?feedbackParagraphs(advice):'<p>이 항목은 관리자 확인이 필요합니다.</p>';
  return `<div class="lesson-feedback-flow">${lessonStage('발견한 내용',1,original,{meta})}
    ${lessonStage('어떻게 대응할까요',2,feedback+(editable?feedbackEditButton(record,kind):''),{guidance:true,meta:origin})}</div>
    ${revisionMarkup(item.revision)}`;
}
function renderFeedbackCheck(host,item){
  const readOnly=config.admin||!!inspectedTeacher;
  if(readOnly&&!item.checkOnly){host.replaceChildren();return;}
  host.innerHTML=readOnly
    ? `<span class="lesson-status ${item.done?'done':'pending'}">${feedbackState(item)}</span>`
    : `<label class="lesson-feedback-check"><input type="checkbox" data-feedback-check ${(item.checkOnly?item.done:item.acknowledged)?'checked':''}> ${item.checkOnly?'수업 중 공백 확인':'피드백 확인'}</label>`;
}

async function saveWorkStatus(id,status){
  const response=await post('/api/lesson-task',{id,status});
  (board.taskDone??={})[id]=response.value;
  render();
}

function studentExamSchedule(row){
  const id=String(row.studentId||'').trim().toLowerCase();
  const exams=id?(board.examSchedules||[]).filter(exam=>String(exam.studentId||'').trim().toLowerCase()===id
    &&/^\d{4}-\d{2}-\d{2}$/.test(exam.start||'')&&(exam.end||exam.start)>=rosterDate):[];
  return exams.length?`<section class="student-activity"><h3>학교 시험 일정</h3><ul>${exams.map(exam=>`<li><strong>${esc(exam.title||'학교 시험')}</strong> · ${esc(exam.start)}${exam.end&&exam.end!==exam.start?' ~ '+esc(exam.end):''}</li>`).join('')}</ul></section>`:'';
}
function riskFeedbackKey(item){
  return JSON.stringify([item.risk.id,'risk']);
}
function renderLessonStudent(){
  const row=rosterSelection.find(student=>student.key===lessonStudentKey&&student.scheduledStart===lessonStudentStart);
  const upload=$('#lesson-capture-host'), action=$('#lesson-action-step'), extras=$('#lesson-student-extras');
  const riskReply=$('#lesson-risk-reply'), gapCheck=$('#lesson-gap-check');
  if(!row){
    $('#lesson-student-copy').innerHTML='<p class="lesson-empty">'+(ownStudentView()&&!teacherContext()?'담당 명단 연결이 필요합니다.':'시간대에 수업 예정 학생이 없습니다.')+'</p>';
    upload.hidden=true;
    action.hidden=true;
    extras.replaceChildren();
    return;
  }
  const items=row.feedbackItems, risks=row.riskCases||[];
  let selected=items.find(item=>feedbackKey(item)===lessonFeedbackKey);
  let selectedRisk=risks.find(item=>riskFeedbackKey(item)===lessonFeedbackKey);
  if(!selected&&!selectedRisk){
    selectedRisk=risks.find(item=>!item.approved);
    if(!selectedRisk)selected=items.find(needsFeedbackCheck)||items.find(item=>!item.done)||items[0];
    if(!selected&&!selectedRisk)selectedRisk=risks[0];
  }
  lessonFeedbackKey=selectedRisk?riskFeedbackKey(selectedRisk):selected?feedbackKey(selected):'';
  const options=[
    ...risks.map(item=>`<button class="lesson-feedback-option risk-option" type="button" data-pick-risk="${esc(item.risk.id)}" aria-pressed="${item===selectedRisk}">
      <strong>이탈 위험</strong><time datetime="${esc(item.risk.date)}">${esc(item.risk.date?.slice(5))}</time><span class="lesson-status ${item.approved?'done':'risk-pending'}">${riskStatus(item)}</span>
    </button>`),
    ...items.map((item,index)=>`<button class="lesson-feedback-option" type="button" data-lesson-feedback="${index}" aria-pressed="${item===selected}">
      <strong>${kindNames[item.kind]}</strong><time datetime="${esc(item.record.date)}">${esc(item.record.date.slice(5))}</time><span class="lesson-status ${item.done?'done':'pending'}">${feedbackState(item)}</span>
    </button>`),
  ];
  const context=[['학생 특징',row.trait],['학생 요청',row.request]]
    .filter(([label,value])=>value&&value!=='-'&&!(label==='학생 요청'&&selected?.kind==='request'&&value===selected.text));
  const note=rosterNote(row);
  const details=selectedRisk?`<div class="lesson-feedback-flow">
    ${lessonStage('위험 판단 사유',1,riskEvidenceMarkup(selectedRisk),{meta:esc(selectedRisk.risk.date||'')})}
    ${lessonStage('어떻게 대응할까요',2,riskNextMarkup(selectedRisk),{guidance:true,meta:riskGuidanceLabel(selectedRisk)})}</div>${revisionMarkup(selectedRisk.revision)}`:
    selected?lessonFeedbackOverview(selected):'<p class="lesson-empty">이 학생에게 등록된 피드백이 없습니다.</p>';
  $('#lesson-student-copy').innerHTML=`
    <div class="lesson-student-heading"><div><h2>${esc(row.student)}</h2><p>${esc([row.teacher,row.grade,row.scheduledStart+' 시작'].filter(Boolean).join(' · '))}</p></div>
      <div class="lesson-detail-actions">${lessonStatus(row,{showEmpty:!risks.length})}
        ${config.sheetMode&&row.studentId&&(config.admin||ownStudentView())?'<button type="button" class="button" data-write-feedback>피드백 작성</button>':''}</div></div>
    ${options.length>1?`<div class="lesson-feedback-options" aria-label="피드백 선택">${options.join('')}</div>`:''}${details}
    ${selected?'<div id="lesson-feedback-control"></div>':''}`;
  extras.innerHTML=`
    ${context.length?`<div class="lesson-student-context">${context.map(([label,value])=>`<p><strong>${label}</strong> ${esc(value)}</p>`).join('')}</div>`:''}
    ${studentExamSchedule(row)}
    ${note?`<details class="lesson-context"><summary>기존 수업 메모</summary><p>${esc(note)}</p></details>`:''}`;
  action.hidden=!selected&&!selectedRisk;
  upload.hidden=true;
  gapCheck.replaceChildren();
  riskReply.replaceChildren();
  const instruction=$('#lesson-action-instruction'), heading=$('#lesson-action-heading');
  if(selectedRisk){
    heading.textContent='실제로 한 대응';
    instruction.textContent=selectedRisk.approved?'관리자가 대응 기록과 캡처를 승인했습니다.':
      selectedRisk.record?'대응을 보여주는 캡처를 올려 주세요. 등록되면 관리자에게 승인 대기로 표시됩니다.':
      '학생과 확인한 내용과 실제로 한 조치를 적어 주세요. 기록을 저장하면 바로 아래에서 캡처를 올릴 수 있습니다.';
    riskReply.innerHTML=teacherRiskForm(selectedRisk,{inline:true})+
      (config.admin?`<button type="button" class="button" data-open-risk="${esc(selectedRisk.risk.id)}">관리자 대응·승인 열기</button>`:'');
    if(selectedRisk.record&&(selectedRisk.proof.length||(!config.admin&&ownStudentView()))){
      upload.hidden=false;
      if(!$('#capture-dialog').open)bindCapture(selectedRisk.record,upload,'riskAction',{readOnly:config.admin||selectedRisk.approved});
    }
    return;
  }
  if(!selected)return;
  heading.textContent=selected.checkOnly?'확인 기록':'대응 기록 및 캡처';
  instruction.textContent=selected.checkOnly?
    '수업 중 공백에 대한 확인이 끝났으면 체크해 주세요.':
    '조치한 내용과 학생의 반응을 남기고, 대응을 확인할 수 있는 캡처를 올려 주세요.';
  renderFeedbackCheck(selected.checkOnly?gapCheck:$('#lesson-feedback-control'),selected);
  upload.hidden=selected.checkOnly;
  if(!selected.checkOnly&&!$('#capture-dialog').open)bindCapture(selected.record,upload,selected.kind,{readOnly:!!inspectedTeacher});
}

let writtenStudent, editedFeedback, activeRiskId='',returnRiskOnCaptureClose='';
const riskStatus=item=>item.approved?'승인 완료':item.revision?'보완 요청':item.proof.length?'승인 대기':
  item.reply?'캡처 필요':item.guidance?.text||logic.defaultRiskAdvice(item.risk)?'대응 기록 필요':'대응 피드백 필요';
const activeRiskSignals=logic.activeRiskSignals;
const usefulRiskReason=text=>text&&!/기존\s*채점.*대조/.test(text)?text:'';
function riskCaseReason(item){
  return usefulRiskReason(item.guidance?.reason)||activeRiskSignals(item.risk).map(signal=>signal.label).join(' · ')||
    usefulRiskReason(item.risk.reason)||'판단 사유 미등록';
}
function riskEvidenceMarkup(item){
  const {risk}=item,signals=activeRiskSignals(risk),clips=risk.evidence?.clips||[];
  const judgment=usefulRiskReason(item.guidance?.reason);
  return `${risk.evidence?.interval?`<p class="evidence-session">첫 정규 수업 ${esc(risk.evidence.interval)}</p>`:''}
    ${judgment?`<p class="risk-judgment"><strong>관리자 판단</strong> ${esc(judgment)}</p>`:''}
    ${signals.length?`<ul class="risk-evidence-list">${signals.map(signal=>`<li><strong>${esc(signal.label)}</strong>
      ${signal.note?`<figure class="evidence-quote"><figcaption>평가 원문</figcaption><blockquote>${esc(signal.note)}</blockquote></figure>`:''}</li>`).join('')}</ul>`:
      `<p>${esc(riskCaseReason(item))}</p>`}
    ${clips.map(observationMarkup).join('')}
    ${sourceLink(risk.source,'이탈 위험 평가 원본 열기')}`;
}
function riskNextMarkup(item){
  const text=item.guidance?.text||logic.defaultRiskAdvice(item.risk);
  return text?feedbackParagraphs(text):'<p>이 항목은 관리자 확인이 필요합니다.</p>';
}
function riskGuidanceLabel(item){
  return item.guidance?.text?'관리자 수정':logic.defaultRiskAdvice(item.risk)?'자동 피드백':'';
}
document.addEventListener('click',event=>{
  const risk=event.target.closest('[data-risk-pending]');
  if(risk){openRiskWork(risk.dataset.riskPending);return;}
  const target=event.target.closest('[data-edit-feedback]');
  if(!target||!config?.admin)return;
  const record=board.rows.find(row=>row.id===target.dataset.editFeedback),kind=target.dataset.editKind;
  if(!record||!logic.kinds(record).includes(kind))return;
  editedFeedback={record,kind};
  $('#feedback-guidance-student').textContent=[record.student,kindNames[kind],record.date].join(' · ');
  $('#feedback-guidance-context').innerHTML=lessonFeedbackOverview({record,kind,text:logic.feedbackText(record,kind)},{editable:false});
  const form=$('#feedback-guidance-form');
  form.elements.text.value=logic.feedbackAdvice(board,record,kind);
  form.querySelector('[value="reset"]').hidden=!board.feedbackGuidance?.[logic.actionKey(record.id,kind)]?.text;
  $('#feedback-guidance-status').textContent='';
  $('#feedback-guidance-dialog').showModal();
});
$('#feedback-guidance-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!editedFeedback||!config.admin)return;
  const {record,kind}=editedFeedback, form=event.currentTarget;
  const buttons=[...form.querySelectorAll('button')];
  buttons.forEach(button=>button.disabled=true);
  try{
    const {value}=await post('/api/feedback-guidance',{id:record.id,kind,text:form.elements.text.value,reset:event.submitter?.value==='reset'});
    (board.feedbackGuidance??={})[logic.actionKey(record.id,kind)]=value;
    $('#feedback-guidance-dialog').close();
    render();
    if($('#capture-dialog').open)
      $('#capture-review-copy').innerHTML=lessonFeedbackOverview({record,kind,text:logic.feedbackText(record,kind)});
    toast('피드백을 저장했습니다.');
  }catch(error){$('#feedback-guidance-status').textContent=error.message;}
  finally{buttons.forEach(button=>button.disabled=false);}
});
function teacherRiskForm(item,{inline=false}={}){
  const owns=!config.admin&&ownStudentView()&&config.sheetMode;
  if(!owns||item.approved)return item.reply?`<p>${esc(item.reply.text)}</p>`:'';
  return `<form class="risk-work-form" data-risk-form="reply" data-risk-id="${esc(item.risk.id)}">
    <label class="field">실제로 진행한 대응<textarea name="text" aria-label="실제로 진행한 대응" maxlength="2000" rows="3" required placeholder="학생에게 무엇을 확인했고, 어떤 조치를 했는지 적어 주세요.">${esc(item.reply?.text||'')}</textarea></label>
    <div class="risk-form-actions"><span role="status" data-risk-status></span><button type="submit" class="button${item.reply?'':' primary'}">${item.reply?'대응 기록 수정':inline?'대응 기록 저장':'대응 기록 제출'}</button></div>
    </form>`;
}
function lessonRiskNotice(row){
  if(!row.riskCases?.length)return '';
  return `<section class="lesson-risk-notice" aria-label="이탈 위험 대응">
    ${row.riskCases.map(item=>`<article><strong${item.approved?' data-approved':''}>이탈 위험 · ${riskStatus(item)}</strong><p>${esc(riskCaseReason(item))}</p>
      ${riskNextMarkup(item)}
      ${config.sheetMode?`<button type="button" class="button" data-open-risk="${esc(item.risk.id)}">대응 기록 보기</button>`:''}</article>`).join('')}
  </section>`;
}
function openWrittenFeedback(row){
  writtenStudent=row;
  $('#written-feedback-student').textContent=row.student+' · '+row.teacher;
  $('#written-feedback-status').textContent='';
  $('#written-feedback-form').reset();
  $('#written-feedback-dialog').showModal();
}
$('#written-feedback-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!writtenStudent)return;
  const form=event.currentTarget,button=form.querySelector('[type="submit"]');
  button.disabled=true;
  try{
    const {value}=await post('/api/written-feedback',{studentId:writtenStudent.studentId,teacher:writtenStudent.teacher,finding:form.elements.finding.value,text:form.elements.text.value});
    board.rows.push(value);
    $('#written-feedback-dialog').close();
    lessonFeedbackKey=JSON.stringify([value.id,'written']);
    render();
    toast('학생에게 피드백을 등록했습니다.');
  }catch(error){$('#written-feedback-status').textContent=error.message;}
  finally{button.disabled=false;}
});

function renderAdminRisk(){
  const cases=logic.rosterForDate(board,todayInKorea()).flatMap(row=>row.riskHistory||[]);
  const teacher=$('#admin-risk-teacher'), prior=teacher.value;
  const names=[...new Set(cases.map(item=>item.risk.teacher))].sort((a,b)=>a.localeCompare(b,'ko'));
  teacher.innerHTML='<option value="">전체 선생님</option>'+names.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
  teacher.value=names.includes(prior)?prior:'';
  const filter=$('#admin-risk-filter').value;
  const scoped=cases.filter(item=>!teacher.value||item.risk.teacher===teacher.value);
  const awaiting=scoped.filter(item=>!item.approved&&item.proof.length).length;
  const rows=scoped.filter(item=>filter==='all'||filter==='done'&&item.approved||filter==='open'&&!item.approved||filter==='review'&&!item.approved&&item.proof.length)
    .sort((a,b)=>Number(b.proof.length>0&&!b.approved)-Number(a.proof.length>0&&!a.approved)||(b.risk.date||'').localeCompare(a.risk.date||''));
  $('#admin-risk-count').textContent=`미완료 ${scoped.filter(item=>!item.approved).length}건 · 승인 대기 ${awaiting}건`;
  $('#admin-risk-rows').innerHTML=rows.map(item=>`<article class="admin-risk-row">
    <div><strong>${esc(item.risk.student)}</strong><small>${esc(item.risk.teacher)} · ${esc(item.risk.date||'')}</small></div>
    <div class="admin-risk-evidence-summary"><strong>${esc(riskCaseReason(item))}</strong>
      <p>${esc((activeRiskSignals(item.risk).find(signal=>signal.note)?.note||item.risk.evidence?.clips?.[0]?.detail||'').slice(0,180))}</p></div><span class="lesson-status ${item.approved?'done':'pending'}">${riskStatus(item)}</span>
    <button type="button" class="button" data-open-risk="${esc(item.risk.id)}">대응 기록 보기</button>
  </article>`).join('')||'<p class="lesson-empty">조건에 맞는 이탈 위험 대응 기록이 없습니다.</p>';
}

function openRiskWork(id){
  const risk=(board.risk||[]).find(row=>row.id===id&&logic.risky(row));
  if(!risk)return;
  activeRiskId=id;
  const item=logic.riskCase(board,risk);
  const writeTeacher=!config.admin&&ownStudentView();
  const admin=!!config.admin;
  const body=$('#risk-work-body');
  $('#risk-work-meta').textContent=[risk.student,risk.teacher,risk.date,riskStatus(item)].filter(Boolean).join(' · ');
  const latestProof=item.proof[0];
  const defaultReason=usefulRiskReason(item.guidance?.reason)||activeRiskSignals(risk)
    .map(signal=>[signal.label,signal.note].filter(Boolean).join(' · ')).join('\n')||usefulRiskReason(risk.reason);
  body.innerHTML=`<div class="${admin?'risk-admin-layout':'lesson-feedback-flow'}">
    <section class="lesson-feedback-step"><h3>위험 판단 사유 및 원본 근거</h3>${riskEvidenceMarkup(item)}</section>
    <section class="lesson-feedback-step lesson-feedback-guidance"><header><h3>어떻게 대응할까요</h3><span class="lesson-feedback-origin">${riskGuidanceLabel(item)}</span></header>${riskNextMarkup(item)}
    ${admin?`<details class="lesson-context"><summary>피드백 수정</summary><form class="risk-work-form risk-admin-form" data-risk-form="guide">
      <label class="field">판단 사유<textarea name="reason" aria-label="판단 사유" maxlength="2000" rows="2" required>${esc(defaultReason)}</textarea></label>
      <label class="field">선생님이 할 일<textarea name="text" aria-label="선생님이 할 일" maxlength="2000" rows="5" required>${esc(item.guidance?.text||logic.defaultRiskAdvice(risk))}</textarea></label>
      <button type="submit" class="button primary">피드백 저장</button>
    </form></details>`:''}</section>
    </div>
    ${revisionMarkup(item.revision)}
    <section class="lesson-feedback-step"><h3>선생님 대응 기록</h3>
      ${item.reply?`<p>${esc(item.reply.text)}</p>`:'<p>아직 제출된 대응 기록이 없습니다.</p>'}
      ${item.previousReply?`<details><summary>이전 피드백에 대한 대응 기록</summary><p>${esc(item.previousReply.text)}</p></details>`:''}
      ${writeTeacher&&!item.approved?teacherRiskForm(item):''}
    </section>
    ${item.record?`<section class="lesson-feedback-step"><h3>대응 캡처</h3>
      ${writeTeacher&&!item.approved?`<button class="button primary risk-upload-button" type="button" data-risk-capture>${latestProof?'캡처 보기 · 추가':'대응 캡처 올리기'}</button>`:''}
      ${latestProof?`<p id="risk-image-state" role="status">캡처를 불러오는 중입니다…</p><img id="risk-proof-image" alt="이탈 위험 대응 캡처" hidden>`:admin?'<p>선생님이 대응 캡처를 올리면 승인할 수 있습니다.</p>':''}
      ${admin&&latestProof?`<details class="lesson-context"><summary>보완 요청</summary><form class="risk-work-form" data-risk-form="revise" data-proof="${esc(latestProof.id)}"><label class="field">보완할 내용<textarea name="note" maxlength="500" rows="2"></textarea></label><button type="submit" class="button" disabled>보완 요청 보내기</button></form></details>`:''}
      ${admin&&latestProof&&!item.approved?`<form class="risk-work-form risk-approval" data-risk-form="approve" data-proof="${esc(latestProof.id)}"><label><input type="checkbox" required> 대응 기록과 캡처를 확인했습니다</label><button type="submit" class="button primary" disabled>대응 승인</button></form>`:''}
    </section>`:''}<p id="risk-work-status" role="status"></p>`;
  if(latestProof){
    const image=$('#risk-proof-image'), status=$('#risk-image-state');
    void captureSource(latestProof).then(source=>{
      if(!image.isConnected)return;
      image.onload=()=>{
        image.hidden=false;status.hidden=true;
        body.querySelector('[data-risk-form="approve"] button')?.removeAttribute('disabled');
        body.querySelector('[data-risk-form="revise"] button')?.removeAttribute('disabled');
      };
      image.onerror=()=>{status.textContent='캡처 이미지를 표시할 수 없습니다.';};
      image.src=source;
    }).catch(error=>{if(image.isConnected)status.textContent=error.message;});
  }
  if(!$('#risk-work-dialog').open)$('#risk-work-dialog').showModal();
}

for(const id of ['#admin-risk-teacher','#admin-risk-filter'])$(id).addEventListener('change',renderAdminRisk);
$('#admin-risk-rows').addEventListener('click',event=>{
  const button=event.target.closest('[data-open-risk]');
  if(button)openRiskWork(button.dataset.openRisk);
});
$('#risk-work-body').addEventListener('click',event=>{
  if(!event.target.closest('[data-risk-capture]'))return;
  const risk=board.risk.find(row=>row.id===activeRiskId);
  const item=risk&&logic.riskCase(board,risk);
  if(!item?.record)return;
  returnRiskOnCaptureClose=risk.id;
  $('#risk-work-dialog').close();
  openCapture(item.record.id);
});
async function submitRiskForm(event){
  const form=event.target;
  if(!form.matches('[data-risk-form]'))return;
  event.preventDefault();
  const id=form.dataset.riskId||activeRiskId,risk=board.risk.find(row=>row.id===id);
  if(!risk)return;
  const item=logic.riskCase(board,risk),action=form.dataset.riskForm,button=form.querySelector('button');
  button.disabled=true;
  try{
    if(action==='revise'){
      const {value}=await post('/api/capture-review',{id:form.dataset.proof,status:'revise',note:form.elements.note.value});
      (board.captureReviews??={})[form.dataset.proof]=value;
      render();
      openRiskWork(id);
      toast('담당 선생님의 남은 일에 보완 요청을 추가했습니다.');
      return;
    }
    const {value}=await post('/api/risk-action',{id,action,reason:form.elements.reason?.value,text:form.elements.text?.value,
      guidanceId:item.guidance?.id||'',replyId:item.reply?.id,proofId:form.dataset.proof});
    if(action==='guide')(board.riskGuidance??={})[id]=value;
    if(action==='reply'){
      (board.riskReplies??={})[id]=value;
      const evidence=board.riskEvidence??=[];
      if(!evidence.some(record=>record.id===value.record.id))evidence.push(value.record);
    }
    if(action==='approve')(board.riskApprovals??={})[item.reply.id]=value;
    render();
    if($('#risk-work-dialog').open&&activeRiskId===id)openRiskWork(id);
    toast(action==='approve'?'이탈 위험 대응을 승인했습니다.':action==='reply'?'대응 기록을 저장했습니다. 캡처를 추가할 수 있습니다.':'대응 피드백을 저장했습니다.');
  }catch(error){
    const status=form.querySelector('[data-risk-status]')||$('#risk-work-status');
    if(status)status.textContent=error.message;
    button.disabled=false;
  }
}

$('#risk-work-body').addEventListener('submit',submitRiskForm);
$('#lesson-risk-reply').addEventListener('submit',submitRiskForm);

function lessonAccessExpiry(end,today){
  const left=logic.expiryDays(end,today);
  if(left===null)return '';
  const label=left<0?'종료':left===0?'오늘 종료':'D-'+left;
  return `<small class="lesson-access-expiry" data-days-left="${left}">권한종료 ${esc(end)} · ${label}</small>`;
}

let renewalMode='upcoming',renewalSelection='',renewalTeacher='',renewalVisible=[];
const renewalDate=date=>date.slice(5).replace('-','.');
const renewalCountdown=days=>days===0?'D-day':days>0?'D-'+days:'D+'+Math.abs(days);

function renewalPrompt(stage){
  return `<ul class="renewal-tasks">${stage.tasks.map(task=>`<li>${esc(task)}</li>`).join('')}</ul>`;
}

function renewalAuditMarkup(record,kind){
  const stage=logic.renewalStages.find(item=>item.kind===kind);
  return stage?`<section class="lesson-feedback-step"><h3>${stage.title} · ${stage.recipient}</h3>
    <p>소통 예정일 ${esc(logic.renewalTarget(record.dueDate||record.end,stage.days))}</p>${renewalPrompt(stage)}</section>`:'';
}

function renderRenewal(){
  const today=todayInKorea(), own=teacherContext();
  const all=logic.renewalEntries(board,today).filter(row=>config.admin&&!inspectedTeacher||own&&row.teacher===own);
  const select=$('#renewal-teacher');
  const teachers=[...new Set(all.map(row=>row.teacher))].sort((a,b)=>a.localeCompare(b,'ko'));
  if(!teachers.includes(renewalTeacher))renewalTeacher='';
  $('#renewal-teacher-field').hidden=!config.admin||!!inspectedTeacher;
  select.innerHTML='<option value="">전체 선생님</option>'+teachers.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
  select.value=renewalTeacher;
  const query=$('#renewal-search').value.trim().normalize('NFC').toLocaleLowerCase('ko');
  const matches=all.filter(row=>(!renewalTeacher||row.teacher===renewalTeacher)&&
    row.student.normalize('NFC').toLocaleLowerCase('ko').includes(query));
  const upcoming=matches.filter(row=>row.daysLeft>=0);
  const unpaid=matches.filter(row=>row.outstanding).sort((a,b)=>Math.abs(a.daysLeft)-Math.abs(b.daysLeft)||a.end.localeCompare(b.end));
  $('#renewal-upcoming-count').textContent=upcoming.length+'명';
  $('#renewal-debt-count').textContent=board.renewalCrmAt?unpaid.length+'명':'—';
  $('#renewal-list-title').textContent=renewalMode==='outstanding'?'CRM 미수 학생':'도래자 명단';
  $('#renewal-board').querySelectorAll('[data-renewal-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.renewalMode===renewalMode)));
  const source=$('#renewal-source');
  source.hidden=renewalMode!=='outstanding';
  source.textContent=board.renewalCrmAt?'CRM 확인 '+captureTime(board.renewalCrmAt):'CRM 미수 자료 연결이 필요합니다.';
  renewalVisible=renewalMode==='outstanding'?unpaid:upcoming;
  const chosen=renewalVisible.find(row=>row.id===renewalSelection)||renewalVisible[0];
  renewalSelection=chosen?.id||'';
  $('#renewal-list').innerHTML=renewalVisible.length?renewalVisible.map((row,index)=>`
    <button type="button" class="renewal-row" data-renewal-row="${index}" aria-pressed="${row.id===renewalSelection}">
      <span><strong>${esc(row.student)}</strong><small>${esc(row.teacher)}${row.grade?' · '+esc(row.grade):''}</small></span>
      <span><strong><time datetime="${row.dueDate}">${renewalDate(row.dueDate)}</time></strong><small class="renewal-countdown" data-close="${row.daysLeft<=3}">${renewalCountdown(row.daysLeft)}</small></span>
      <span><small class="renewal-prediction" data-prediction="${esc(row.prediction)}">${logic.renewalPredictions[row.prediction]||'미설정'}</small>
      ${row.outstanding?'<small class="renewal-debt">미수</small>':''}</span>
    </button>`).join(''):
    `<p class="lesson-empty">${renewalMode==='outstanding'&&!board.renewalCrmAt?'CRM에서 확인한 미수 건이 여기에 표시됩니다.':'조건에 맞는 학생이 없습니다.'}</p>`;
  renderRenewalDetail(chosen,today);
}

function renderRenewalDetail(row,today){
  const detail=$('#renewal-detail');
  if(!row){detail.innerHTML='<p class="lesson-empty">학생을 선택하면 소통 일정과 캡처가 표시됩니다.</p>';return;}
  const canEdit=config.sheetMode&&!inspectedTeacher;
  const {valid,revised}=logic.reviewedCaptures(board.captures,board.captureReviews);
  const current=logic.renewalStages.findLast(stage=>logic.renewalTarget(row.dueDate,stage.days)<=today);
  detail.innerHTML=`<div class="renewal-heading">
    <div><h2>${esc(row.student)} ${row.outstanding?'<small class="renewal-debt">CRM 미수</small>':''}</h2>
    <p>${esc(row.teacher)} · 도래일 <time datetime="${row.dueDate}">${row.dueDate}</time>${row.end!==row.dueDate?' · 권한종료 '+row.end:''} · ${renewalCountdown(row.daysLeft)}</p></div>
    <label class="field">연장예측 <select id="renewal-prediction" ${canEdit?'':'disabled'}><option value="" disabled ${row.prediction?'':'selected'}>상태 선택</option>
    ${Object.entries(logic.renewalPredictions).map(([key,label])=>`<option value="${key}" ${row.prediction===key?'selected':''}>${label}</option>`).join('')}</select></label>
  </div>
  <div class="renewal-stages">${logic.renewalStages.map(stage=>{
    const date=logic.renewalTarget(row.dueDate,stage.days), key=logic.actionKey(row.id,stage.kind);
    const done=valid.some(capture=>capture.record===row.id&&capture.kind===stage.kind);
    const hasCapture=board.captures.some(capture=>capture.record===row.id&&capture.kind===stage.kind);
    const returned=!done&&revised.get(key);
    const status=done?'캡처 등록':returned?'보완 요청':date<today?'소통 기한 지남':date===today?'오늘 소통':'예정';
    return `<article class="lesson-feedback-step renewal-stage${current===stage&&!done?' renewal-current':''}">
      <header><div><h3>${stage.title}</h3><p><time datetime="${date}">${date}</time> · ${stage.recipient}</p></div>
        <strong class="renewal-stage-state" data-state="${done?'done':returned||date<=today?'due':'future'}">${status}</strong></header>
      ${renewalPrompt(stage)}
      ${returned?revisionMarkup(board.captureReviews[returned.id]):''}
      ${canEdit||hasCapture?`<button type="button" class="button" data-renewal-capture="${stage.kind}">${hasCapture?'캡처 보기'+(canEdit?' · 추가':''):'캡처 올리기'}</button>`:''}
    </article>`;
  }).join('')}</div>`;
}

$('#renewal-board').addEventListener('click',event=>{
  const mode=event.target.closest('[data-renewal-mode]');
  const rowButton=event.target.closest('[data-renewal-row]');
  const upload=event.target.closest('[data-renewal-capture]');
  if(mode){renewalMode=mode.dataset.renewalMode;renderRenewal();return;}
  if(rowButton){
    renewalSelection=renewalVisible[Number(rowButton.dataset.renewalRow)].id;
    renderRenewal();
    $('#renewal-list [aria-pressed="true"]')?.focus({preventScroll:true});
    if(matchMedia('(max-width:760px)').matches)$('#renewal-detail').scrollIntoView({block:'start'});
    return;
  }
  if(!upload)return;
  const row=renewalVisible.find(item=>item.id===renewalSelection);
  if(!row)return;
  $('#capture-student').textContent=row.student+' · 도래일 '+row.dueDate;
  $('#capture-review-copy').innerHTML=renewalAuditMarkup(row,upload.dataset.renewalCapture);
  $('#capture-review-copy').hidden=false;
  bindCapture(row,$('#capture-dialog-body'),upload.dataset.renewalCapture,{readOnly:!config.sheetMode||!!inspectedTeacher});
  $('#capture-dialog').showModal();
});
$('#renewal-teacher').addEventListener('change',event=>{renewalTeacher=event.target.value;renderRenewal();});
$('#renewal-search').addEventListener('input',renderRenewal);
$('#renewal-detail').addEventListener('change',async event=>{
  if(event.target.id!=='renewal-prediction')return;
  const field=event.target,id=renewalSelection;
  field.disabled=true;
  try{
    const {value}=await post('/api/renewal-prediction',{id,status:field.value});
    (board.renewalPredictions??={})[id]=value;
    toast('연장예측을 저장했습니다.');
  }catch(error){toast(error.message);}
  if(view==='renewal')renderRenewal();
  if(renewalSelection===id)$('#renewal-prediction')?.focus({preventScroll:true});
});

function firstLessonContact(row,today){
  const left=logic.expiryDays(row.end,today);
  if(left===null||left<0||left>=15)return '';
  const person=String(row.studentId||'').trim().toLowerCase();
  const photoDate=Object.hasOwn(board.firstLessonContacts||{},person)?board.firstLessonContacts[person]:'';
  const done=photoDate&&(!row.start||photoDate>=row.start)&&photoDate<=today;
  return done
    ? `<small class="first-lesson-contact done">첫 수업 후 소통 완료</small>`
    : `<small class="first-lesson-contact due">첫 수업 후 소통 진행</small>`;
}

function renderLessonSplit(groups){
  const students=rosterSelection;
  const previous=students.find(row=>row.key===lessonStudentKey&&row.scheduledStart===lessonStudentStart);
  const selected=previous||students.find(row=>row.feedbackItems.some(item=>!item.done))||students[0];
  if(selected!==previous)lessonFeedbackKey='';
  lessonStudentKey=selected?.key||'';
  lessonStudentStart=selected?.scheduledStart||'';
  const confirmationIds=new Set(students.flatMap(row=>row.feedbackItems.filter(needsFeedbackCheck).map(item=>item.id)));
  $('#lesson-pending-count').textContent=confirmationIds.size?`확인 필요 ${confirmationIds.size}건`:'';
  let index=0;
  const today=todayInKorea();
  $('#lesson-student-list').innerHTML=groups.map(group=>`<section class="lesson-slot-group"><h3>${group.slot}<span>${group.students.length}명</span></h3>${group.students.map(row=>{
    const active=row===selected;
    const attendance=row.attendanceTime?'출석 '+row.attendanceTime:'';
    return `<button type="button" class="lesson-student-select" data-lesson-student="${index++}" aria-pressed="${active}"><span><strong>${esc(row.student)}</strong><small>${esc([row.scheduledStart,row.grade,attendance].filter(Boolean).join(' · '))}</small>${lessonAccessExpiry(row.end,today)}${firstLessonContact(row,today)}</span>${row.riskCases?.some(item=>!item.approved)?`<span class="lesson-status-group"><span class="lesson-status risk-pending">이탈 위험 대응</span>${lessonStatus(row)}</span>`:lessonStatus(row)}</button>`;
  }).join('')}</section>`).join('')||'<p class="lesson-empty">조건에 맞는 수업이 없습니다.</p>';
  renderLessonStudent();
}

let completedWorkVisible=false, workItems=[];
function renderMyWork(){
  const name=teacherContext();
  const hidden=!name;
  const panel=$('#my-work-panel');
  panel.hidden=hidden;
  if(hidden)return;
  const all=logic.remainingWork(board,{teacher:name,date:rosterDate,includeDone:true});
  workItems=all.filter(item=>item.done===completedWorkVisible);
  const count=all.filter(item=>!item.done).length;
  panel.innerHTML=`<header><h2>남은 일 ${count}건</h2><button type="button" id="work-history" class="button" aria-pressed="${completedWorkVisible}">${completedWorkVisible?'남은 일 보기':'처리 이력 보기'}</button></header>
    ${workItems.length?workItems.map((item,index)=>{
      const record=item.record&&board.rows.find(row=>row.id===item.record);
      const advice=record&&logic.feedbackAdvice(board,record,item.kind);
      const detail=item.revision?(item.revision.note||'기존 대응 캡처를 확인하고 보완해 주세요.'):(advice||item.detail||'');
      return `<article class="work-item"><div><strong>${esc(item.student)}</strong><small>${esc(item.date||'')}</small></div><div><strong>${esc(item.revision?'보완 요청':kindNames[item.kind]||item.title)}</strong><p>${esc(detail)}</p></div>
        ${item.riskId?`<button class="button" type="button" data-risk-pending="${esc(item.riskId)}">대응 기록 보기</button>`:
          item.record&&!item.checkOnly?`<button class="button" type="button" data-work-capture="${index}">${config.admin?'피드백 보기':item.done?'캡처 보기':item.revision?'캡처 다시 올리기':'캡처 올리기'}</button>`:
          !config.admin?`<button class="button" type="button" data-work-status="${index}">${item.done?'다시 열기':item.checkOnly?'확인함':'처리함'}</button>`:''}</article>`;
    }).join(''):`<p class="lesson-empty">${completedWorkVisible?'처리한 일이 없습니다.':'남은 일이 없습니다.'}</p>`}`;
}
$('#my-work-open').addEventListener('click',()=>{
  lessonConsoleRoute='';
  view='review';
  rosterDate=todayInKorea();
  completedWorkVisible=false;
  render();
  if(!$('#my-work-panel').hidden)$('#my-work-panel').scrollIntoView({block:'start'});
  void refreshLessonWork(true);
});
$('#my-work-panel').addEventListener('click',async event=>{
  if(event.target.id==='work-history'){
    completedWorkVisible=!completedWorkVisible;
    renderMyWork();
    $('#work-history')?.focus();
    return;
  }
  const capture=event.target.closest('[data-work-capture]');
  if(capture){
    const item=workItems[Number(capture.dataset.workCapture)], record=board.rows.find(row=>row.id===item?.record);
    if(!record)return;
    $('#capture-student').textContent=record.student+' · '+record.date;
    $('#capture-review-copy').innerHTML=lessonFeedbackOverview({record,kind:item.kind,text:item.detail,revision:item.revision});
    $('#capture-review-copy').hidden=false;
    bindCapture(record,$('#capture-dialog-body'),item.kind,{readOnly:item.done||config.admin});
    $('#capture-dialog').showModal();
    return;
  }
  const button=event.target.closest('[data-work-status]');
  if(!button)return;
  const item=workItems[Number(button.dataset.workStatus)];
  if(!item)return;
  button.disabled=true;
  try{
    await saveWorkStatus(item.id,item.done?'open':'done');
  }catch(error){toast(error.message);button.disabled=false;}
});

function renderLessonOther(groups){
  const review=view==='review';
  $('#my-work-panel').hidden=!review;
  if(review)renderMyWork();
  const header=$('#lesson-other-header');
  const rows=[...new Map(rosterSelection.map(row=>[row.key,row])).values()];
  const items=rows.flatMap(row=>row.feedbackItems);
  const saved=items.filter(item=>!item.checkOnly&&item.done).length;
  const checks=items.filter(item=>item.checkOnly);
  const checked=checks.filter(item=>item.done).length;
  const captureMissing=items.length-checks.length-saved;
  header.innerHTML=review
    ?`<h2>피드백 대응 기록</h2><p>수업일 기준 학생별 최근 피드백 ${items.length}건 · 캡처 등록 ${saved}건 · 캡처 미등록 ${captureMissing}건${checks.length?' · 확인 '+checked+'/'+checks.length+'건':''}</p>
      <label class="review-filter"><input type="checkbox" id="review-missing" ${reviewMissing?'checked':''}> 캡처 미등록만 보기</label>`
    :'<h2>학생 일정·피드 확인</h2><p>수업 전에 학생별 피드와 예약 상태를 LMS 일정에서 확인하세요.</p>';
  let index=0, displayed=0;
  const content=groups.map(group=>{
    const body=group.students.map(row=>{
      const position=index++;
      const relevant=review?row.feedbackItems.filter(item=>!reviewMissing||!item.checkOnly&&!item.done):[];
      if(review&&!relevant.length)return '';
      displayed++;
      const calendar=rosterCalendar(row);
      const detail=review?relevant.map(item=>`<div class="review-item"><span><strong>${esc(item.record.date.slice(5))} · ${kindNames[item.kind]}</strong><br>${esc(item.text)}</span><span class="lesson-status ${item.done?'done':'pending'}">${item.checkOnly?feedbackState(item):item.captures.length?'캡처 '+item.captures.length+'장':'미등록'}</span>${item.checkOnly?'':`<button class="button" type="button" data-review-student="${position}" data-review-feedback="${row.feedbackItems.indexOf(item)}" aria-label="${esc(row.student)} ${kindNames[item.kind]} 캡처 확인">확인</button>`}</div>`).join('')
        :[row.trait,row.request].filter(Boolean).map(value=>`<p>${esc(value)}</p>`).join('');
      const action=!review&&calendar?`<a class="button roster-lms" href="${calendar}" target="_blank" rel="noopener noreferrer">LMS 일정·피드 ↗</a>`:'';
      return `<article class="lesson-other-row${review?' review-row':''}"><div><strong>${esc(row.student)}</strong><small>${esc([row.scheduledStart,row.grade,row.teacher].filter(Boolean).join(' · '))}</small></div><div>${detail}${!review?studentExamSchedule(row):''}</div>${action}</article>`;
    }).join('');
    return body?`<section class="lesson-slot-group"><h3>${group.slot}</h3>${body}</section>`:'';
  }).join('');
  $('#lesson-other-list').innerHTML=displayed?content:`<p class="lesson-empty">${review?'조건에 맞는 피드백 대응 기록이 없습니다.':'조건에 맞는 수업 예정 학생이 없습니다.'}</p>`;
}

$('#lesson-workflow').addEventListener('click',event=>{
  const button=event.target.closest('[data-lesson-view]');
  if(!button)return;
  view=button.dataset.lessonView;
  lessonConsoleRoute=view==='prepare'?'feed':'';
  render();
  if(['review','renewal'].includes(view))void refreshLessonWork(true);
});
$('#lesson-student-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-lesson-student]');
  if(!button)return;
  const row=rosterSelection[Number(button.dataset.lessonStudent)];
  lessonStudentKey=row.key;
  lessonStudentStart=row.scheduledStart;
  lessonFeedbackKey='';
  $('#lesson-student-list').querySelectorAll('[data-lesson-student]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  renderLessonStudent();
  if(matchMedia('(max-width:760px)').matches)$('#lesson-student-detail').scrollIntoView({block:'start'});
});
$('#lesson-student-detail').addEventListener('change',async event=>{
  const check=event.target.closest('[data-feedback-check]');
  if(!check)return;
  const row=rosterSelection.find(student=>student.key===lessonStudentKey&&student.scheduledStart===lessonStudentStart);
  const item=row?.feedbackItems.find(item=>feedbackKey(item)===lessonFeedbackKey);
  if(!item)return;
  check.disabled=true;
  try{
    await saveWorkStatus(item.checkOnly?item.id:item.readId,check.checked?'done':'open');
    $('#lesson-student-detail [data-feedback-check]')?.focus({preventScroll:true});
  }catch(error){
    check.checked=item.checkOnly?item.done:item.acknowledged;
    check.disabled=false;
    toast(error.message);
  }
});
$('#lesson-risk-reply').addEventListener('click',event=>{
  const button=event.target.closest('[data-open-risk]');
  if(button)openRiskWork(button.dataset.openRisk);
});
$('#lesson-student-copy').addEventListener('click',event=>{
  const pick=event.target.closest('[data-pick-risk]');
  if(pick){
    lessonFeedbackKey=JSON.stringify([pick.dataset.pickRisk,'risk']);
    renderLessonStudent();
    $('#lesson-student-copy [data-pick-risk][aria-pressed="true"]')?.focus();
    return;
  }
  const write=event.target.closest('[data-write-feedback]');
  if(write){
    const row=rosterSelection.find(student=>student.key===lessonStudentKey&&student.scheduledStart===lessonStudentStart);
    if(row)openWrittenFeedback(row);
    return;
  }
  const risk=event.target.closest('[data-open-risk]');
  if(risk){openRiskWork(risk.dataset.openRisk);return;}
  const button=event.target.closest('[data-lesson-feedback]');
  if(!button)return;
  const row=rosterSelection.find(student=>student.key===lessonStudentKey&&student.scheduledStart===lessonStudentStart);
  if(!row)return;
  const index=Number(button.dataset.lessonFeedback);
  lessonFeedbackKey=feedbackKey(row.feedbackItems[index]);
  renderLessonStudent();
  $('#lesson-student-copy').querySelector(`[data-lesson-feedback="${index}"]`)?.focus();
});
$('#lesson-other-header').addEventListener('change',event=>{
  if(event.target.id!=='review-missing')return;
  reviewMissing=event.target.checked;
  renderRoster();
  $('#review-missing')?.focus();
});
$('#lesson-other-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-review-student]');
  if(!button)return;
  const row=rosterSelection[Number(button.dataset.reviewStudent)];
  const item=row?.feedbackItems[Number(button.dataset.reviewFeedback)];
  if(!item)return;
  $('#capture-student').textContent=row.student+' · '+row.scheduledStart+' 수업';
  $('#capture-review-copy').innerHTML=lessonFeedbackOverview(item);
  $('#capture-review-copy').hidden=false;
  bindCapture(item.record,$('#capture-dialog-body'),item.kind,{readOnly:true});
  $('#capture-dialog').showModal();
});

const rosterFullText=$('#roster-full-text');
let rosterFullTextTrigger,rosterTextTimer;

function hideRosterFullText(){
  clearTimeout(rosterTextTimer);
  rosterFullTextTrigger?.removeAttribute('aria-describedby');
  rosterFullTextTrigger=null;
  rosterFullText.hidden=true;
}

function showRosterFullText(button){
  clearTimeout(rosterTextTimer);
  if(button.scrollWidth<=button.clientWidth+1)return;
  rosterFullTextTrigger?.removeAttribute('aria-describedby');
  rosterFullTextTrigger=button;
  rosterFullText.textContent=button.textContent;
  rosterFullText.hidden=false;
  button.setAttribute('aria-describedby','roster-full-text');
  const target=button.getBoundingClientRect(), popup=rosterFullText.getBoundingClientRect();
  rosterFullText.style.left=Math.max(8,Math.min(target.left,innerWidth-popup.width-8))+'px';
  rosterFullText.style.top=Math.max(8,target.bottom+popup.height+15<=innerHeight?target.bottom+5:target.top-popup.height-5)+'px';
}

const rosterRows=$('#roster-rows');
for(const event of ['pointerover','focusin','click']){
  rosterRows.addEventListener(event,e=>{
    const button=e.target.closest('[data-roster-full-text]');
    if(button)showRosterFullText(button);
  });
}
rosterRows.addEventListener('pointerout',e=>{
  if(e.target===rosterFullTextTrigger&&e.relatedTarget!==rosterFullText&&document.activeElement!==rosterFullTextTrigger){
    rosterTextTimer=setTimeout(hideRosterFullText,130);
  }
});
rosterFullText.addEventListener('pointerenter',()=>clearTimeout(rosterTextTimer));
rosterFullText.addEventListener('pointerleave',()=>{
  if(document.activeElement!==rosterFullTextTrigger)hideRosterFullText();
});
rosterRows.addEventListener('focusout',e=>{if(e.target===rosterFullTextTrigger)hideRosterFullText();});
document.addEventListener('pointerdown',e=>{
  if(!rosterFullText.contains(e.target)&&e.target!==rosterFullTextTrigger)hideRosterFullText();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideRosterFullText();});
$('#roster-scroll').addEventListener('scroll',hideRosterFullText,{passive:true});
globalThis.addEventListener?.('resize',hideRosterFullText);

$('#roster-search').addEventListener('input',renderRoster);
$('#schedule-slots').addEventListener('click',event=>{
  const button=event.target.closest('[data-schedule-slot]');
  if(!button)return;
  scheduleSlot=button.dataset.scheduleSlot;
  renderRoster();
});
$('#roster-summary').addEventListener('click',event=>{
  const button=event.target.closest('[data-roster-filter]');
  if(!button)return;
  rosterFilter=button.dataset.rosterFilter;
  renderRoster();
});
$('#roster-date').addEventListener('change',event=>{
  if(event.target.value)rosterDate=event.target.value;
  scheduleSlot='';
  renderRoster();
});
$('#roster-previous').addEventListener('click',()=>shiftRosterDate(-1));
$('#roster-next').addEventListener('click',()=>shiftRosterDate(1));
$('#roster-today').addEventListener('click',()=>{rosterDate=todayInKorea();scheduleSlot='';renderRoster();});
$('#roster-rows').addEventListener('click',event=>{
  const button=event.target.closest('[data-roster-student]');
  if(button)openRosterDetail(rosterSelection[Number(button.dataset.rosterStudent)]);
});
$('#roster-detail-close').addEventListener('click',()=>$('#roster-detail').close());
$('#roster-detail-fields').addEventListener('click',event=>{
  const risk=event.target.closest('[data-open-risk]'), write=event.target.closest('[data-write-feedback]');
  if(!risk&&!write&&!event.target.closest('[data-roster-captures]'))return;
  $('#roster-detail').close();
  if(risk)openRiskWork(risk.dataset.openRisk);
  else if(write&&rosterDetailEntry)openWrittenFeedback(rosterDetailEntry);
  else if(rosterDetailEntry?.latest)openCapture(rosterDetailEntry.latest.id);
});
$('#roster-response-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const record=rosterDetailEntry?.risk?.id;
  if(!record)return;
  const input=$('#roster-response'),status=$('#roster-response-status'),button=event.submitter;
  button.disabled=input.disabled=true;
  status.textContent='저장 중…';
  try{
    clearTimeout(riskTimers.get(record));
    riskDrafts.set(record,input.value);
    await saveResponse(record);
    status.textContent='저장했습니다.';
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=input.disabled=false;}
});
$('#roster-note-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const record=rosterDetailEntry?.noteKey;
  if(!record)return;
  const editor=$('#roster-note'),status=$('#roster-note-status'),button=event.submitter;
  const text=editor.value;
  editor.disabled=button.disabled=true;
  status.textContent='저장 중…';
  try{
    await post('/api/notes',{record,text});
    board.notes[record]=text;
    if(view==='roster'||view==='schedule')renderRoster();
    if(rosterDetailEntry?.noteKey===record)status.textContent='저장했습니다.';
  }catch(error){if(rosterDetailEntry?.noteKey===record)status.textContent=error.message;}
  finally{editor.disabled=button.disabled=false;}
});
$('#roster-import-open').addEventListener('click',()=>{
  $('#roster-import-date').value=todayInKorea();
  $('#roster-import-status').textContent='';
  $('#roster-import').showModal();
});
$('#roster-import-close').addEventListener('click',()=>$('#roster-import').close());
$('#roster-import-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const input=$('#roster-file'),status=$('#roster-import-status'),button=event.submitter;
  const file=input.files[0];
  if(!file)return;
  button.disabled=true;
  status.textContent='명단 저장 중…';
  try{
    if(file.size>1024*1024)throw Error('1MB 이하의 CSV를 선택해 주세요.');
    const result=await post('/api/roster',{date:$('#roster-import-date').value,csv:await file.text()});
    board.roster=result.roster;
    if(view==='roster'||view==='schedule'){rosterFilter='all';scheduleSlot='';rosterTeacher='';$('#roster-search').value='';renderRoster();}
    input.value='';
    $('#roster-import').close();
    toast(`전체 학생 ${result.roster.students.length}명을 저장했습니다.`);
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
});

start();
