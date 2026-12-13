'use strict';
globalThis.PTBoard=(()=>{
 const present=v=>typeof v==='string'&&v.trim()!==''&&v.trim()!=='-';
 const gapIssue=value=>present(value)&&value.trim()==='공백';
 function feedbackText(row,kind){
   const issues=row.issues||[];
   if(kind==='gap')return issues.some(gapIssue)?'수업 중 공백에 신경 써 주세요':'';
   if(kind==='class')return issues.filter(value=>present(value)&&!gapIssue(value)).join(' · ');
   return row[kind];
 }
 const kinds=row=>['pre','first','class','gap','request','written','riskAction'].filter(kind=>present(feedbackText(row,kind)));
 const captureKinds=row=>kinds(row).filter(kind=>kind!=='gap');
 const missing=(row,captures=[])=>captureKinds(row).filter(k=>!captures.some(c=>c.record===row.id&&c.kind===k));
 const actionKey=(record,kind)=>JSON.stringify([record,kind]);
 const feedbackReadKey=(record,kind)=>JSON.stringify([record,kind,'read']);
 const feedbackDone=(id,kind,captured,taskDone)=>kind==='gap'?taskDone?.[id]?.status==='done':captured.has(id);
 function reviewedCaptures(captures=[],reviews={}){
   const revised=new Map();
   for(const capture of captures){
     if(reviews[capture.id]?.status!=='revise')continue;
     const key=actionKey(capture.record,capture.kind);
     const preceding=revised.get(key);
     if(!preceding||String(capture.at)>String(preceding.at))revised.set(key,capture);
   }
   const valid=captures.filter(capture=>{
     const prior=revised.get(actionKey(capture.record,capture.kind));
     return !prior||String(capture.at)>String(prior.at);
   });
   return {valid,revised};
 }
 const remainingTaskTypes=new Set(['followup','makeup','learning','chat']);
 function remainingWork(board,{teacher='',date='',includeDone=false}={}){
   const {valid,revised}=reviewedCaptures(board.captures,board.captureReviews);
   const complete=new Set(valid.map(capture=>actionKey(capture.record,capture.kind)));
   const rows=board.rows||[];
   const active=rosterEntries(board);
   const result=new Map();
   for(const row of rows){
     if(!row.id||!row.student||!row.teacher||(teacher&&row.teacher!==teacher)||(date&&row.date>date))continue;
     for(const kind of kinds(row)){
       if(kind==='riskAction')continue;
       const id=actionKey(row.id,kind),done=feedbackDone(id,kind,complete,board.taskDone);
       if(!done||includeDone){
         const revision=revised.get(id);
         result.set(id,{id,record:row.id,kind,checkOnly:kind==='gap',student:row.student,studentId:row.studentId,teacher:row.teacher,date:row.date,
           detail:feedbackText(row,kind),done,revision:!done&&revision?board.captureReviews[revision.id]:null});
       }
     }
   }
   for(const task of board.lessonTasks||[]){
     if(!task.id||!remainingTaskTypes.has(task.type)||!task.title||(teacher&&task.teacher!==teacher)||(date&&task.date>date))continue;
     const student=active.find(row=>row.teacher===task.teacher&&clean(row.studentId)===clean(task.studentId)&&clean(task.studentId));
     const done=board.taskDone?.[task.id]?.status==='done';
     if(student&&(includeDone||!done))result.set('task:'+task.id,{...task,student:student.student,done});
   }
   return [...result.values()].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 }
 const risky=r=>r?.signals?.includes('위험 신호')||false;
 function riskCase(board,risk,captures){
   const guidance=board.riskGuidance?.[risk.id];
   const saved=board.riskReplies?.[risk.id];
   const reply=saved?.guidanceId===(guidance?.id||'')?saved:undefined;
   const candidates=captures||reviewedCaptures(board.captures,board.captureReviews).valid;
   const record=reply?.record;
   const proof=record?candidates.filter(item=>item.record===record.id&&item.kind==='riskAction'):[];
   const approval=reply&&board.riskApprovals?.[reply.id];
   const approved=!!approval&&proof.some(item=>item.id===approval.proofId);
   return {risk,guidance,reply,previousReply:reply?undefined:saved,record,proof,approved};
 }
 const riskFor=(row,risks=[])=>risks.filter(r=>(row.studentId&&r.studentId?r.studentId===row.studentId:r.teacher===row.teacher&&r.student===row.student)&&(!r.date||r.date<=row.date)).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
 const compare=(a,b)=>typeof a==='number'&&typeof b==='number'?a-b:String(a??'').localeCompare(String(b??''),'ko',{numeric:true});
 function sorted(rows,key,direction='asc',value=(r,k)=>r[k]){return rows.map((r,i)=>({r,i})).sort((a,b)=>{const av=value(a.r,key),bv=value(b.r,key);const empty=x=>x===null||x===undefined||x==='';if(empty(av)||empty(bv))return empty(av)&&empty(bv)?a.i-b.i:empty(av)?1:-1;return compare(av,bv)*(direction==='desc'?-1:1)||a.i-b.i;}).map(x=>x.r);}
 function metrics(rows,captures=[],taskDone={}){
   const itemKey=(record,kind)=>JSON.stringify([record,kind]);
   const completed=new Set(captures.map(capture=>itemKey(capture.record,capture.kind)));
   const seen=new Set(), byTeacher=new Map();
   for(const row of rows){
     const teacher=clean(row.teacher)||'담당 미배정';
     const group=byTeacher.get(teacher)||{teacher,students:new Map(),total:0,done:0};
     byTeacher.set(teacher,group);
     const key=studentKey(row);
     const student=group.students.get(key)||{student:row.student,studentId:row.studentId,pending:[]};
     group.students.set(key,student);
     for(const kind of kinds(row)){
       const item=itemKey(row.id,kind);
       if(seen.has(item))continue;
       seen.add(item);
       group.total++;
       if(feedbackDone(item,kind,completed,taskDone))group.done++;
       else student.pending.push({record:row.id,kind,date:row.date,text:feedbackText(row,kind)});
     }
   }
   return [...byTeacher.values()].map(({teacher,students,total,done})=>{
     const pendingStudents=[...students.values()].filter(student=>student.pending.length);
     return {teacher,students:students.size,total,done,missing:total-done,rate:total?Math.round(100*done/total):null,pendingStudents};
   });
 }
 const rosterColumns=['밀당 아이디','학생 이름','담당 선생님','현재 학년','월 시작','화 시작','수 시작','목 시작','월 종료','화 종료','수 종료','목 종료'];
 const clean=value=>String(value??'').trim();
 const studentIdKey=value=>clean(value).toLowerCase();
 const studentKey=row=>row.studentId?'id:'+studentIdKey(row.studentId):JSON.stringify([clean(row.teacher),clean(row.student)]);
 const hellRoom=/지옥\s*방/;
 function regularTimeParts(row){
   if([row.classLabel,row.groupName,row.title,row.type].some(value=>hellRoom.test(clean(value))))return [];
   return clean(row.time).split(/\s+\/\s+|[\r\n;]+/).map(clean).filter(time=>present(time)&&!hellRoom.test(time));
 }
 function regularAttendance(row){
   if([row.classLabel,row.groupName,row.title,row.type].some(value=>hellRoom.test(clean(value))))return '';
   const recorded=clean(row.attendanceTime);
   return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(recorded)?recorded.slice(0,5):'';
 }
 function startTime(value){
   const match=/^([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(clean(value));
   return match?match[1].padStart(2,'0')+':'+match[2]:'';
 }
 const timeSlot=start=>start.slice(0,3)+(Number(start.slice(3))<30?'00':'30');
 function scheduleGroups(rows){
   const groups=new Map();
   for(const row of rows){
     for(const start of row.scheduledStarts){
       const slot=timeSlot(start);
       const group=groups.get(slot)||new Map();
       const previous=group.get(row.key);
       if(!previous||start<previous.scheduledStart)group.set(row.key,{...row,scheduledStart:start});
       groups.set(slot,group);
     }
   }
   return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([slot,group])=>({
     slot,
     students:[...group.values()].sort((a,b)=>a.scheduledStart.localeCompare(b.scheduledStart)||compare(a.student,b.student))
   }));
 }
 const rosterNoteKey=row=>row.studentId?'roster:'+clean(row.studentId):'';

 function csvRecords(text){
   const result=[];
   let record=[],field='',quoted=false;
   const source=text.replace(/^\uFEFF/,'');
   for(let i=0;i<source.length;i++){
     const char=source[i];
     if(char==='"'){
       if(quoted&&source[i+1]==='"'){field+='"';i++;}
       else if(quoted||field==='')quoted=!quoted;
       else throw Error('CSV의 따옴표 형식을 확인해 주세요.');
     }else if(!quoted&&char===','){record.push(field);field='';}
     else if(!quoted&&(char==='\n'||char==='\r')){
       if(char==='\r'&&source[i+1]==='\n')i++;
       result.push([...record,field]);
       record=[];field='';
     }else field+=char;
   }
   if(quoted)throw Error('CSV의 닫는 따옴표를 확인해 주세요.');
   if(record.length||field)result.push([...record,field]);
   return result.filter(row=>row.some(value=>clean(value)));
 }

 function readRosterCsv(text){
   const [header=[],...rows]=csvRecords(text);
   const columns=rosterColumns.map(name=>header.findIndex(value=>clean(value)===name));
   if(columns.slice(0,3).includes(-1))throw Error('담당 선생님, 학생 이름, 밀당 아이디 열이 필요합니다.');
   const students=rows.map(row=>columns.map(index=>clean(row[index])));
   if(!students.length||students.some(row=>!row[0]||!row[1]||!row[2]))throw Error('학생 명단과 필수 열의 빈 값을 확인해 주세요.');
   const keys=new Set(students.map(([id])=>id));
   if(keys.size!==students.length)throw Error('학생 ID가 중복된 행을 정리한 뒤 다시 올려 주세요.');
   return students;
 }

 function dateOnly(value){
   const text=clean(value).slice(0,10);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return '';
   const date=new Date(text+'T00:00:00Z');
   return Number.isNaN(+date)||date.toISOString().slice(0,10)!==text?'':text;
 }
 function expiryDays(end,today){
   end=dateOnly(end);
   today=dateOnly(today);
   return end&&today?(Date.parse(end)-Date.parse(today))/86400000:null;
 }
 function contractIncludes(row,date){
   return (!row.start||row.start<=date)&&(!row.end||date<=row.end);
 }

 function rosterEntries(board){
   const entries=new Map();
   if(board.sources?.payments?.queryId===2595){
     const snapshot=new Map((board.roster?.students||[]).map(row=>[studentIdKey(row[0]),row]));
     for(const row of board.contracts||[]){
       if(String(row.active).toLowerCase()!=='true'||!row.teacher||!row.student||!row.studentId)continue;
       const key=studentKey(row);
       const start=dateOnly(row.start),end=dateOnly(row.end);
       const productGrade=/ (고[123]|중등)(?:, 성인)? 프로그램/.exec(row.product||'')?.[1];
       const summary={...row,start,end,grade:snapshot.get(studentIdKey(row.studentId))?.[3]||productGrade||''};
       const previous=entries.get(key);
       if(!previous||start>previous.start||start===previous.start&&end>previous.end)entries.set(key,summary);
     }
     return [...entries.values()];
   }
   if(board.roster?.students?.length||board.teacherForAccount!==undefined&&board.roster){
     for(const [studentId,student,teacher,grade,...times] of board.roster.students){
       const row={studentId,student,teacher,grade,times};
       entries.set(studentKey(row),row);
     }
     return [...entries.values()];
   }
   for(const row of [...(board.contracts||[]),...(board.activeRows||[])]){
     if(!row.student||!row.teacher||!(row.active===true||row.active==='TRUE'||row.active==='true'||row.stage==='관리진행'))continue;
     const key=studentKey(row);
     if(!entries.has(key))entries.set(key,row);
   }
   if(!entries.size){
     for(const row of board.rows||[])entries.set(studentKey(row),row);
   }
   return [...entries.values()];
 }

 function rosterForDate(board,date){
   const entries=rosterEntries(board), byName=new Map(), byId=new Map();
   for(const entry of entries){
     const nameKey=JSON.stringify([entry.teacher,entry.student]);
     byName.set(nameKey,byName.has(nameKey)?null:entry);
     if(entry.studentId)byId.set(studentIdKey(entry.studentId),entry);
   }
   function matchingEntry(row){
     return row.studentId?byId.get(studentIdKey(row.studentId)):byName.get(JSON.stringify([row.teacher,row.student]));
   }
   const feedbackByStudent=new Map(), riskByStudent=new Map(), flaggedByStudent=new Map(), lmsByStudent=new Map(), attendanceByStudent=new Map(), capturesByRecord=new Map();
   const validCaptures=reviewedCaptures(board.captures,board.captureReviews).valid;
   for(const item of validCaptures){
     const items=capturesByRecord.get(item.record)||[];
     items.push(item);
     capturesByRecord.set(item.record,items);
   }
   for(const item of board.rows||[]){
     const entry=matchingEntry(item);
     if(!entry||item.teacher!==entry.teacher||!item.date||item.date>date)continue;
     const items=feedbackByStudent.get(entry)||[];
     items.push(item);
     feedbackByStudent.set(entry,items);
   }
   for(const item of board.risk||[]){
     const entry=matchingEntry(item);
     if(!entry||item.teacher!==entry.teacher||(item.date&&item.date>date))continue;
     if(risky(item)&&item.id){
       const byId=flaggedByStudent.get(entry)||new Map();
       if(!byId.has(item.id))byId.set(item.id,riskCase(board,item,validCaptures));
       flaggedByStudent.set(entry,byId);
     }
     const previous=riskByStudent.get(entry);
     if(!previous||(item.date||'')>(previous.date||'')||
       ((item.date||'')===(previous.date||'')&&risky(item)))riskByStudent.set(entry,item);
   }
   for(const item of board.lmsRows||[]){
     const entry=byId.get(studentIdKey(item.studentId));
     if(!entry||item.date!==date)continue;
     const actual=regularAttendance(item), previous=attendanceByStudent.get(entry);
     if(actual&&(!previous||actual<previous))attendanceByStudent.set(entry,actual);
     if(!present(item.time))continue;
     const times=lmsByStudent.get(entry)||new Set();
     for(const time of regularTimeParts(item))times.add(time);
     lmsByStudent.set(entry,times);
   }
   const redashWeek=board.sources?.lms?.queryId===2622?new Map(board.lmsRegularWeek||[]):null;
   const contractRoster=board.sources?.payments?.queryId===2595;
   const day=new Date(date+'T12:00:00Z').getUTCDay();
   return entries.map(entry=>{
     const records=(feedbackByStudent.get(entry)||[]).sort((a,b)=>b.date.localeCompare(a.date));
     const latest=records[0], sameDay=records.find(row=>row.date===date);
     const closedByKind=new Map(), pendingFeedback=[];
     for(const record of records){
       for(const kind of kinds(record)){
         if(kind==='riskAction')continue;
         const captures=(capturesByRecord.get(record.id)||[]).filter(item=>item.kind===kind);
         const id=actionKey(record.id,kind),checkOnly=kind==='gap';
         const done=checkOnly?board.taskDone?.[id]?.status==='done':captures.length>0;
         const readId=feedbackReadKey(record.id,kind);
         const acknowledged=board.taskDone?.[readId]?.status==='done';
         const item={id,readId,record,kind,text:feedbackText(record,kind),captures,checkOnly,done,acknowledged};
         if(!done)pendingFeedback.push(item);
         else if(!closedByKind.has(kind))closedByKind.set(kind,item);
       }
     }
     const feedbackItems=[...pendingFeedback,...closedByKind.values()];
     const cases=[...(flaggedByStudent.get(entry)?.values()||[])].sort((a,b)=>(b.risk.date||'').localeCompare(a.risk.date||''));
     const unresolved=cases.filter(item=>!item.approved);
     const riskCases=unresolved.length?unresolved:cases.slice(0,1);
     const lms=lmsByStudent.get(entry), risk=riskByStudent.get(entry);
     const weeklyDay=day>=1&&day<=4;
     const start=weeklyDay?entry.times?.[day-1]:'';
     const end=weeklyDay?entry.times?.[day+3]:'';
     const weekly=/^\d{1,2}:\d{2}/.test(start||'')?(end?start+'–'+end:start):'';
     const recorded=sameDay?regularTimeParts(sameDay).filter(time=>/^\d{1,2}:\d{2}/.test(time)).join(' / '):'';
     const datedStarts=[...new Set([...(lms||[])].map(startTime).filter(Boolean))].sort();
     const weeklyStart=startTime(start);
     const fallbackStarts=!entry.times&&sameDay?.timeSource!=='lms-redash'?
       [...new Set((sameDay?regularTimeParts(sameDay):[]).map(startTime).filter(Boolean))].sort():[];
     // A dated regular lesson is more specific than the recurring LMS week.
     const regularWeek=redashWeek?.get(studentIdKey(entry.studentId))?.[day]||[];
     const allowedDate=!contractRoster||contractIncludes(entry,date);
     const previousStarts=weeklyStart?[weeklyStart]:fallbackStarts;
     const scheduledStarts=!allowedDate?[]:datedStarts.length?datedStarts:redashWeek?regularWeek:previousStarts;
     const scheduledSource=!scheduledStarts.length?'':datedStarts.length?'LMS 날짜별 정규':
       redashWeek?'LMS 요일별 정규':weeklyStart?'정규 시간표':'코다 정규시간';
     const time=redashWeek?scheduledStarts.join(' / '):lms?[...lms].sort().join(' / '):recorded||weekly;
     const timeSource=redashWeek?scheduledSource:lms||recorded&&sameDay?.timeSource==='lms-redash'?
       'LMS 정규시간':recorded?'코다 정규시간':weekly?'정규 예정':'';
     const captureMissing=pendingFeedback.filter(item=>!item.checkOnly).length;
     const noteKey=rosterNoteKey(entry);
     const legacyRecord=records.find(record=>Object.hasOwn(board.notes||{},record.id));
     return {...entry,key:studentKey(entry),noteKey,time,timeSource,scheduledStarts,scheduledSource,attendanceTime:attendanceByStudent.get(entry)||'',onlyHellRoom:!!lms&&!time,risk,riskCases,riskHistory:cases,latest,captureMissing,feedbackItems,
       trait:records.find(record=>present(record.trait))?.trait||'',
       request:records.find(record=>present(record.request))?.request||'',
       legacyNote:legacyRecord?board.notes[legacyRecord.id]:'',legacyNoteDate:legacyRecord?.date};
   });
 }
 return {reviewedCaptures,remainingWork,riskCase,kinds,captureKinds,feedbackText,missing,risky,riskFor,sorted,metrics,readRosterCsv,rosterEntries,rosterForDate,rosterNoteKey,regularTimeParts,scheduleGroups,expiryDays,feedbackReadKey};
})();
