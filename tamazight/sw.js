// Offline support. Generated with the site: the two names change whenever the lessons or the sound change.
const SHELL='tz-shell-5d45f0eb1b',SOUND='tz-sound-14d0bdd305',FONTS='tz-fonts',FILES=["./", "course.json", "words.json", "clips.json", "voice.json", "drill.json", "mt.json", "app.webmanifest", "icon-192.png"];
const base=new URL('./',self.location).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('tz-')&&![SHELL,SOUND,FONTS].includes(k))await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='have')e.waitUntil(caches.open(SOUND).then(c=>c.keys()).then(k=>e.ports[0].postMessage(k.map(r=>r.url.slice(base.length)))))});
// audio players ask for parts of a file, so cut the part from the saved whole
async function sound(req,url){const c=await caches.open(SOUND);let r=await c.match(url);if(!r){r=await fetch(url+'?v='+SOUND.slice(9));if(r.status!==200)return r;try{await c.put(url,r.clone())}catch(e){}}
 const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range')||'');if(!m)return r;const b=await r.arrayBuffer(),n=b.byteLength,s=+m[1],t=m[2]?Math.min(+m[2],n-1):n-1;
 if(s>=n)return new Response(null,{status:416,headers:{'content-range':`bytes */${n}`}});
 return new Response(b.slice(s,t+1),{status:206,headers:{'content-type':'audio/mpeg','accept-ranges':'bytes','content-range':`bytes ${s}-${t}/${n}`,'content-length':String(t-s+1)}})}
async function font(req){const c=await caches.open(FONTS),k=await c.match(req.url);if(k)return k;const r=await fetch(req.url,{mode:'cors',credentials:'omit'});if(r.ok)c.put(req.url,r.clone()).catch(()=>{});return r}
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;const u=q.url.split(/[?#]/)[0];
 if(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(q.url))return e.respondWith(font(q));
 if(!u.startsWith(base))return;const p=u.slice(base.length);if(/^(audio|voice)\/[^/]+\.mp3$/.test(p))return e.respondWith(sound(q,u));
 if(q.mode==='navigate'&&(p===''||p==='index.html'))return e.respondWith(caches.open(SHELL).then(c=>c.match(base)).then(r=>r||fetch(q)));
 if(FILES.includes(p))e.respondWith(caches.open(SHELL).then(c=>c.match(u)).then(r=>r||fetch(q)))});
