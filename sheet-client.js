'use strict';
// GitHub Pages runtime: the browser uses the signed-in user's Google permissions.
// No Redash key or student record is bundled into the published site.
(()=>{
const cfg=globalThis.PT_SITE_CONFIG;if(!cfg)return;
const originalFetch=globalThis.fetch.bind(globalThis),domain='ihateflyingbugs.com';
let token='',expires=0,user=null,db=null,adminAccess=null,loginClient,loadingLogin;
let renewalGrades={},renewalGradeSource='';
const imageUrls=new Map();
const emailKey=email=>String(email??'').trim().toLowerCase();
const isOwner=()=>!!user&&emailKey(user.email)===emailKey(adminAccess?adminAccess.owner:settings().adminEmail);
const isAdmin=()=>!!user&&(isOwner()||adminAccess?.administrators.includes(emailKey(user.email))===true);
let scopedTeacher='';

function teacherFor(data,siteSettings){
  const names=new Set(PTBoard.rosterEntries(data).map(row=>row.teacher));
  const mapped=parse(siteSettings.teacherAccounts,{})?.[user.email];
  if(mapped&&names.has(mapped))return mapped;
  const display=String(user.name||'').trim().normalize('NFC').replace(/\s+/g,'');
  const matches=[...names].filter(name=>name&&name!=='미배정'&&name.normalize('NFC').replace(/\s+/g,'')===display);
  return matches.length===1?matches[0]:'';
}

function scopeBoard(data,siteSettings){
  if(isAdmin())return data;
  scopedTeacher=teacherFor(data,siteSettings);
  const isOwn=row=>!!scopedTeacher&&row.teacher===scopedTeacher;
  const entries=PTBoard.rosterEntries(data).filter(isOwn);
  const studentIds=new Set(entries.filter(row=>row.studentId).map(row=>String(row.studentId).trim().toLowerCase()));
  const rows=data.rows.filter(isOwn);
  const activeRows=data.activeRows.filter(isOwn);
  const risk=data.risk.filter(isOwn);
  const recordIds=new Set([...rows,...activeRows].map(row=>row.id));
  const noteIds=new Set([...recordIds,...entries.map(PTBoard.rosterNoteKey)]);
  const riskIds=new Set(risk.map(row=>row.id));
  const select=(table,ids)=>Object.fromEntries(Object.entries(table).filter(([id])=>ids.has(id)));
  const riskReplies=select(data.riskReplies,riskIds);
  const riskEvidence=data.riskEvidence.filter(isOwn);
  for(const row of riskEvidence)recordIds.add(row.id);
  const renewalIds=new Set([...PTBoard.renewalOwnedRecords(data,scopedTeacher),
    ...PTBoard.renewalEntries(data,currentDay()).filter(isOwn).map(row=>row.id)]);
  for(const id of renewalIds)recordIds.add(id);
  return {
    ...data, teacherForAccount:scopedTeacher,
    roster:data.roster&&{...data.roster,students:data.roster.students.filter(row=>isOwn({teacher:row[2]}))},
    contracts:data.contracts.filter(isOwn), rows, activeRows, risk,
    renewalCases:select(data.renewalCases,renewalIds),
    renewalPredictions:select(data.renewalPredictions,renewalIds),
    renewalReceivables:data.renewalReceivables.filter(isOwn),
    lmsRegularWeek:data.lmsRegularWeek.filter(([id])=>studentIds.has(id)),
    firstLessonContacts:select(data.firstLessonContacts,studentIds),
    lmsRows:data.lmsRows.filter(row=>studentIds.has(String(row.studentId).trim().toLowerCase())),
    notes:select(data.notes,noteIds),riskResponses:select(data.riskResponses,riskIds),
    feedbackGuidance:select(data.feedbackGuidance,new Set(rows.flatMap(row=>PTBoard.kinds(row).map(kind=>PTBoard.actionKey(row.id,kind))))),
    riskGuidance:select(data.riskGuidance,riskIds),riskReplies,riskEvidence,
    riskApprovals:Object.fromEntries(Object.entries(data.riskApprovals).filter(([,value])=>riskIds.has(value.riskId))),
    captures:data.captures.filter(row=>recordIds.has(row.record)),
    captureReviews:select(data.captureReviews,new Set(data.captures.filter(row=>recordIds.has(row.record)).map(row=>row.id))),
    lessonTasks:data.lessonTasks.filter(row=>isOwn(row)&&studentIds.has(String(row.studentId).trim().toLowerCase())),
    taskDone:select(data.taskDone,new Set([
      ...data.lessonTasks.filter(isOwn).map(row=>row.id),
      ...rows.flatMap(row=>[JSON.stringify([row.id,'gap']),...PTBoard.captureKinds(row).map(kind=>PTBoard.feedbackReadKey(row.id,kind))]),
    ])),
    examSchedules:data.examSchedules.filter(row=>studentIds.has(String(row.studentId).trim().toLowerCase())),
    feedRequirements:Object.fromEntries(Object.entries(data.feedRequirements).map(([day,items])=>[day,select(items,studentIds)])),
    counts:{},
  };
}

const tables=['학생참고','관리진행','이탈위험','계약원본','선생님메모','선제대응','수행캡처','연결설정','사이트설정','LMS원본'];
const parse=(v,fallback)=>{try{return JSON.parse(v);}catch{return fallback;}};
const bool=v=>v===true||String(v).toLowerCase()==='true';
const clear=()=>{token='';expires=0;user=null;db=null;adminAccess=null;scopedTeacher='';renewalGrades={};renewalGradeSource='';for(const url of imageUrls.values())URL.revokeObjectURL(url);imageUrls.clear();};
async function google(path,options={}){if(!token||Date.now()>=expires){clear();PTSheets.onExpired?.();throw Error('로그인이 만료되었습니다. 회사 계정으로 다시 로그인해 주세요.');}const res=await originalFetch(path,{...options,cache:'no-store',headers:{Authorization:'Bearer '+token,...options.headers}});if(res.status===401){clear();PTSheets.onExpired?.();throw Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');}if(!res.ok)throw Error(res.status===403?'시트 접근 권한이 없습니다. 회사 계정과 공유 권한을 확인해 주세요.':res.status===429?'요청이 많습니다. 잠시 후 다시 저장해 주세요.':'Google 자료 요청에 실패했습니다. 다시 시도해 주세요.');return res;}
const url=path=>'https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(cfg.spreadsheetId)+path;
const rows=(matrix=[])=>{const headers=matrix[0]||[];return matrix.slice(1).map((row,i)=>({...Object.fromEntries(headers.map((key,c)=>[key,row[c]??''])),_row:i+6})).filter(row=>headers.some(key=>row[key]!==''&&row[key]!=null));};
async function load(){
  const query=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE'});
  for(const table of tables)query.append('ranges',"'"+table+"'!B5:R");
  query.append('ranges',"'사이트설정'!U2");
  const response=await google(url('/values:batchGet?'+query));
  const {valueRanges}=await response.json();
  adminAccess=await verifiedAdminAccess(valueRanges[tables.length]?.values?.[0]?.[0]);
  db=Object.fromEntries(tables.map((name,i)=>[name,rows(valueRanges[i]?.values)]));
  await readRenewalGrades();
  return board();
}
async function readRenewalGrades(){
  const admin=user;
  if(!isAdmin())return;
  const id=settings().renewalGradesSpreadsheetId;
  if(!/^[\w-]{25,90}$/.test(id||'')){
    renewalGrades={};renewalGradeSource='unconfigured';return;
  }
  try{
    const range=encodeURIComponent('A1:B');
    const res=await google('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+range);
    const values=(await res.json()).values;
    if(values?.[0]?.[0]!=='key'||values[0][1]!=='result')throw Error('채점결과 저장 형식을 확인해 주세요.');
    if(admin!==user)return;
    renewalGrades=Object.fromEntries(values.slice(1).flatMap(([key,raw])=>{
      const grade=parse(raw,null);
      return key&&grade?.v===1?[[key,grade]]:[];
    }));
    renewalGradeSource='ready';
  }catch{
    if(admin===user)renewalGradeSource='unavailable';
  }
}
async function verifiedAdminAccess(cell){
  if(!cfg.adminAccessDigest)return null;
  const denied={owner:'',administrators:[]};
  if(typeof cell!=='string'||!cell)return denied;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cell));
  const digest=Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  if(digest!==cfg.adminAccessDigest)return denied;
  const access=parse(cell,null);
  if(!access||!Array.isArray(access.administrators))return denied;
  return {owner:emailKey(access.owner),administrators:access.administrators.map(emailKey)};
}
async function presetFeeds(){
  const query=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE'});
  const range=encodeURIComponent("'피드원본'!A1:B");
  const response=await google(url('/values/'+range+'?'+query));
  const data=(await response.json()).values||[];
  if(data[0]?.[0]!=='redash-2643-v1')throw Error('피드 자료가 아직 준비되지 않았습니다.');
  const source=parse(data[0][1],null);
  if(!source?.start||!source?.end)throw Error('피드 자료의 조회 기간을 확인하지 못했습니다.');
  const days={};
  for(const [storedDay,chunk] of data.slice(1)){
    const day=typeof storedDay==='number'&&storedDay>=40000&&storedDay<80000
      ?new Date(Date.UTC(1899,11,30)+storedDay*86400000).toISOString().slice(0,10)
      :String(storedDay??'').replace(/^D:/,'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))continue;
    const items=parse(chunk,null);
    if(!Array.isArray(items))throw Error('피드 자료 일부를 읽지 못했습니다. 다시 시도해 주세요.');
    (days[day]??=[]).push(...items);
  }
  if(!isAdmin()){
    const ids=new Set(PTBoard.rosterEntries(board()).map(row=>String(row.studentId).trim().toLowerCase()).filter(Boolean));
    for(const day of Object.keys(days))days[day]=days[day].filter(item=>ids.has(item[1]));
  }
  return {source,days};
}
function settings(){return Object.fromEntries((db?.['사이트설정']||[]).map(r=>[r.key,r.value]));}
function currentRoster(){
 const snapshots=db['사이트설정'].filter(row=>row.key==='rosterSnapshot')
   .map(row=>parse(row.value,null)).filter(snapshot=>snapshot?.date&&snapshot.students?.length);
 return snapshots.reduce((latest,snapshot)=>!latest||snapshot.date>=latest.date?snapshot:latest,null);
}
async function saveRoster(input){
 if(!isAdmin())throw Error('명단 등록은 관리자 계정만 할 수 있습니다.');
 const date=input.date;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('명단 기준일을 확인해 주세요.');
 if(typeof input.csv!=='string'||input.csv.length>1024*1024)throw Error('1MB 이하의 명단 CSV를 선택해 주세요.');
 const snapshot={date,students:PTBoard.readRosterCsv(input.csv)};
 const value=JSON.stringify(snapshot);
 if(value.length>48000)throw Error('명단의 요일 시간과 필수 열을 확인해 주세요. 저장 가능한 최대 길이를 초과했습니다.');
 const current=currentRoster();
 if(current?.date>date)throw Error('이미 더 최근 날짜의 명단이 등록되어 있습니다.');
 if(current&&JSON.stringify(current)===value)return {roster:current};
 await append('사이트설정',[['rosterSnapshot',value]]);
 db['사이트설정'].push({key:'rosterSnapshot',value});
 return {roster:currentRoster()};
}
function savedActions(prefix){
  return Object.fromEntries((db['사이트설정']||[]).filter(row=>row.key.startsWith(prefix)).map(row=>[row.key.slice(prefix.length),parse(row.value,{})]));
}
function readSettingList(key){
  return (db['사이트설정']||[]).filter(row=>row.key===key||row.key.startsWith(key+':')).flatMap(row=>{
    const items=parse(row.value,[]);
    return Array.isArray(items)?items:[];
  });
}
const isWorkSetting=key=>typeof key==='string'&&(key.startsWith('captureReview:')||key.startsWith('lessonTask:')||key.startsWith('writtenFeedback:')||key.startsWith('feedbackGuidance:')||key.startsWith('riskGuidance:')||key.startsWith('riskReply:')||key.startsWith('riskApproval:')||key.startsWith('renewalCase:')||key.startsWith('renewalPrediction:')||key==='renewalCrmReceivables'||key==='renewalGradesSpreadsheetId'||key==='consoleLessonTasks'||key.startsWith('consoleLessonTasks:')||key==='codaFirstLessonContacts'||key==='codaFirstLessonStatus');
let workWrites=0,workVersion=0;
async function writeWork(action){
  workWrites++;
  workVersion++;
  try{return await action();}
  finally{workWrites--;}
}
async function readWork(){
  if(workWrites)return null;
  const previous=db, version=workVersion;
  const query=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE'});
  query.append('ranges',"'수행캡처'!B5:H");
  query.append('ranges',"'사이트설정'!B5:C");
  const response=await google(url('/values:batchGet?'+query));
  const {valueRanges}=await response.json();
  if(previous!==db||version!==workVersion||workWrites)return null;
  const [captures,settings]=valueRanges;
  if(!captures?.values?.[0]?.includes('id')||!settings?.values?.[0]?.includes('key'))
    throw Error('남은 일의 최신 자료를 확인하지 못했습니다.');
  db['수행캡처']=rows(captures.values);
  db['사이트설정']=[
    ...db['사이트설정'].filter(row=>!isWorkSetting(row.key)),
    ...rows(settings.values).filter(row=>isWorkSetting(row.key)),
  ];
  await readRenewalGrades();
  if(previous!==db||version!==workVersion||workWrites)return null;
  const data=board();
  return {captures:data.captures,captureReviews:data.captureReviews,lessonTasks:data.lessonTasks,taskDone:data.taskDone,firstLessonContacts:data.firstLessonContacts,codaFirstLessonStatus:data.codaFirstLessonStatus,rows:data.rows,feedbackGuidance:data.feedbackGuidance,riskGuidance:data.riskGuidance,riskReplies:data.riskReplies,riskEvidence:data.riskEvidence,riskApprovals:data.riskApprovals,renewalCases:data.renewalCases,renewalPredictions:data.renewalPredictions,renewalReceivables:data.renewalReceivables,renewalCrmAt:data.renewalCrmAt,...(isAdmin()?{renewalGrades,renewalGradeSource}:{})};
}
async function appendWorkSetting(key,value){
  const stored=JSON.stringify(value);
  await append('사이트설정',[[key,stored]]);
  db['사이트설정'].push({key,value:stored});
  return {value};
}
const workText=value=>typeof value==='string'?value.trim().slice(0,2000):'';
const currentDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
const sameStudent=(a,b)=>a.studentId&&b.studentId?String(a.studentId).trim().toLowerCase()===String(b.studentId).trim().toLowerCase():a.student===b.student;
function renewalAccess(data,id){
  const row=PTBoard.renewalEntries(data,currentDay()).find(row=>row.id===id);
  if(!row||(!isAdmin()&&(!scopedTeacher||scopedTeacher!==row.teacher)))throw Error('담당 도래자를 확인해 주세요.');
  return row;
}
async function saveRenewalPrediction(input){
  const row=renewalAccess(board(),input.id);
  if(!Object.hasOwn(PTBoard.renewalPredictions,input.status))throw Error('연장예측 상태를 선택해 주세요.');
  return appendWorkSetting('renewalPrediction:'+row.id,{status:input.status,at:new Date().toISOString()});
}
async function saveRenewalCapture(data,input){
  const row=renewalAccess(data,input.record);
  const {id,studentId,student,teacher,contractId,end,dueDate}=row;
  const renewalCase={id,studentId,student,teacher,contractId,end,dueDate};
  if(!data.renewalCases[id])await appendWorkSetting('renewalCase:'+id,renewalCase);
  const saved=await upload(input);
  return {...saved,renewalCase};
}
async function saveWrittenFeedback(input){
  const data=board();
  const target=input&&PTBoard.rosterEntries(data).find(row=>row.studentId&&sameStudent(row,input)&&row.teacher===input.teacher);
  const written=workText(input?.text);
  if(!target||!written||(!isAdmin()&&target.teacher!==scopedTeacher))throw Error('담당 학생과 피드백 내용을 확인해 주세요.');
  const id='written-'+crypto.randomUUID();
  const value={id,studentId:target.studentId,student:target.student,teacher:target.teacher,date:currentDay(),
    written,finding:workText(input.finding),author:String(user.name||'담당자'),at:new Date().toISOString()};
  return appendWorkSetting('writtenFeedback:'+id,value);
}

async function latestWorkSettings(){
  const query=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE'});
  query.append('ranges',"'수행캡처'!B5:H");
  query.append('ranges',"'사이트설정'!B5:C");
  const response=await google(url('/values:batchGet?'+query));
  const {valueRanges:[captures,settings]}=await response.json();
  if(!captures?.values?.[0]?.includes('id')||!settings?.values?.[0]?.includes('key'))
    throw Error('최신 대응 기록을 확인하지 못했습니다.');
  db['수행캡처']=rows(captures.values);
  db['사이트설정']=[...db['사이트설정'].filter(row=>!isWorkSetting(row.key)),...rows(settings.values).filter(row=>isWorkSetting(row.key))];
}

async function saveFeedbackGuidance(input){
  if(!isAdmin())throw Error('피드백 수정은 관리자만 할 수 있습니다.');
  await latestWorkSettings();
  const data=board();
  const row=data.rows.find(record=>record.id===input.id);
  if(!row||input.kind==='riskAction'||!PTBoard.kinds(row).includes(input.kind))throw Error('학생 피드백을 확인해 주세요.');
  const key=PTBoard.actionKey(row.id,input.kind);
  const text=workText(input.text);
  const previous=data.feedbackGuidance[key];
  if(!text&&input.reset!==true)throw Error('선생님에게 전달할 피드백을 입력해 주세요.');
  const next=input.reset===true||text===PTBoard.defaultFeedbackAdvice(row,input.kind)?'':text;
  if((previous?.text||'')===next)return {value:previous||{text:''}};
  return appendWorkSetting('feedbackGuidance:'+key,{text:next,at:new Date().toISOString()});
}

async function saveRiskAction(input){
  await latestWorkSettings();
  const data=board();
  const risk=data.risk.find(row=>row.id===input.id&&PTBoard.risky(row));
  const member=risk&&PTBoard.rosterEntries(data).some(row=>row.teacher===risk.teacher&&sameStudent(row,risk));
  if(!member)throw Error('담당 학생의 이탈 위험 기록을 확인해 주세요.');
  const info=PTBoard.riskCase(data,risk), at=new Date().toISOString();
  if(input.action==='guide'&&isAdmin()){
    const reason=workText(input.reason),text=workText(input.text);
    if(!reason||!text)throw Error('위험 판단 사유와 대응 피드백을 입력해 주세요.');
    const standard=PTBoard.defaultRiskAdvice(risk);
    const sourceReason=PTBoard.activeRiskSignals(risk).map(signal=>[signal.label,signal.note].filter(Boolean).join(' · ')).join('\n');
    const custom=text===standard?'':text;
    if(!info.guidance&&!custom&&reason===sourceReason)return {value:null};
    if(info.guidance?.reason===reason&&info.guidance.text===custom)return {value:info.guidance};
    return appendWorkSetting('riskGuidance:'+risk.id,{id:crypto.randomUUID(),reason,text:custom,at});
  }
  if(input.action==='reply'&&!isAdmin()&&risk.teacher===scopedTeacher){
    const text=workText(input.text);
    if(!text)throw Error('학생에게 실제로 진행한 대응을 적어 주세요.');
    if(input.guidanceId!==(info.guidance?.id||''))throw Error('관리자 피드백이 바뀌었습니다. 최신 피드백을 확인해 주세요.');
    if(info.reply?.text===text)return {value:info.reply};
    const id=crypto.randomUUID();
    const record={id:'risk-proof-'+id,riskId:risk.id,studentId:risk.studentId,student:risk.student,teacher:risk.teacher,
      date:currentDay(),riskAction:info.guidance?.text||PTBoard.defaultRiskAdvice(risk)||text,reason:info.guidance?.reason||risk.reason||'',responseText:text};
    return appendWorkSetting('riskReply:'+risk.id,{id,guidanceId:info.guidance?.id||'',text,record,at});
  }
  if(input.action==='approve'&&isAdmin()){
    const reply=info.reply, proof=info.proof.find(item=>item.id===input.proofId);
    if(!reply||reply.id!==input.replyId||!proof)throw Error('현재 제출 내용과 대응 캡처를 먼저 확인해 주세요.');
    if(info.approved)return {value:data.riskApprovals[reply.id]};
    return appendWorkSetting('riskApproval:'+reply.id,{riskId:risk.id,proofId:proof.id,at});
  }
  throw Error('이탈 위험 대응을 수정할 권한이 없습니다.');
}
async function saveLessonAction(path,input){
  const data=board();
  const at=new Date().toISOString();
  let key,value;
  if(path==='/api/capture-review'){
    if(!isAdmin())throw Error('검수는 관리자 계정에서 할 수 있습니다.');
    const capture=data.captures.find(row=>row.id===input.id);
    if(!capture||!['approved','revise'].includes(input.status))throw Error('검수할 캡처를 확인해 주세요.');
    key='captureReview:'+input.id;
    value={status:input.status,note:String(input.note||'').trim().slice(0,500),at};
    if(capture.kind==='renewal3'&&input.status==='approved'&&input.renewalLinkException===true)value.renewalLinkException=true;
  }else{
    const task=PTBoard.remainingWork(data,{teacher:scopedTeacher,includeDone:true}).find(row=>!row.riskId&&(!row.record||row.checkOnly)&&row.id===input.id);
    let feedback=false;
    try{
      const parts=JSON.parse(input.id);
      if(Array.isArray(parts)&&parts.length===3&&parts[2]==='read'){
        const [id,kind]=parts;
        feedback=data.rows.some(row=>row.id===id&&row.teacher===scopedTeacher&&PTBoard.captureKinds(row).includes(kind));
      }
    }catch{}
    if(isAdmin()||!scopedTeacher||!(task||feedback)||!['done','open'].includes(input.status))throw Error('담당 학생의 남은 일만 처리할 수 있습니다.');
    key='lessonTask:'+input.id;
    value={status:input.status,at};
  }
  return appendWorkSetting(key,value);
}
function board(){const decode=r=>({...r,issues:parse(r.issues,[]),signals:parse(r.signals,[]),evidence:parse(r.evidence,null),contracts:parse(r.contracts,[])});const s=settings();const receivables=parse(s.renewalCrmReceivables,{});const riskEvidence=db['사이트설정'].filter(row=>row.key.startsWith('riskReply:')).map(row=>parse(row.value,{})?.record).filter(Boolean);return scopeBoard({
  ...(isAdmin()?{renewalGrades,renewalGradeSource}:{}),
  renewalCases:savedActions('renewalCase:'),renewalPredictions:savedActions('renewalPrediction:'),
  renewalReceivables:Array.isArray(receivables?.rows)?receivables.rows:[],renewalCrmAt:receivables?.asOf||'',
  feedbackGuidance:savedActions('feedbackGuidance:'),
  riskGuidance:savedActions('riskGuidance:'),riskReplies:savedActions('riskReply:'),riskApprovals:savedActions('riskApproval:'),riskEvidence,
  captureReviews:savedActions('captureReview:'),taskDone:savedActions('lessonTask:'),
  lessonTasks:readSettingList('consoleLessonTasks'),
  examSchedules:readSettingList('lmsExamSchedules'),feedRequirements:parse(s.feedRequirements,{})||{},roster:currentRoster(),contracts:db['계약원본'].map(({studentId,contractId,student,teacher,stage,active,product,start,end,calculation})=>({studentId,contractId,student,teacher,stage,active,product,start,end,calculation})),lmsRegularWeek:parse(s.lmsRegularWeek,[]),firstLessonContacts:parse(s.codaFirstLessonContacts,{})||{},codaFirstLessonStatus:parse(s.codaFirstLessonStatus,{}),lmsRows:db['LMS원본'].map(({studentId,date,time,attendanceTime,classLabel,groupName,title,type})=>({studentId,date,time,attendanceTime,classLabel,groupName,title,type})),rows:[...db['학생참고'].map(decode),...Object.values(savedActions('writtenFeedback:'))],activeRows:db['관리진행'].map(decode),risk:db['이탈위험'].map(decode),dates:parse(s.dates,[]),sources:parse(s.sources,{}),counts:parse(s.counts,{}),notes:Object.fromEntries(db['선생님메모'].map(r=>[r.record,r.text])),riskResponses:Object.fromEntries(db['선제대응'].map(r=>[r.record,r.text])),captures:db['수행캡처'].map(r=>({...r,chunks:Number(r.chunks)})).reverse()},s);}
const cachedImport=r=>r?.keyType==='script-user'&&!!r.queryUrl;
function status(){return Object.fromEntries(db['연결설정'].map(r=>[r.kind,{...r,apiKey:undefined,userApiKey:undefined,configured:!!r.apiKey||cachedImport(r),cacheOnly:cachedImport(r),hasUserKey:!!r.userApiKey,autoRefresh:bool(r.autoRefresh),intervalMinutes:Number(r.intervalMinutes)||30,mapping:parse(r.mapping,{}),parameters:parse(r.parameters,{}),lastRows:r.lastRows===''?null:Number(r.lastRows),running:['queued','requesting','running','fetching','importing','retrying-user-key'].includes(r.phase),requiresUserKey:r.phase==='user-key-required'}]));}
async function append(table,values){return (await google(url('/values/'+encodeURIComponent("'"+table+"'!B6")+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({values})})).json();}
async function update(table,row,values){return (await google(url('/values/'+encodeURIComponent("'"+table+"'!B"+row)+'?valueInputOption=RAW'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({values:[values]})})).json();}
async function saveConnection(kind,input){const old=db['연결설정'].find(r=>r.kind===kind);if(!old)throw Error('연결 종류를 확인해 주세요.');const next={...old,...input};const u=new URL(next.queryUrl);if(u.protocol!=='https:'||u.username||u.password||!/^\/queries\/\d+(?:\/source)?\/?$/.test(u.pathname))throw Error('기존 HTTPS Redash 쿼리 주소를 입력해 주세요.');next.queryUrl=u.origin+u.pathname.replace(/\/source\/?$/,'').replace(/\/$/,'');const same=next.queryUrl===old.queryUrl&&next.keyType===old.keyType;next.apiKey=input.apiKey||(same?old.apiKey:'');next.userApiKey=input.clearUserKey?'':input.userApiKey||(next.queryUrl===old.queryUrl?old.userApiKey:'');if(!next.apiKey||/[\r\n]/.test(next.apiKey+next.userApiKey))throw Error('연결할 API 키를 입력해 주세요.');if(!['query','user'].includes(next.keyType))throw Error('키 종류를 확인해 주세요.');if(!Number.isFinite(Number(next.intervalMinutes))||next.intervalMinutes<5||next.intervalMinutes>1440)throw Error('갱신 주기는 5~1440분으로 입력해 주세요.');for(const key of ['mapping','parameters'])next[key]=typeof next[key]==='object'?JSON.stringify(next[key]):next[key]||'{}';const headers=['kind','queryUrl','keyType','apiKey','userApiKey','mapping','parameters','autoRefresh','intervalMinutes','activeValue','lastSuccess','queryRetrievedAt','lastRows','phase','lastError','jobId','keyUsed'];await update('연결설정',old._row,headers.map(k=>next[k]??''));Object.assign(old,next);return status();}
async function queueRefresh(kind,fresh){const old=db['연결설정'].find(r=>r.kind===kind);if(!old?.apiKey&&!cachedImport(old))throw Error('먼저 연결을 저장해 주세요.');const request={kind,fresh:fresh&&!cachedImport(old),requestedAt:new Date().toISOString(),id:crypto.randomUUID()};const row=db['사이트설정'].find(r=>r.key==='syncRequestedAt_'+kind);if(!row)throw Error('갱신 요청 설정을 확인해 주세요.');await update('사이트설정',row._row,['syncRequestedAt_'+kind,JSON.stringify(request)]);old.phase='queued';return {...status(),queued:true};}
async function queueWebsiteRefresh(input){
  const allowed=['payments','lms','feeds'];
  const kinds=allowed.filter(kind=>Array.isArray(input.kinds)&&input.kinds.includes(kind));
  if(!kinds.length)throw Error('갱신할 자료를 선택해 주세요.');
  const id=crypto.randomUUID(), requestedAt=new Date().toISOString();
  const response=await google(url('/values/'+encodeURIComponent("'사이트설정'!B5:C")+'?valueRenderOption=UNFORMATTED_VALUE'));
  const matrix=(await response.json()).values;
  const settingsRows=rows(matrix);
  const updates=[], added=[];
  for(const kind of kinds){
    const key='syncRequestedAt_'+kind;
    const row=settingsRows.findLast(item=>item.key===key)?._row;
    const cells=[key,JSON.stringify({kind,id,requestedAt,fresh:input.fresh!==false})];
    if(row)updates.push({range:"'사이트설정'!B"+row+":C"+row,values:[cells]});
    else added.push(cells);
  }
  if(updates.length)await google(url('/values:batchUpdate'),{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({valueInputOption:'RAW',data:updates})});
  if(added.length)await append('사이트설정',added);
  return {id,kinds};
}

async function websiteRefreshStatus(id){
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('갱신 요청 번호를 확인해 주세요.');
  const response=await google(url('/values/'+encodeURIComponent("'사이트설정'!B5:C")+'?valueRenderOption=UNFORMATTED_VALUE'));
  const values=Object.fromEntries(rows((await response.json()).values).map(row=>[row.key,row.value]));
  return Object.fromEntries(['payments','lms','feeds'].map(kind=>{
    const result=parse(values['manualRefresh_'+kind],null);
    const requested=parse(values['syncRequestedAt_'+kind],null);
    const state=result?.id===id?result:requested?.id===id?{phase:'queued'}:{phase:'replaced'};
    return [kind,state];
  }));
}

async function capture(id){if(imageUrls.has(id))return imageUrls.get(id);const meta=board().captures.find(r=>r.id===id);if(!meta)throw Error('캡처 기록이 없습니다.');const res=await google(url('/values/'+encodeURIComponent("'캡처내용'!B6:D")+'?valueRenderOption=UNFORMATTED_VALUE'));const values=(await res.json()).values||[];const chunks=values.filter(row=>row[0]===id).sort((a,b)=>Number(a[1])-Number(b[1]));if(chunks.length!==Number(meta.chunks))throw Error('캡처 자료를 모두 읽지 못했습니다.');const binary=atob(chunks.map(c=>c[2]).join('')),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));const image=URL.createObjectURL(new Blob([bytes],{type:meta.mime}));imageUrls.set(id,image);return image;}
async function upload(b){if(!['image/jpeg','image/png','image/webp'].includes(b.mime)||typeof b.data!=='string'||b.data.length>1400000)throw Error('캡처는 1MB 이하로 올려주세요. 이미지를 작게 저장한 뒤 다시 선택해 주세요.');const id=crypto.randomUUID(),chunks=[];for(let i=0;i<b.data.length;i+=40000)chunks.push([id,chunks.length,b.data.slice(i,i+40000)]);await append('캡처내용',chunks);const meta={id,record:b.record,kind:b.kind,text:workText(b.text),mime:b.mime,at:new Date().toISOString(),chunks:chunks.length};await append('수행캡처',Object.values(meta).length?[['id','record','kind','text','mime','at','chunks'].map(k=>meta[k])]:[]);db['수행캡처'].push(meta);return {id};}
async function route(path,options){if(path==='/api/bootstrap'||path==='/api/config')return {preview:false,offline:false,sheetMode:true,clientId:cfg.clientId||'',user,domain,admin:isAdmin(),owner:isOwner(),...(user&&db&&path==='/api/bootstrap'?{board:board()}:{})};if(path==='/api/logout'){clear();return {ok:true};}if(!user||Date.now()>=expires){clear();PTSheets.onExpired?.();throw Error('회사 Google 계정으로 로그인해 주세요.');}const b=options.body?JSON.parse(options.body):{};if(path==='/api/website-refresh'||path.startsWith('/api/website-refresh/')){if(!isAdmin())throw Error('관리자 전용입니다.');return path==='/api/website-refresh'&&options.method==='POST'?queueWebsiteRefresh(b):websiteRefreshStatus(path.split('/').at(-1));}if(path==='/api/board')return load();if(path==='/api/lesson-work'&&options.method!=='POST')return readWork();if(options.method==='POST'&&path==='/api/renewal-prediction')return writeWork(()=>saveRenewalPrediction(b));if(options.method==='POST'&&path==='/api/written-feedback')return writeWork(()=>saveWrittenFeedback(b));if(options.method==='POST'&&path==='/api/feedback-guidance')return writeWork(()=>saveFeedbackGuidance(b));if(options.method==='POST'&&path==='/api/risk-action')return writeWork(()=>saveRiskAction(b));if(options.method==='POST'&&['/api/capture-review','/api/lesson-task'].includes(path))return writeWork(()=>saveLessonAction(path,b));if(path==='/api/preset-feeds')return presetFeeds();if(path==='/api/roster'&&options.method==='POST')return saveRoster(b);if(path==='/api/integrations'){if(!isAdmin())throw Error('관리자 전용입니다.');if(db['연결설정'].some(r=>['queued','requesting','running','fetching','importing'].includes(r.phase))){const response=await google(url('/values/'+encodeURIComponent("'연결설정'!B5:R")+'?valueRenderOption=UNFORMATTED_VALUE'));db['연결설정']=rows((await response.json()).values);}return status();}if(path==='/api/notes'||path==='/api/risk-response'){if(typeof b.text!=='string'||b.text.length>2000)throw Error('내용은 2,000자까지 입력해 주세요.');const data=board(),allowed=path==='/api/notes'?[...data.rows,...data.activeRows]:data.risk;const rosterMatch=path==='/api/notes'&&typeof b.record==='string'&&b.record.startsWith('roster:')&&PTBoard.rosterEntries(data).some(r=>PTBoard.rosterNoteKey(r)===b.record);if(!rosterMatch&&!allowed.some(r=>r.id===b.record))throw Error('학생 기록을 찾을 수 없습니다.');const name=path==='/api/notes'?'선생님메모':'선제대응';const row={record:b.record,text:b.text,user:user.email,at:new Date().toISOString()};await append(name,[[row.record,row.text,row.user,row.at]]);db[name].push(row);return {ok:true};}if(path==='/api/captures'){const allowed=board();if(PTBoard.renewalStages.some(stage=>stage.kind===b.kind))return writeWork(()=>saveRenewalCapture(allowed,b));const riskProof=b.kind==='riskAction'&&!isAdmin()&&allowed.risk.some(r=>scopedTeacher&&r.teacher===scopedTeacher&&PTBoard.rosterEntries(allowed).some(row=>row.teacher===r.teacher&&sameStudent(row,r))&&PTBoard.riskCase(allowed,r).record?.id===b.record);const written=b.kind==='written'&&allowed.rows.some(r=>r.id===b.record&&r.written);const legacy=['pre','first','class','request'].includes(b.kind)&&[...allowed.rows,...allowed.activeRows].some(r=>r.id===b.record);if(!riskProof&&!written&&!legacy)throw Error('학생·피드백을 확인해 주세요.');return writeWork(()=>upload(b));}const match=path.match(/^\/api\/integrations\/(payments|lms)(\/refresh)?$/);if(match){if(!isAdmin())throw Error('관리자 전용입니다.');if(!match[2]&&!isOwner())throw Error('연결과 키 설정은 사이트 소유자만 변경할 수 있습니다.');return match[2]?queueRefresh(match[1],b.fresh===true):saveConnection(match[1],b);}throw Error('지원하지 않는 요청입니다.');}
globalThis.fetch=async(input,options={})=>{if(typeof input!=='string'||!input.startsWith('/api/'))return originalFetch(input,options);try{return new Response(JSON.stringify(await route(input,options)),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}catch(e){return new Response(JSON.stringify({error:e.message}),{status:400,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}};
const PTSheets=globalThis.PTSheets={refreshUrl:cfg.refreshUrl||'',onLogin:null,onExpired:null,captureUrl:capture,signOut:clear,showLogin(){const target=document.getElementById('google-signin');target.replaceChildren();const button=document.createElement('button');button.type='button';button.className='button primary';button.textContent='회사 Google 계정으로 로그인';button.disabled=!cfg.clientId||!cfg.spreadsheetId;target.append(button);document.getElementById('login-message').textContent=button.disabled?'회사 Google 로그인 연결을 준비 중입니다. 학생 자료는 공개되어 있지 않습니다.':'';button.addEventListener('click',async()=>{button.disabled=true;try{if(!loadingLogin)loadingLogin=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.onload=resolve;script.onerror=()=>{loadingLogin=null;reject(Error('Google 로그인 연결을 확인해 주세요.'));};document.head.append(script);});await loadingLogin;if(!loginClient)loginClient=globalThis.google.accounts.oauth2.initTokenClient({client_id:cfg.clientId,scope:'openid email profile https://www.googleapis.com/auth/spreadsheets',hd:domain,callback:async response=>{try{if(response.error)throw Error('Google 로그인을 완료해 주세요.');token=response.access_token;expires=Date.now()+(Number(response.expires_in)-30)*1000;const r=await google('https://openidconnect.googleapis.com/v1/userinfo'),info=await r.json();if(info.hd!==domain||info.email_verified!==true||!info.email?.endsWith('@'+domain))throw Error('회사 Google 계정만 이용할 수 있습니다.');user={email:info.email,name:info.name||info.email};await load();PTSheets.onLogin?.();}catch(e){clear();document.getElementById('login-message').textContent=e.message;}finally{button.disabled=false;}},error_callback:()=>{button.disabled=false;document.getElementById('login-message').textContent='로그인 창을 닫았습니다. 다시 로그인해 주세요.';}});loginClient.requestAccessToken({prompt:''});}catch(e){document.getElementById('login-message').textContent=e.message;button.disabled=false;}});}};
})();
