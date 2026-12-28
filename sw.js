const CACHE='tanuja-beats-v1';
const FILES=[
  './','./index.html','./style.css','./script.js','./manifest.json',
  './assets/icons/icon-192.png','./assets/icons/icon-512.png','./assets/icons/icon-maskable.png',
  './assets/covers/midnight.jpg','./assets/covers/sunrise.jpg','./assets/covers/afterglow.jpg',
  './assets/audio/midnight.mp3','./assets/audio/sunrise.mp3','./assets/audio/afterglow.mp3'
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('tanuja-beats-')&&key!==CACHE).map(key=>caches.delete(key)))));
  self.clients.claim();
});
// Audio elements use byte-range requests for seeking. Offline playback serves
// the matching bytes from cached MP3 files rather than returning the whole file.
async function cachedAudio(request,cached){
  const range=request.headers.get('range');
  if(!range)return cached;
  const body=await cached.arrayBuffer();
  const size=body.byteLength;
  const match=range.match(/^bytes=(\d*)-(\d*)$/);
  if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
  if(start>=size||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  return new Response(body.slice(start,end+1),{status:206,headers:{
    'Content-Type':'audio/mpeg','Content-Length':String(end-start+1),
    'Content-Range':'bytes '+start+'-'+end+'/'+size,'Accept-Ranges':'bytes'
  }});
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  if(request.mode==='navigate'){event.respondWith(fetch(request).catch(()=>caches.match('./index.html')));return;}
  event.respondWith(caches.match(request).then(cached=>{
    if(cached&&new URL(request.url).pathname.endsWith('.mp3'))return cachedAudio(request,cached);
    return cached||fetch(request);
  }));
});
