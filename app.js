'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let board={rows:[],dates:[],notes:{},captures:[],activeRows:[],risk:[]},teacher='',date='2026-12-08',view='schedule',config,activeRecord,pending,toastTimer;const drafts=new Map(),saveTimers=new Map();
const kindNames={pre:'개강 전 상담',first:'첫수업 소통',class:'수업점검',request:'학생 요청'};
async function api(path,options={}){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json','X-PT-Request':'1',...options.headers}});const d=await r.json();if(!r.ok)throw Error(d.error||'저장하지 못했습니다. 다시 시도해 주세요.');return d;}
const post=(path,data)=>api(path,{method:'POST',body:JSON.stringify(data)});
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3500);}
function preferences(){try{localStorage.setItem('pt-view',JSON.stringify({teacher,date}));}catch{}}
function setupControls(){const roster=board.roster?.students?.length?logic.rosterEntries(board):null;const names=[...new Set([...(roster||[]),...board.rows,...board.activeRows||[],...board.risk||[]].map(r=>r.teacher))].filter(Boolean);if(!names.includes(teacher))teacher=names[0]||'';const source=view==='risk'?board.risk||[]:view==='active'?board.activeRows||[]:board.rows;$('#teachers').innerHTML=names.map(t=>`<button type="button" data-teacher="${esc(t)}" class="${t===teacher?'selected':''}" aria-pressed="${t===teacher}">${esc(t)}<span>${(roster||source).filter(r=>r.teacher===t&&(roster||view==='risk'||r.date===date)).length}</span></button>`).join('');$('#date').innerHTML=board.dates.map(d=>`<option value="${d}" ${d===date?'selected':''}>${new Date(d+'T12:00:00').toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'})}</option>`).join('');$('#date').disabled=view==='risk';$('#date').hidden=view==='risk';$('#previous').hidden=view==='risk';$('#next').hidden=view==='risk';}
function timeMarkup(s){return /^\d/.test(s)?esc(s):'<small>'+esc(s.replace('학생 매칭 미확인','시간 미확인').replace('요일시간 미등록','시간 미등록'))+'</small>';}
function textCell(v,extra=''){return `<td class="${extra} ${!v||v==='-'?'dash':''}">${esc(v||'-')}</td>`;}
function autoHeight(el){el.style.height='28px';el.style.height=Math.min(76,Math.max(28,el.scrollHeight))+'px';}
const logic=PTBoard,sortState={roster:{key:'attendanceTime',direction:'asc'},student:{key:'time',direction:'asc'},risk:{key:'student',direction:'asc'},performance:{key:'missing',direction:'desc'}};let adminSection='overview',adminDate='';
const riskDrafts=new Map(),riskTimers=new Map();
function responseValue(r){return r?(riskDrafts.get(r.id)??board.riskResponses?.[r.id]??''):'';}
function responseCell(r){return r?`<td><textarea class="note response-note" data-response="${r.id}" maxlength="2000" rows="1" aria-label="${esc(r.student)} 이탈 선제대응" placeholder="대응 내용 입력">${esc(responseValue(r))}</textarea></td>`:'<td class="dash">-</td>';}
function studentValue(r,key){const risk=logic.riskFor(r,board.risk);if(key==='time'){const m=r.time?.match(/(\d{1,2}):(\d{2})/);return m?Number(m[1])*60+Number(m[2]):null;}if(key==='issues')return view==='active'?r.stage:r.issues?.join(', ');if(key==='note')return drafts.get(r.id)??board.notes[r.id]??'';if(key==='capture')return logic.missing(r,board.captures).length;if(key==='response')return responseValue(risk);return r[key];}
function riskValue(r,key){if(key==='response')return responseValue(r);if(key==='next')return r.next||r.reason;if(key.startsWith('signal'))return r.signals[Number(key.slice(-1))];return r[key];}
function sortableHeaders(id,type,keys){const t=document.getElementById(id);t.querySelectorAll('thead th').forEach((th,i)=>{const key=keys[i],state=sortState[type];if(!key)return;const label=th.dataset.label||th.textContent;th.dataset.label=label;th.setAttribute('aria-sort',key===state.key?(state.direction==='asc'?'ascending':'descending'):'none');th.innerHTML=`<button class="sort-heading" data-sort="${type}" data-key="${key}">${esc(label)} <span aria-hidden="true">${key===state.key?(state.direction==='asc'?'↑':'↓'):'↕'}</span></button>`;});}
function render(){if(view!=='admin'&&view!=='roster'&&view!=='schedule'){if(!board.dates.includes(date))date=board.dates.at(-1)||date;setupControls();}const admin=view==='admin',common=view==='risk',roster=view==='roster'||view==='schedule';$('#roster').hidden=!roster;$('#admin-panel').hidden=!admin;$('#board').hidden=admin||roster;$('#source-status').hidden=admin||roster;$('#view-tabs').hidden=admin;$('#teachers').hidden=admin||common;$('#teacher-label').hidden=admin||common;$('#teacher-workspace').classList.toggle('selected',!admin);$('#integration-open').classList.toggle('selected',admin);document.querySelector('main h1').textContent=admin?'관리자 대시보드':common?'전체 공유 · 이탈 위험신호':view==='schedule'?'수업 시간표':roster?'전체 학생':'학생 참고사항';if(admin){renderDashboard();return;}if(roster){document.querySelectorAll('[data-view]').forEach(button=>button.classList.toggle('selected',button.dataset.view===view));renderRoster();return;}const query=$('#search').value.trim();$('#student-table').hidden=common;$('#risk-table').hidden=!common;$('#teacher-name').textContent=common?'모든 선생님 공통 확인':teacher+' 선생님';const payment=board.sources?.payments;const freshness=payment?.retrievedAt?'결제 갱신 '+new Date(payment.retrievedAt).toLocaleString('ko-KR'):'결제내역은 기존 시트 저장본 · Redash 미연결';$('#source-status').textContent=common?'전체 선생님 공통 · 원본에 위험 신호가 있는 학생은 빨간 이름 · 미채점·판정 보류는 정상으로 간주하지 않습니다.':`${freshness} · 빨간 피드백 = 해당 항목의 수행 캡처 미등록`;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===view));if(common){const list=logic.sorted((board.risk||[]).filter(r=>!query||r.student.includes(query)||r.teacher.includes(query)),sortState.risk.key,sortState.risk.direction,riskValue);$('#risk-rows').innerHTML=list.map(r=>`<tr>${textCell(r.date||'-')}<td class="student ${logic.risky(r)?'danger-name':''}">${esc(r.student)}${logic.risky(r)?'<small class="risk-label">이탈 위험</small>':''}</td>${textCell(r.teacher)}${r.signals.map(v=>`<td class="${v==='위험 신호'?'risk-signal':'risk-note'}">${esc(v||'미채점')}</td>`).join('')}${responseCell(r)}${textCell(r.next||r.reason)}<td><a href="${esc(r.source)}" target="_blank" rel="noopener">시트 ↗</a></td></tr>`).join('');$('#count').textContent=list.length+'명 · 위험 '+list.filter(logic.risky).length+'명';$('#empty').hidden=list.length>0;$('#previous').disabled=true;$('#next').disabled=true;setupControls();sortableHeaders('risk-table','risk',['date','student','teacher','signal0','signal1','signal2','response','next','source']);document.querySelectorAll('.response-note').forEach(autoHeight);return;}
const source=view==='active'?board.activeRows||[]:board.rows;const list=logic.sorted(source.filter(r=>r.teacher===teacher&&r.date===date&&(!query||r.student.includes(query))&&(view!=='special'||[r.trait,r.request,r.pre,r.first].some(x=>x&&x!=='-')||board.notes[r.id])),sortState.student.key,sortState.student.direction,studentValue);$('#count').textContent=list.length+'명'+(view==='class'?' · 수업 참고 기록':view==='special'?' · 특이사항 기록':' · 관리진행 기록');const issueHeader=$('#student-table thead th:nth-child(7)');issueHeader.dataset.label=view==='active'?'관리 현황':'수업점검';$('#rows').innerHTML=list.map(r=>{const count=board.captures.filter(c=>c.record===r.id).length,missing=logic.missing(r,board.captures),required=logic.kinds(r),risk=logic.riskFor(r,board.risk);const feedback=(key,value)=>`<td class="${missing.includes(key)?'missing-feedback':''}">${esc(value||'-')}${missing.includes(key)?'<small class="missing-label">캡처 미등록</small>':''}</td>`;return `<tr><td class="time">${timeMarkup(r.time)}</td><td class="student ${logic.risky(risk)?'danger-name':''}">${esc(r.student)}${logic.risky(risk)?'<small class="risk-label">이탈 위험</small>':''}</td>${textCell(r.trait)}${feedback('request',r.request)}${feedback('pre',r.pre)}${feedback('first',r.first)}${view==='active'?'<td><span class="pill">관리진행</span></td>':feedback('class',r.issues?.join(', ')||'-')}<td><textarea class="note" data-note="${r.id}" aria-label="${esc(r.student)} 메모" placeholder="메모" rows="1" maxlength="2000">${esc(drafts.get(r.id)??board.notes[r.id]??'')}</textarea></td><td>${required.length?`<button class="capture-button ${missing.length?'missing-capture':'has'}" data-capture="${r.id}">${missing.length?'미등록 '+missing.length+'건':'등록 완료'}<small>${count?'캡처 '+count+'장':'＋ 캡처 올리기'}</small></button>`:'<span class="dash">-</span>'}</td>${responseCell(risk)}</tr>`;}).join('');$('#empty').hidden=list.length>0;document.querySelectorAll('.note').forEach(autoHeight);const i=board.dates.indexOf(date);$('#previous').disabled=i<=0;$('#next').disabled=i>=board.dates.length-1;setupControls();sortableHeaders('student-table','student',['time','student','trait','request','pre','first','issues','note','capture','response']);preferences();}
function renderDashboard(){document.querySelectorAll('[data-admin]').forEach(b=>b.classList.toggle('selected',b.dataset.admin===adminSection));for(const section of ['overview','data','keys'])$('#admin-'+section).hidden=adminSection!==section;if(adminSection==='data'){renderAdmin();return;}if(adminSection==='keys'){renderUserKey();return;}if(!board.dates.includes(adminDate))adminDate=date;$('#admin-date').innerHTML=board.dates.map(d=>`<option value="${d}" ${d===adminDate?'selected':''}>${esc(d)}</option>`).join('');const items=logic.metrics(board.rows.filter(r=>r.date===adminDate),board.captures);const all=items.reduce((m,r)=>({total:m.total+r.total,done:m.done+r.done,missing:m.missing+r.missing}),{total:0,done:0,missing:0});$('#performance-summary').innerHTML=[['전체 피드백',all.total+'건'],['캡처 등록',all.done+'건'],['미등록 · 빨간 항목',all.missing+'건','danger'],['수행률',all.total?Math.round(all.done/all.total*100)+'%':'-']].map(([label,value,c])=>`<article class="metric ${c||''}"><span>${label}</span><strong>${value}</strong></article>`).join('');$('#performance-rows').innerHTML=logic.sorted(items,sortState.performance.key,sortState.performance.direction).map(m=>`<tr>${textCell(m.teacher)}${textCell(m.students)}${textCell(m.total)}${textCell(m.done)}<td class="${m.missing?'missing-feedback':''}">${m.missing}건</td><td><b>${m.rate===null?'-':m.rate+'%'}</b><div class="rate-track"><i style="width:${m.rate||0}%"></i></div></td></tr>`).join('');sortableHeaders('performance-table','performance',['teacher','students','total','done','missing','rate']);}
function renderUserKey(){const s=integrationStatus[$('#user-key-kind').value]||{};$('#user-key-status').textContent=config.offline?'화면 확인용 · 실제 키를 입력하지 마세요. 로그인된 서버에서 저장할 수 있습니다.':s.hasUserKey?'User 키 저장됨 · 키는 다시 표시하지 않습니다.':s.configured?'User 키 미등록':'먼저 Redash 연결에서 기존 쿼리와 기본 키를 연결해 주세요.';$('#admin-user-key').disabled=!!config.offline;$('#save-user-key').disabled=!!config.offline||!s.configured;}
async function loadBoard(){const button=$('#refresh');button.disabled=true;try{board=await api('/api/board');if(!teacher)teacher=board.preferredTeacher||'';render();}catch(e){toast(e.message);}finally{button.disabled=false;}}
async function saveNote(id){const text=drafts.get(id);if(text===undefined)return;$('#save-status').textContent='메모 저장 중…';try{await post('/api/notes',{record:id,text});board.notes[id]=text;if(drafts.get(id)===text)drafts.delete(id);$('#save-status').textContent=drafts.size?'메모 저장 중…':'메모 저장됨';}catch(e){$('#save-status').textContent='저장 실패 · 입력 내용은 화면에 남아 있습니다.';toast(e.message);throw e;}}
function showCaptures(){const entries=board.captures.filter(c=>c.record===activeRecord.id);$('#captures').innerHTML=entries.length?entries.map(c=>`<article class="capture-item"><div><span>${esc(kindNames[c.kind])}</span><time>${esc(new Date(c.at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}))}</time></div><img loading="lazy" data-sheet-capture="${esc(c.id)}" alt="${esc(activeRecord.student)} 수행 캡처">${c.text?'<p>'+esc(c.text)+'</p>':''}</article>`).join(''):'<p class="quiet small">아직 올린 캡처가 없습니다.</p>';document.querySelectorAll('[data-sheet-capture]').forEach(async img=>{try{const url=await PTSheets.captureUrl(img.dataset.sheetCapture);if(img.isConnected)img.src=url;}catch(e){img.alt=e.message;}});}
function clearPending(){pending=null;$('#pending-image').hidden=true;$('#pending-image').removeAttribute('src');$('#capture-file').value='';$('#upload-state').textContent='';}
function openCapture(id){activeRecord=[...board.rows,...board.activeRows||[]].find(r=>r.id===id);$('#capture-student').textContent=activeRecord.student+' · '+activeRecord.date.slice(5).replace('-','/');const kinds=['pre','first','class','request'].filter(k=>k==='class'?activeRecord.issues.length:activeRecord[k]&&activeRecord[k]!=='-');$('#capture-kind').innerHTML=kinds.map(k=>`<option value="${k}">${kindNames[k]} · ${esc(k==='class'?activeRecord.issues.join(', '):activeRecord[k])}</option>`).join('');$('#capture-text').value='';$('#coda-link').href=activeRecord.coda;clearPending();showCaptures();$('#capture-dialog').showModal();}
async function selectFile(file){if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>6*1024*1024){toast('PNG·JPG·WEBP 이미지를 6MB 이하로 선택해 주세요.');return;}const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,1000/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/jpeg',.78);pending={data:data.split(',')[1],mime:'image/jpeg'};$('#pending-image').src=data;$('#pending-image').hidden=false;$('#upload-state').textContent='캡처 선택됨';}catch{toast('이미지를 읽을 수 없습니다. 다른 파일을 선택해 주세요.');}finally{URL.revokeObjectURL(url);}}
$('#rows').addEventListener('input',e=>{const id=e.target.dataset.note;if(!id)return;drafts.set(id,e.target.value);autoHeight(e.target);clearTimeout(saveTimers.get(id));saveTimers.set(id,setTimeout(()=>saveNote(id).catch(()=>{}),650));});
$('#rows').addEventListener('click',e=>{const b=e.target.closest('[data-capture]');if(b)openCapture(b.dataset.capture);});
$('#teachers').addEventListener('click',e=>{const b=e.target.closest('[data-teacher]');if(b){if(view==='roster'||view==='schedule'){rosterTeacher=b.dataset.teacher;scheduleSlot='';}else teacher=b.dataset.teacher;render();}});
$('#view-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b){if(b.dataset.view==='admin'){openAdmin();return;}view=b.dataset.view;render();}});
$('#date').addEventListener('change',()=>{date=$('#date').value;render();});$('#search').addEventListener('input',render);$('#previous').addEventListener('click',()=>{date=board.dates[board.dates.indexOf(date)-1]||date;render();});$('#next').addEventListener('click',()=>{date=board.dates[board.dates.indexOf(date)+1]||date;render();});$('#refresh').addEventListener('click',loadBoard);
$('#close-capture').addEventListener('click',()=>$('#capture-dialog').close());$('#capture-file').addEventListener('change',e=>selectFile(e.target.files[0]));
$('#capture-dialog').addEventListener('paste',e=>{const f=[...(e.clipboardData?.items||[])].find(x=>x.kind==='file'&&x.type.startsWith('image/'))?.getAsFile();if(f){e.preventDefault();selectFile(f);}});
$('#drop').addEventListener('dragover',e=>{e.preventDefault();$('#drop').classList.add('dragging');});$('#drop').addEventListener('dragleave',()=>$('#drop').classList.remove('dragging'));$('#drop').addEventListener('drop',e=>{e.preventDefault();$('#drop').classList.remove('dragging');selectFile(e.dataTransfer.files[0]);});
$('#capture-form').addEventListener('submit',async e=>{e.preventDefault();if(!pending)return toast('캡처를 먼저 선택해 주세요.');const button=$('#save-capture');button.disabled=true;$('#upload-state').textContent='저장 중…';try{const submitted={record:activeRecord.id,kind:$('#capture-kind').value,text:$('#capture-text').value,...pending};const saved=await post('/api/captures',submitted);board.captures.unshift({id:saved.id,record:submitted.record,kind:submitted.kind,text:submitted.text,mime:submitted.mime,at:new Date().toISOString(),...(config.offline?{url:'data:'+submitted.mime+';base64,'+submitted.data}:{})});clearPending();$('#capture-text').value='';render();showCaptures();toast('수행 캡처를 저장했습니다.');}catch(e){$('#upload-state').textContent='저장 실패 · 선택한 캡처는 유지됩니다.';toast(e.message);}finally{button.disabled=false;}});
$('#logout').addEventListener('click',async()=>{try{for(const id of drafts.keys())await saveNote(id);for(const id of riskDrafts.keys())await saveResponse(id);await post('/api/logout',{});location.reload();}catch(e){toast(e.message);}});
async function showLogin(){ $('#startup').hidden=true;$('#login').hidden=false;$('#app').hidden=true;if(globalThis.PTSheets){PTSheets.onLogin=start;PTSheets.onExpired=()=>{board={rows:[],dates:[],notes:{},captures:[],activeRows:[],risk:[]};$('#app').hidden=true;hideRosterFullText();$('#roster-full-text').textContent='';document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());$('#roster-rows').replaceChildren();$('#roster-detail-fields').replaceChildren();$('#roster-note').value='';$('#roster-response').value='';rosterSelection=[];rosterDetailEntry=null;showLogin();};PTSheets.showLogin();return;}if(!config.clientId){$('#login-message').textContent='회사 로그인 설정을 연결한 뒤 사용할 수 있습니다.';return;}const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=()=>{google.accounts.id.initialize({client_id:config.clientId,nonce:config.nonce,hd:config.domain,auto_select:false,callback:async response=>{try{await post('/api/login',{credential:response.credential});location.reload();}catch(e){$('#login-message').textContent=e.message;}}});google.accounts.id.renderButton($('#google-signin'),{type:'standard',theme:'outline',size:'large',text:'signin_with'});};script.onerror=()=>$('#login-message').textContent='Google 로그인 화면을 불러오지 못했습니다. 새로고침해 주세요.';document.head.append(script);}
let integrationStatus={},selectedSource='payments';const refreshInFlight=new Set();let integrationPoll;
const sourceNames={payments:'결제내역 Redash',lms:'LMS Redash'};
const phaseNames={queued:'Google 스크립트 실행 대기 중',requesting:'실행 요청 중',running:'쿼리 실행 완료 대기 중',fetching:'결과 가져오는 중','retrying-user-key':'등록된 User 키로 재시도 중',importing:'학생 자료에 반영 중',done:'반영 완료',failed:'실패 · 기존 자료 유지'};
const formatStamp=s=>s?new Date(s).toLocaleString('ko-KR'):'아직 없음';
function renderAdmin(){const s=integrationStatus[selectedSource]||{},busy=s.running||refreshInFlight.has(selectedSource);$('#source-tabs').innerHTML=Object.entries(sourceNames).map(([kind,title])=>`<button data-source="${kind}" class="${kind===selectedSource?'selected':''}">${title}<span>${integrationStatus[kind]?.configured?'연결됨':'미연결'}</span></button>`).join('');$('#redash-detail').innerHTML=`<article class="redash-card"><h3>${sourceNames[selectedSource]}</h3><p class="redash-query">${s.queryUrl?esc(s.queryUrl):selectedSource==='lms'?'추후 전달받을 LMS 쿼리를 여기에 연결합니다.':'기존 결제내역 쿼리를 여기에 연결합니다.'}</p>${config.offline?'<p class="redash-error">화면 확인용 파일입니다. 실제 키 입력·갱신은 로그인된 서버의 관리자 탭에서 가능합니다.</p>':''}<dl class="redash-stats"><div><dt>쿼리 결과 생성 시각</dt><dd>${formatStamp(s.queryRetrievedAt)}</dd></div><div><dt>사이트 반영 시각</dt><dd>${formatStamp(s.lastSuccess)}</dd></div><div><dt>키 보관 상태</dt><dd>${s.configured?(s.keyType==='user'?'User 키':'쿼리 키')+' 저장됨'+(s.hasUserKey?' · 대체 User 키 저장됨':''):'등록 전'}</dd></div><div><dt>자동 실행 후 가져오기</dt><dd>${s.configured&&s.autoRefresh!==false?(s.intervalMinutes||30)+'분 간격':'사용 안 함'}</dd></div><div><dt>최근 반영 건수</dt><dd>${s.lastRows??'-'}</dd></div><div><dt>최근 사용한 키 종류</dt><dd>${s.lastKeyUsed==='user'?'User 키':s.lastKeyUsed==='query'?'쿼리 키':'-'}</dd></div></dl>${s.lastError?'<p class="redash-error">'+esc(s.lastError)+'</p>':''}<p class="redash-progress" role="status">${phaseNames[s.phase]||(s.configured?'연결 설정 완료':'연결 설정 필요')}</p><div class="redash-actions"><button class="button primary" data-run-source="${selectedSource}" ${!s.configured||busy||config.offline?'disabled':''}>최신 실행 후 가져오기</button><button class="button" data-cache-source="${selectedSource}" ${!s.configured||busy||config.offline?'disabled':''}>저장된 결과만 가져오기</button><button class="button" data-edit-source="${selectedSource}" ${busy||config.offline?'disabled':''}>${s.requiresUserKey?'User 키 등록 / 설정':'연결 설정 / 키 변경'}</button></div></article>`;}
let integrationRequest;function updateIntegrationStatus(){if(config.offline)return Promise.resolve();if(integrationRequest)return integrationRequest;integrationRequest=api('/api/integrations').then(value=>{integrationStatus=value;if(view==='admin')renderDashboard();}).catch(e=>toast(e.message)).finally(()=>integrationRequest=null);return integrationRequest;}function openAdmin(){if(!config.admin)return;view='admin';render();void updateIntegrationStatus();}
async function refreshSource(kind,fresh=true){if(refreshInFlight.has(kind))return;refreshInFlight.add(kind);integrationStatus[kind]={...integrationStatus[kind],phase:'queued',running:true};if(view==='admin')renderAdmin();try{const result=await post('/api/integrations/'+kind+'/refresh',{fresh});delete result.queued;integrationStatus=result;toast('갱신 요청을 저장했습니다. 화면은 계속 사용할 수 있습니다.');let complete=false;for(let i=0;i<36;i++){await new Promise(resolve=>setTimeout(resolve,5000));integrationStatus=await api('/api/integrations');if(view==='admin'&&adminSection==='data')renderAdmin();const state=integrationStatus[kind];if(!state.running){if(state.lastError)throw Error(state.lastError);if(state.phase==='done'){complete=true;break;}}}if(!complete)throw Error('아직 갱신 대기 중입니다. DB 시트의 자동 갱신 스크립트 설치와 실행 상태를 확인해 주세요.');await loadBoard();toast(sourceNames[kind]+' 반영 완료');}catch(e){toast(e.message);}finally{refreshInFlight.delete(kind);if(view==='admin'&&adminSection==='data')renderAdmin();}}
$('#source-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-source]');if(b){selectedSource=b.dataset.source;renderAdmin();}});
$('#redash-detail').addEventListener('click',e=>{const run=e.target.closest('[data-run-source]'),cache=e.target.closest('[data-cache-source]'),edit=e.target.closest('[data-edit-source]');if(run)refreshSource(run.dataset.runSource,true);if(cache)refreshSource(cache.dataset.cacheSource,false);if(edit&&!config.offline){$('#integration-kind').value=edit.dataset.editSource;fillIntegration();$('#integration-dialog').showModal();}});
function fillIntegration(){const s=integrationStatus[$('#integration-kind').value]||{};$('#query-url').value=s.queryUrl||'';$('#query-key').value='';$('#query-user-key').value='';$('#query-key-type').value=s.keyType||'query';$('#query-auto').checked=s.autoRefresh!==false;$('#query-clear-user-key').checked=false;$('#query-user-key').placeholder=s.hasUserKey?'저장됨 · 비워두면 기존 키 유지':'선택 · 실행 권한 부족 시 사용';$('#query-interval').value=s.intervalMinutes||30;$('#query-mapping').value=JSON.stringify(s.mapping||{},null,2);$('#query-parameters').value=JSON.stringify(s.parameters||{},null,2);$('#query-active').value=s.activeValue||'관리진행';$('#integration-state').textContent=s.lastError||s.lastSuccess&&('마지막 성공: '+new Date(s.lastSuccess).toLocaleString('ko-KR'))||(s.configured?'연결 저장됨 · 결과 갱신 전':'아직 연결하지 않았습니다.');}
$('#integration-open').addEventListener('click',()=>{adminSection='overview';openAdmin();});$('#teacher-workspace').addEventListener('click',()=>{view='schedule';render();});$('#integration-close').addEventListener('click',()=>$('#integration-dialog').close());$('#integration-kind').addEventListener('change',fillIntegration);
async function saveIntegration(fresh){const kind=$('#integration-kind').value;let input;try{input={queryUrl:$('#query-url').value,apiKey:$('#query-key').value,keyType:$('#query-key-type').value,userApiKey:$('#query-user-key').value,clearUserKey:$('#query-clear-user-key').checked,autoRefresh:$('#query-auto').checked,intervalMinutes:Number($('#query-interval').value),mapping:JSON.parse($('#query-mapping').value||'{}'),parameters:JSON.parse($('#query-parameters').value||'{}'),activeValue:$('#query-active').value};}catch{return toast('열 연결·파라미터 JSON을 확인해 주세요.');}const buttons=[...$('#integration-form').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{$('#integration-state').textContent='연결 저장 중…';integrationStatus=await post('/api/integrations/'+kind,input);$('#query-key').value='';$('#query-user-key').value='';$('#integration-dialog').close();selectedSource=kind;await refreshSource(kind,fresh);}catch(e){$('#query-key').value='';$('#query-user-key').value='';$('#integration-state').textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}}
$('#integration-form').addEventListener('submit',e=>{e.preventDefault();saveIntegration(true);});$('#query-cache').addEventListener('click',()=>saveIntegration(false));
async function start(){try{try{const p=JSON.parse(localStorage.getItem('pt-view')||'{}');teacher=p.teacher||teacher;date=p.date||date;}catch{}const startup=await api('/api/bootstrap');const initialBoard=startup.board;const {board:unused,...settings}=startup;config=settings;if(!config.user)return showLogin();$('#login').hidden=true;$('#app').hidden=false;$('#mode').textContent=config.preview?'이 컴퓨터 미리보기':'회사 계정으로 이용 중';$('#account').textContent=config.user.name;$('#logout').hidden=config.preview;$('#integration-open').hidden=!config.admin;if(initialBoard){board=initialBoard;if(!teacher)teacher=board.preferredTeacher||'';render();}else await loadBoard();$('#startup').hidden=true;if(!config.offline&&globalThis.navigator?.serviceWorker)navigator.serviceWorker.register('./sw.js').catch(()=>{});if(config.admin&&!config.offline)setTimeout(()=>updateIntegrationStatus(),0);const setup=new URLSearchParams(location.search).get('setup');if(config.admin&&!config.offline&&['payments','lms'].includes(setup)){selectedSource=setup;adminSection='data';await openAdmin();$('#integration-kind').value=setup;fillIntegration();$('#integration-dialog').showModal();}}catch(e){$('#startup').hidden=true;$('#login').hidden=false;$('#login-message').textContent='화면을 불러오지 못했습니다. 서버 연결을 확인해 주세요.';}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-sort]');if(!b)return;const state=sortState[b.dataset.sort];state.direction=state.key===b.dataset.key&&state.direction==='asc'?'desc':'asc';state.key=b.dataset.key;render();});
$('#admin-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-admin]');if(b){adminSection=b.dataset.admin;$('#admin-user-key').value='';renderDashboard();}});
$('#admin-date').addEventListener('change',()=>{adminDate=$('#admin-date').value;renderDashboard();});
$('#user-key-kind').addEventListener('change',()=>{$('#admin-user-key').value='';$('#user-key-message').textContent='';renderUserKey();});
$('#user-key-form').addEventListener('submit',async e=>{e.preventDefault();if(config.offline)return;const kind=$('#user-key-kind').value,s=integrationStatus[kind];if(!s?.configured)return;const input=$('#admin-user-key'),button=$('#save-user-key');button.disabled=true;try{integrationStatus=await post('/api/integrations/'+kind,{...s,userApiKey:input.value});$('#user-key-message').textContent='회사 전용 시트에 User 키를 저장했습니다.';}catch(e){$('#user-key-message').textContent=e.message;}finally{input.value='';renderUserKey();}});
async function saveResponse(id){const text=riskDrafts.get(id);if(text===undefined)return;$('#save-status').textContent='이탈 선제대응 저장 중…';try{await post('/api/risk-response',{record:id,text});board.riskResponses||={};board.riskResponses[id]=text;if(riskDrafts.get(id)===text)riskDrafts.delete(id);$('#save-status').textContent='이탈 선제대응 저장됨';}catch(e){$('#save-status').textContent='저장 실패 · 입력 내용은 화면에 남아 있습니다.';toast(e.message);throw e;}}
$('#board').addEventListener('input',e=>{const id=e.target.dataset.response;if(!id)return;riskDrafts.set(id,e.target.value);autoHeight(e.target);clearTimeout(riskTimers.get(id));riskTimers.set(id,setTimeout(()=>saveResponse(id).catch(()=>{}),650));});
const todayInKorea=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
let rosterDate=todayInKorea(),rosterTeacher='',rosterFilter='all',scheduleSlot='',rosterDetailEntry;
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
const rosterFeedback=row=>[row?.pre,row?.first,...(row?.issues||[])].filter(value=>value&&value!=='-');
const rosterNote=row=>board.notes?.[row.noteKey]??row.legacyNote??'';
const rosterText=(value,label='기록 없음')=>value?esc(value):'<span class="roster-muted">'+label+'</span>';
const rosterCalendar=row=>row.studentId?'https://lms.mildang.kr/calendar?studentId='+encodeURIComponent(row.studentId):'';

function setupRosterTeachers(rows,scheduled){
  const counts=new Map();
  for(const row of rows)counts.set(row.teacher,(counts.get(row.teacher)||0)+Number(!scheduled||row.scheduledStarts.length>0));
  if(rosterTeacher&&!counts.has(rosterTeacher))rosterTeacher='';
  const options=[['',[...counts.values()].reduce((total,count)=>total+count,0)],...[...counts].sort(([a],[b])=>a.localeCompare(b,'ko'))];
  $('#teachers').innerHTML=options.map(([name,count])=>`<button type="button" data-teacher="${esc(name)}" class="${name===rosterTeacher?'selected':''}" aria-pressed="${name===rosterTeacher}">${esc(name||'전체 담당')}<span>${count}</span></button>`).join('');
}

function renderRoster(){
  hideRosterFullText();
  const rows=logic.rosterForDate(board,rosterDate);
  const scheduled=view==='schedule';
  setupRosterTeachers(rows,scheduled);
  const scoped=rows.filter(row=>!rosterTeacher||row.teacher===rosterTeacher);
  const cards=$('#roster-summary');
  cards.hidden=scheduled;
  const focusKey=cards.contains(document.activeElement)?document.activeElement.dataset.rosterFilter:null;
  cards.innerHTML=rosterStatusFilters.map(([id,label,condition])=>`<button type="button" class="roster-metric" data-roster-filter="${id}" aria-pressed="${id===rosterFilter}"><span>${label}</span><strong>${scoped.filter(condition).length}<small>명</small></strong></button>`).join('');
  if(focusKey)cards.querySelector(`[data-roster-filter="${focusKey}"]`)?.focus({preventScroll:true});
  $('#roster-date').value=rosterDate;
  $('#roster-import-open').hidden=!config?.admin||!config?.sheetMode;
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
  const groups=scheduled?logic.scheduleGroups(filtered):[];
  if(scheduled&&scheduleSlot&&!groups.some(group=>group.slot===scheduleSlot))scheduleSlot='';
  const visibleGroups=scheduleSlot?groups.filter(group=>group.slot===scheduleSlot):groups;
  const scheduledTotal=scoped.filter(row=>row.scheduledStarts.length>0).length;
  const slotButtons=[['','전체 시간',filtered.length],...groups.map(group=>[group.slot,group.slot,group.students.length])];
  slots.innerHTML=scheduled?slotButtons.map(([key,label,count])=>`<button type="button" data-schedule-slot="${key}" aria-pressed="${key===scheduleSlot}">${label}<span>${count}명</span></button>`).join(''):'';
  if(activeSlot!==null)slots.querySelector(`[data-schedule-slot="${activeSlot}"]`)?.focus({preventScroll:true});
  rosterSelection=scheduled?visibleGroups.flatMap(group=>group.students):ordered;
  const visibleCount=scheduled?new Set(rosterSelection.map(row=>row.key)).size:filtered.length;
  const detailCount=scheduled?`${visibleCount}명 / 수업 예정 ${scheduledTotal}명`:`${filtered.length} / ${scoped.length}명`;
  $('#roster-count').textContent=`${rosterTeacher||'전체 담당'} · ${detailCount}`;
  const source=board.roster?.students?.length?`명단 기준 ${board.roster.date}`:'기존 관리진행 자료 · 최신 명단 등록 전';
  $('#roster-source').textContent=`${source} · ${scheduled?'요일별 정규 시간표 · 날짜별 LMS 예정 시간이 있으면 우선 표시':'정규반 LMS 출석 기록만 집계'}`;
  $('#roster-time-heading').dataset.label=scheduled?'수업 시작':'정규 출석 시각';
  $('#roster-time-heading').textContent=$('#roster-time-heading').dataset.label;
  $('#roster-empty').hidden=rosterSelection.length>0;
  $('#roster-empty').textContent=scheduled?'조건에 맞는 정규 수업 예정 학생이 없습니다.':'조건에 맞는 학생이 없습니다.';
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
      <td>${scheduled?`<strong class="roster-time">${esc(row.scheduledStart)}</strong>`:row.attendanceTime?`<strong class="roster-time">${esc(row.attendanceTime)}</strong>`:rosterText('','출석 미확인')}</td>
      <td class="roster-state">${status||rosterText('', '—')}</td>
      <td>${calendar?`<a class="roster-calendar" href="${calendar}" target="_blank" rel="noopener noreferrer" aria-label="${esc(row.student)} LMS 일정 및 피드">일정 ↗</a>`:rosterText('', '—')}</td>
      <td>${detail?`<button type="button" class="roster-clip roster-text-button" data-roster-full-text>${esc(detail)}</button>`:rosterText('', '—')}</td>
      <td><span class="roster-clip" title="${esc(summary.join(' · '))}">${rosterText(summary.join(' · '), '—')}</span>${summary.length?`<small class="roster-sub">${esc(row.latest.date.slice(5))}</small>`:''}</td>
      <td><span class="roster-clip" title="${esc(rosterNote(row))}">${rosterText(rosterNote(row), '—')}</span></td></tr>`;
  };
  let rowIndex=0;
  $('#roster-rows').innerHTML=scheduled?visibleGroups.map(group=>
    `<tr class="schedule-divider"><th colspan="7">${group.slot}<span>${group.students.length}명</span></th></tr>`+
    group.students.map(row=>rowMarkup(row,rowIndex++)).join('')
  ).join(''):rosterSelection.map(rowMarkup).join('');
  const sortKey=document.activeElement?.dataset.sort==='roster'?document.activeElement.dataset.key:'';
  if(scheduled){
    $('#roster-table').querySelectorAll('thead th').forEach(th=>{
      th.textContent=th.dataset.label||th.textContent;
      th.removeAttribute('aria-sort');
    });
  }else{
    sortableHeaders('roster-table','roster',['student','attendanceTime','status',null,'trait','feedback','note']);
  }
  if(sortKey)$('#roster-table').querySelector(`[data-key="${sortKey}"]`)?.focus({preventScroll:true});
}

function openRosterDetail(row){
  rosterDetailEntry=row;
  const latest=row.latest, calendar=rosterCalendar(row), risk=row.risk;
  $('#roster-detail-student').textContent=row.student;
  $('#roster-detail-meta').textContent=[row.teacher,row.grade].filter(Boolean).join(' · ');
  const entries=[
    view==='schedule'?['수업 시작',row.scheduledStart]:['정규 출석 시각',row.attendanceTime||'출석 미확인'],
    ['학생 특징',row.trait],['학생 요청',row.request],
    [latest?.date?'최근 피드백 · '+latest.date:'최근 피드백',rosterFeedback(latest).join(' · ')],
    ['수행 캡처',row.captureMissing?row.captureMissing+'건 미등록':logic.kinds(latest||{}).length?'등록 완료':''],
    ['이탈 위험신호',risk?.signals?.filter(Boolean).join(' · ')],
    ['기존 수업 메모',row.legacyNote&&row.legacyNoteDate+' · '+row.legacyNote],
  ];
  $('#roster-detail-fields').innerHTML=`<dl class="roster-detail-fields">${entries.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${rosterText(value)}</dd></div>`).join('')}</dl>${calendar?`<a class="button roster-lms" href="${calendar}" target="_blank" rel="noopener noreferrer">LMS 일정 · 피드 열기 ↗</a>`:''}
    ${logic.kinds(latest||{}).length?'<button type="button" class="button" data-roster-captures>수행 캡처 관리</button>':''}`;
  const editor=$('#roster-note-form');
  editor.hidden=!row.noteKey||!(config.sheetMode||config.rosterPreview);
  $('#roster-note').value=board.notes?.[row.noteKey]||'';
  $('#roster-response-form').hidden=!risk;
  $('#roster-response').value=risk?(riskDrafts.get(risk.id)??board.riskResponses?.[risk.id]??risk.response??''):'';
  $('#roster-response-status').textContent='';
  $('#roster-note-status').textContent='';
  $('#roster-detail').showModal();
}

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
  if(!event.target.closest('[data-roster-captures]')||!rosterDetailEntry?.latest)return;
  $('#roster-detail').close();
  openCapture(rosterDetailEntry.latest.id);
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
