'use strict';
const CACHE='pt-shell-fcba1a66b9692743';
const BASE=new URL('./',self.location.href).pathname;const FILES=['','style.css','board-logic.js','site-config.js','sheet-client.js','app.js'].map(file=>BASE+file);
const allowed=request=>request.method==='GET'&&new URL(request.url).origin===self.location.origin&&!new URL(request.url).search&&FILES.includes(new URL(request.url).pathname);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>Promise.all(FILES.map(async url=>{const response=await fetch(new Request(url,{cache:'reload'}));if(!response.ok)throw Error('화면 파일 준비 실패');await cache.put(url,response);}))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('pt-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(!allowed(event.request))return;event.respondWith(caches.open(CACHE).then(async cache=>{const hit=await cache.match(event.request);if(hit)return hit;const response=await fetch(event.request);if(response.ok)await cache.put(event.request,response.clone());return response;}));});
