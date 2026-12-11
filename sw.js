'use strict';
const CACHE='pt-shell-1e548f3e4f0d6a42';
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
