'use strict';
globalThis.PTBoard=(()=>{
 const present=v=>typeof v==='string'&&v.trim()!==''&&v.trim()!=='-';
 const kinds=row=>['pre','first','class','request'].filter(k=>k==='class'?!!row.issues?.length:present(row[k]));
 const missing=(row,captures=[])=>kinds(row).filter(k=>!captures.some(c=>c.record===row.id&&c.kind===k));
 const risky=r=>r?.signals?.includes('위험 신호')||false;
 const riskFor=(row,risks=[])=>risks.filter(r=>(row.studentId&&r.studentId?r.studentId===row.studentId:r.teacher===row.teacher&&r.student===row.student)&&(!r.date||r.date<=row.date)).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
 const compare=(a,b)=>typeof a==='number'&&typeof b==='number'?a-b:String(a??'').localeCompare(String(b??''),'ko',{numeric:true});
 function sorted(rows,key,direction='asc',value=(r,k)=>r[k]){return rows.map((r,i)=>({r,i})).sort((a,b)=>{const av=value(a.r,key),bv=value(b.r,key);const empty=x=>x===null||x===undefined||x==='';if(empty(av)||empty(bv))return empty(av)&&empty(bv)?a.i-b.i:empty(av)?1:-1;return compare(av,bv)*(direction==='desc'?-1:1)||a.i-b.i;}).map(x=>x.r);}
 function metrics(rows,captures=[]){const byTeacher=new Map();for(const row of rows){const m=byTeacher.get(row.teacher)||{teacher:row.teacher,students:0,total:0,done:0,missing:0};const total=kinds(row).length,left=missing(row,captures).length;m.students++;m.total+=total;m.done+=total-left;m.missing+=left;byTeacher.set(row.teacher,m);}return [...byTeacher.values()].map(m=>({...m,rate:m.total?Math.round(m.done/m.total*100):null}));}
 return {kinds,missing,risky,riskFor,sorted,metrics};
})();
