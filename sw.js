'use strict';
const CACHE='pt-shell-4e5f7ec998000703';
const BASE=new URL('./',self.location.href).pathname;const FILES=['','style.css','board-logic.js','site-config.js','sheet-client.js','app.js'].map(file=>BASE+file);
const allowed=request=>request.method==='GET'&&new URL(request.url).origin===self.location.origin&&!new URL(request.url).search&&FILES.includes(new URL(request.url).pathname);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>Promise.all(FILES.map(async url=>{const response=await fetch(new Request(url,{cache:'reload'}));if(!response.ok)throw Error('화면 파일 준비 실패');await cache.put(url,response);}))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('pt-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
async function servePublicFile(request){
  const cache=await caches.open(CACHE);
  const saved=await cache.match(request);
  const isScreen=new URL(request.url).pathname===FILES[0];
  if(saved&&!isScreen)return saved;

  let response;
  try{
    response=await fetch(request,isScreen?{cache:'no-cache'}:undefined);
  }catch(error){
    if(saved)return saved;
    throw error;
  }
  if(response.ok){
    await cache.put(request,response.clone()).catch(()=>{});
  }else if(response.status>=500&&saved){
    return saved;
  }
  return response;
}

self.addEventListener('fetch',event=>{
  if(allowed(event.request))event.respondWith(servePublicFile(event.request));
});

self.addEventListener('push',event=>{
  event.waitUntil(self.registration.showNotification('지옥PT 수업 알림',{
    body:'수업 중 확인할 학생이 있습니다. 로그인한 사이트에서 특이사항을 확인해 주세요.',
    tag:'pt-class-status'
  }));
});
self.addEventListener('notificationclick',event=>{
  if(event.notification.tag!=='pt-class-status')return;
  event.notification.close();
  const url=new URL(self.registration.scope);
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
    const site=clients.find(client=>new URL(client.url).pathname===url.pathname);
    if(site)return site.focus();
    return self.clients.openWindow(url.href);
  }));
});
