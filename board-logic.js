'use strict';
globalThis.PTBoard=(()=>{
 const present=v=>typeof v==='string'&&v.trim()!==''&&v.trim()!=='-';
 const gapIssue=value=>present(value)&&lessonRule(value)===lessonRules[0];
 function feedbackText(row,kind){
   const issues=row.issues||[];
   if(kind==='gap')return issues.some(gapIssue)?'수업 중 공백에 신경 써 주세요':'';
   if(kind==='class')return issues.filter(value=>present(value)&&!gapIssue(value)).join(' · ');
   return row[kind];
 }
 const kinds=row=>['pre','first','class','gap','request','written','riskAction'].filter(kind=>present(feedbackText(row,kind)));
 const captureKinds=row=>kinds(row).filter(kind=>kind!=='gap');
 const lessonRules=[
   {labels:['20분 이상 공백','공백','수업 중 공백'],finding:'20분 이상 수업 중 공백',advice:'수업 중 공백에 신경 써 주세요. 학생에게 풀 문항과 예상 시간을 먼저 알려 주세요. 예정 시간이 지나면 어디까지 풀었는지 묻고, 막혔다면 다음 한 단계를 안내해 주세요.'},
   {labels:['알림 무대응','알림'],finding:'학습 시간 초과 알림 후 대응 기록 없음',advice:'알림이 온 문항에서 학생이 어디까지 풀었는지 먼저 물어봐 주세요. 막혔으면 힌트 하나를 주고, 계속 풀고 있다면 추가 시간과 다시 확인할 시점을 알려 주세요.'},
   {labels:['부정적 감정','불편 표현'],finding:'학생이 어렵거나 불편하다고 말함',advice:'학생이 어렵거나 불편하다고 말한 부분을 먼저 확인해 주세요. 해당 문항을 한 단계씩 같이 풀거나, 학생과 설명 속도·난이도를 조율해 주세요.'},
   {labels:['확인 후 칭찬','풀이 확인'],finding:'풀이 확인 또는 칭찬 보완 필요',advice:'학생이 세운 식과 풀이를 먼저 확인해 주세요. 고칠 부분은 어느 단계인지 짚고, 잘한 부분은 어떤 풀이가 좋았는지 구체적으로 알려 주세요.'},
   {labels:['요구사항 기억 안 됨','요청 누락'],finding:'학생이 앞서 요청한 내용이 반영되지 않음',advice:'학생이 처음 요청한 설명 범위나 방식을 다시 확인해 주세요. 이번 수업에서 반영할 내용을 알려 주고, 실제로 요청한 순서나 방식에 맞춰 설명해 주세요.'},
   {labels:['약속 미이행','약속 누락'],finding:'학생과 약속한 내용이 처리되지 않음',advice:'함께 보기로 한 문항이나 보내 주기로 한 자료를 이번 수업에서 먼저 처리해 주세요. 당장 어렵다면 언제 처리할지 학생에게 알려 주세요.'},
 ];
 const lessonRule=label=>lessonRules.find(rule=>rule.labels.includes(String(label??'').trim()));
 const contactAdvice={
   pre:'학생이나 학부모가 상담에서 요청한 내용을 확인하고, 첫 수업에서 무엇부터 진행할지 안내해 주세요.',
   first:'첫 수업에서 한 내용, 학생이 잘한 점이나 어려워한 점, 다음 수업에서 할 일을 구체적으로 전달해 주세요.',
 };
 const riskRules=new Map([
   ['단답률 80% 이상','“이해했어?” 대신 “어떤 식을 세웠어?”처럼 풀이를 말할 수 있는 질문을 해 주세요. 학생 답변을 듣고 이해한 단계와 막힌 단계를 확인해 주세요.'],
   ['자발 질문·요청 없음','풀이 중간에 먼저 말을 걸어 주세요. “식 세우기와 계산 중 어디가 더 어려웠어?”처럼 답하기 쉬운 질문을 하고, 도움이 필요한 부분을 확인해 주세요.'],
   ['학생 주도 조기 종료','다음 수업 시작 때 일찍 마친 이유를 짧게 확인해 주세요. 이어서 할 문항이나 과제를 정하고, 일정 조정이 필요하면 다음 진행 방법을 학생과 합의해 주세요.'],
 ]);
 const distinctText=items=>[...new Set(items.filter(present))];
 function activeRiskSignals(risk){
   if(Array.isArray(risk.evidence?.signals))return risk.evidence.signals.filter(signal=>signal.status==='위험 신호');
   return [...riskRules.keys()].flatMap((label,index)=>risk.signals?.[index]==='위험 신호'?[{label,status:'위험 신호'}]:[]);
 }
 function defaultRiskAdvice(risk){
   const advice=distinctText(activeRiskSignals(risk).map(signal=>riskRules.get(signal.label)));
   return advice.length?advice.join('\n\n'):(risk.next||'');
 }
 const missing=(row,captures=[])=>captureKinds(row).filter(k=>!captures.some(c=>c.record===row.id&&c.kind===k));
 const actionKey=(record,kind)=>JSON.stringify([record,kind]);
 function defaultFeedbackAdvice(record,kind){
   if(kind==='gap')return lessonRules[0].advice;
   if(kind==='written'||kind==='riskAction')return feedbackText(record,kind)||'';
   if(Object.hasOwn(contactAdvice,kind))return contactAdvice[kind];
   const observations=(Array.isArray(record.evidence)?record.evidence:[]).filter(observation=>observation.kind===kind);
   const labels=observations.map(observation=>observation.category);
   if(kind==='class')labels.push(...(record.issues||[]).filter(value=>present(value)&&!gapIssue(value)));
   const advice=distinctText(labels.map(label=>lessonRule(label)?.advice));
   if(kind==='request'&&!advice.length)
     return '학생이 요청한 내용을 확인하고, 이번 수업에서 무엇을 반영할지 알려 주세요. 바로 처리하기 어렵다면 가능한 시간을 학생에게 안내해 주세요.';
   return advice.join('\n\n');
 }
 function feedbackAdvice(board,record,kind){
   return board.feedbackGuidance?.[actionKey(record.id,kind)]?.text||defaultFeedbackAdvice(record,kind);
 }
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
   for(const risk of board.risk||[]){
     if(!risk.id||!risky(risk)||(teacher&&risk.teacher!==teacher)||(date&&risk.date>date))continue;
     const matches=active.filter(row=>row.teacher===risk.teacher&&
       (risk.studentId?studentIdKey(row.studentId)===studentIdKey(risk.studentId):row.student===risk.student));
     if(matches.length!==1)continue;
     const item=riskCase(board,risk,valid,revised);
     if(!item.approved||includeDone)result.set('risk:'+risk.id,{id:'risk:'+risk.id,riskId:risk.id,kind:'riskAction',
       date:risk.date,teacher:risk.teacher,student:risk.student,studentId:risk.studentId,
       detail:item.guidance?.text||defaultRiskAdvice(risk),done:item.approved,revision:item.revision});
   }
   return [...result.values()].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 }
 const risky=r=>r?.signals?.includes('위험 신호')||false;
 function riskCase(board,risk,captures,revised){
   const guidance=board.riskGuidance?.[risk.id];
   const saved=board.riskReplies?.[risk.id];
   const reply=saved?.guidanceId===(guidance?.id||'')?saved:undefined;
   const reviews=captures&&revised?{valid:captures,revised}:reviewedCaptures(board.captures,board.captureReviews);
   const candidates=reviews.valid;
   const record=reply?.record;
   const proof=record?candidates.filter(item=>item.record===record.id&&item.kind==='riskAction'):[];
   const approval=reply&&board.riskApprovals?.[reply.id];
   const approved=!!approval&&proof.some(item=>item.id===approval.proofId);
   const returned=record&&!proof.length&&reviews.revised.get(actionKey(record.id,'riskAction'));
   const revision=returned?board.captureReviews?.[returned.id]:null;
   return {risk,guidance,reply,previousReply:reply?undefined:saved,record,proof,approved,revision};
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
 const renewalStages=[
   {days:15,kind:'renewal15',title:'15일 전 소통',recipient:'학생',tasks:['지난 2주간 수업이 어땠는지 학생에게 물어봐 주세요.','학생의 답변을 확인해 주세요.','답변에 나온 내용을 짚어 다음 수업에서 유지·조정할 점을 안내하거나 필요한 내용을 추가로 물어봐 주세요.']},
   {days:7,kind:'renewal7',title:'7일 전 소통',recipient:'학생',tasks:['학생에게 수업을 연장할 의사가 있는지 확인해 주세요.']},
   {days:3,kind:'renewal3',title:'3일 전 소통',recipient:'학부모',tasks:['학부모에게 수업 연장 의사를 확인해 주세요.','해당 학생의 연장 결제 링크를 안내해 주세요.']},
 ];
 const renewalGrading={
   renewal15:[['experience','지난 2주 수업 경험 묻기',10],['reply','학생 답변 확인',10],['followup','답변에 맞춘 후속 대응',10]],
   renewal7:[['intent','학생 연장 의사 질문',15],['next','회신 기한 또는 다음 확인 안내',10],['onTime','기한 내 발송',5]],
   renewal3:[['intent','학부모 연장 의사 질문',15],['link','연장 결제 링크 발송',15],['purpose','링크 용도 안내',5],['onTime','기한 내 발송',5]],
 };
 function renewalCaptureIds(captures,record,kind){
   return [...new Set((captures||[]).filter(c=>c.record===record&&c.kind===kind).map(c=>c.id))].sort();
 }
 function renewalLinkException(board,record){
   return (board.captures||[]).some(c=>c.record===record&&c.kind==='renewal3'&&
     board.captureReviews?.[c.id]?.status==='approved'&&board.captureReviews[c.id].renewalLinkException===true);
 }
 function renewalGrade(board,record,kind){
   const ids=renewalCaptureIds(board.captures,record,kind);
   if(!ids.length)return {status:'missing'};
   const grade=board.renewalGrades?.[actionKey(record,kind)];
   const linkException=kind==='renewal3'&&renewalLinkException(board,record);
   if(!grade||grade.v!==1||grade.linkException!==linkException||
       JSON.stringify(grade.captureIds)!==JSON.stringify(ids))return {status:grade?'regrade':'queued'};
   return grade;
 }
 const renewalPredictions={'likely':'연장 예상','unlikely':'미연장 예상','talking':'소통중'};
 function renewalRecordId(row){
   return 'renewal:'+JSON.stringify([studentIdKey(row.studentId),clean(row.contractId)||dateOnly(row.end)]);
 }
 function renewalTarget(end,days){
   return new Date(Date.parse(end)-days*86400000).toISOString().slice(0,10);
 }
 function renewalEntries(board,today){
   const cases=new Map();
   const currentContracts=(board.contracts||[]).filter(contract=>!dateOnly(contract.start)||dateOnly(contract.start)<=today);
   for(const row of rosterEntries({...board,contracts:currentContracts})){
     const end=dateOnly(row.end);
     if(!end||!row.studentId)continue;
     const record=renewalRecordId(row);
     const calculation=dateOnly(row.calculation);
     const dueDate=calculation?renewalTarget(calculation,-1):end;
     if(end>=today&&(!row.start||row.start<=today))cases.set(record,{...row,id:record,end,dueDate,outstanding:false});
   }
   for(const row of board.renewalReceivables||[]){
     const end=dateOnly(row.end);
     if(!end||!row.studentId||!row.student||!row.teacher)continue;
     const id=renewalRecordId(row);
     const previous=cases.get(id);
     cases.set(id,{...row,...previous,id,end,dueDate:dateOnly(row.dueDate),outstanding:true});
   }
   return [...cases.values()].map(row=>({
     ...row,dueDate:row.dueDate||row.end,daysLeft:expiryDays(row.end,today),
     prediction:board.renewalPredictions?.[row.id]?.status||'',
   })).sort((a,b)=>a.end.localeCompare(b.end)||compare(a.student,b.student));
 }
 function renewalOwnedRecords(board,teacher){
   const current=new Map(rosterEntries(board).filter(row=>row.studentId).map(row=>[studentIdKey(row.studentId),row.teacher]));
   const records=[...Object.values(board.renewalCases||{}),...(board.renewalReceivables||[])];
   return records.filter(row=>row.studentId&&(current.get(studentIdKey(row.studentId))||row.teacher)===teacher)
     .map(row=>row.id||renewalRecordId(row));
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
   const {valid:validCaptures,revised}=reviewedCaptures(board.captures,board.captureReviews);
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
       if(!byId.has(item.id))byId.set(item.id,riskCase(board,item,validCaptures,revised));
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
         const returned=!done&&revised.get(id);
         const item={id,readId,record,kind,text:feedbackText(record,kind),captures,checkOnly,done,acknowledged,
           revision:returned?board.captureReviews?.[returned.id]:null};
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
 return {renewalEntries,renewalOwnedRecords,renewalStages,renewalGrading,renewalCaptureIds,renewalLinkException,renewalGrade,renewalPredictions,renewalTarget,renewalRecordId,
   reviewedCaptures,remainingWork,riskCase,kinds,captureKinds,feedbackText,feedbackAdvice,defaultFeedbackAdvice,lessonRule,
   activeRiskSignals,defaultRiskAdvice,actionKey,missing,risky,riskFor,sorted,metrics,readRosterCsv,rosterEntries,rosterForDate,rosterNoteKey,
   regularTimeParts,scheduleGroups,expiryDays,feedbackReadKey};
})();
