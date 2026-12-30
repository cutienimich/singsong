{
const $=i=>document.getElementById(i),esc=t=>(t+'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const LIB={pyodide:'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/',ort:'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/',tess:'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js',vrv:'https://cdn.jsdelivr.net/npm/verovio@6.4.1/dist/verovio-toolkit-wasm.js'};
const MODELS=[['segnet_308-3296ccd40960f90ca6ab9c035cca945675d30a0f_argmax',28.7],['staff_relations_pdmx2-cc40992a36690003f7ed2bebe197016f19242fa6',.8],['staff_pieces_h1-165e413e0edb2d8d2486e2bface8f345e6641ec9',.7],['numbers_v1',7.1],['encoder_pytorch_model_617-b37c78a93962ecd3b4d64c17c1e4e9452e695497',26.4],['decoder_pytorch_model_617-b37c78a93962ecd3b4d64c17c1e4e9452e695497',47.3]].map(([n,s])=>({n:n+'.onnx',s}));
let wanted=false,blob=null,engine=null,tk=null,xml='',sys=[],tempoFound=0,hist=[],pickd=null,verses=[];

// ---- Photo in ----
const fail=t=>{$('oops').textContent=t;$('oops').hidden=false;$('work').hidden=true;$('go').disabled=false;$('pick').hidden=false};
function blur(cv){ // how crisp the lines are, on a fixed width
  const w=1200,h=Math.round(cv.height*w/cv.width),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(cv,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);for(let i=0;i<g.length;i++)g[i]=.3*d[i*4]+.59*d[i*4+1]+.11*d[i*4+2];
  let s=0,q=0,n=0;for(let y=1;y<h-1;y++)for(let i=y*w+1;i<y*w+w-1;i++){const v=g[i-1]+g[i+1]+g[i-w]+g[i+w]-4*g[i];s+=v;q+=v*v;n++}return q/n-(s/n)**2;
}
async function take(f){
  if(!f)return;$('oops').hidden=true;$('done').hidden=true;
  try{
    const im=await createImageBitmap(f,{imageOrientation:'from-image'}),k=Math.min(1,2700/Math.max(im.width,im.height)),cv=document.createElement('canvas');cv.width=Math.round(im.width*k);cv.height=Math.round(im.height*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
    const s=blur(cv);blob=await new Promise(r=>cv.toBlob(r,'image/png'));$('shot').src=$('shot2').src=URL.createObjectURL(blob);
    const small=Math.min(im.width,im.height)<1000;window.__sharp=s;
    $('sharp').className=s<60||small?'warn':'note';
    $('sharp').textContent=small?'Maliit ang photo, kaya malamang magkamali ang basa. Ipadala ang original, hindi galing sa Messenger.':s<60?'Malabo ang photo. Kunan ulit: mas maliwanag, hindi gumagalaw, malinis ang lens. Puwede pa ring basahin, pero asahan ang mali.':'Malinaw ang photo. Puwede nang basahin.';
    $('go').textContent=s<60||small?'Basahin pa rin':'Basahin';$('look').hidden=false;$('look').scrollIntoView({block:'nearest'});
    if(self.crossOriginIsolated&&!engine&&await caches.match(new URL('models/'+MODELS[5].n,location.href).href).catch(()=>0))load().catch(()=>{}); // already downloaded: get ready while the user checks the photo
  }catch(e){fail('Hindi mabuksan ang photo. JPG o PNG ang gamitin.')}
}
$('cam').onchange=$('file').onchange=e=>{take(e.target.files[0]);e.target.value=''};
$('sample').onclick=async()=>take(await(await fetch('sample.jpg')).blob());

// ---- Engine: Python in one worker, AI models in another ----
const stage=(t,p,s)=>{$('stage').textContent=t;if(p!=null)$('bar').firstElementChild.style.width=Math.round(p*100)+'%';$('sub').textContent=s||''};
function load(){
  return engine=engine||new Promise((ok,no)=>{
    const ctl=new SharedArrayBuffer(1<<20),data=new SharedArrayBuffer(192<<20),ch=new MessageChannel(),o=new Worker('ort-worker.js'),p=new Worker('py-worker.js',{type:'module'});
    const got={},all=MODELS.reduce((a,m)=>a+m.s,0);let r1=0,r2=0;const bad=m=>{o.terminate();p.terminate();engine=null;no(Error(m))};
    const tick=()=>{if(r1&&r2)return ok({p,o});if(!wanted)return;const mb=Object.values(got).reduce((a,b)=>a+b,0)/1e6;stage(r1?'Inihahanda ang tagabasa…':'Kinukuha ang tagabasa…',Math.min(1,mb/all)*.3,r1?'':`${Math.round(mb)} sa ${Math.round(all)} MB. Sa susunod, hindi na ito uulitin.`)};
    o.onmessage=e=>{const m=e.data;if(m.error)return bad(m.error);if(m.model)got[m.model]=m.got;if(m.ready)r1=1;tick()};
    p.onmessage=e=>{const m=e.data;if(m.error)return bad(m.error);if(m.ready)r2=1;tick()};
    o.onerror=p.onerror=e=>bad(e.message||'worker');
    o.postMessage({init:1,ctl,data,port:ch.port1,ort:LIB.ort,models:MODELS.map(m=>m.n),threads:Math.max(1,Math.min(8,(navigator.hardwareConcurrency||2)>4?navigator.hardwareConcurrency-2:navigator.hardwareConcurrency||2))},[ch.port1]);
    p.postMessage({init:1,ctl,data,port:ch.port2,pyodide:LIB.pyodide},[ch.port2]);
  });
}
const script=u=>new Promise((y,n)=>{const s=document.createElement('script');s.crossOrigin='anonymous';s.src=u;s.onload=y;s.onerror=()=>{s.remove();n(Error('net'))};document.head.append(s)});
async function read(){
  const{p}=await load(),b=new Uint8Array(await blob.arrayBuffer());let staves=0,t0=Date.now();
  const clock=setInterval(()=>{$('sub').textContent=`${Math.round((Date.now()-t0)/1000)} segundo. Huwag isara ang pahinang ito.`},1000);
  let text=null;
  try{return await new Promise((ok,no)=>{
    p.onmessage=e=>{const m=e.data;
      if(m.step==='staff')stage('Hinahanap ang mga staff…',.33);
      if(m.step==='notes'){staves=m.n;stage('Binabasa ang mga nota…',.5)}
      if(m.staff&&staves)stage(`Binabasa ang nota: staff ${Math.min(m.staff,staves)} sa ${staves}`,.5+.3*(m.staff-1)/staves);
      if(m.text)text={strips:m.strips,job:words(m.strips,m.head).catch(e=>{console.warn('lyrics',e);return null})};
      if(m.error)no(Error(m.error));if(m.xml)ok({xml:m.xml,...text})};
    p.postMessage({image:b,fast:$('fast').checked});
  })}finally{clearInterval(clock)}
}
async function words(strips,head){
  if(!window.Tesseract)await script(LIB.tess);
  const w=await Tesseract.createWorker(['fil','eng'],1,window.TESS||{});const out=[];
  const flat=d=>(d.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
  try{
    await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
    for(let i=0;i<strips.length;i++){out.push(flat((await w.recognize(new Blob([strips[i].png],{type:'image/png'}),{},{blocks:true})).data))}
    await w.setParameters({tessedit_pageseg_mode:'11'});const h=flat((await w.recognize(new Blob([head],{type:'image/png'}),{},{blocks:true})).data);
    return{out,h};
  }finally{w.terminate()}
}
function topInfo(h){ // title = the biggest line; tempo = "= 80"
  const L=[];for(const w of h.filter(w=>w.confidence>40&&/[\p{L}\d=]/u.test(w.text))){const y=(w.bbox.y0+w.bbox.y1)/2,H=w.bbox.y1-w.bbox.y0,l=L.find(l=>Math.abs(l.y-y)<H*.6);l?l.w.push(w):L.push({y,w:[w]})}
  let best=null;for(const l of L){l.w.sort((a,b)=>a.bbox.x0-b.bbox.x0);l.t=l.w.map(w=>w.text).join(' ').trim();const hs=l.w.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b);l.h=hs[hs.length>>1];if((l.t.match(/\p{L}/gu)||[]).length>=4&&!/=\s*\d/.test(l.t)&&(!best||l.h>best.h*1.12))best=l}
  const m=/[=:]\s*(\d{2,3})\b/.exec(L.map(l=>l.t).join('  '));return{title:best?best.t.replace(/^\d+\s+|\s+\d+$/g,'').slice(0,80):'',tempo:m&&+m[1]>=30&&+m[1]<=240?+m[1]:0};
}

// ---- Words to notes ----
const parse=t=>new DOMParser().parseFromString(t,'text/xml'),ser=d=>new XMLSerializer().serializeToString(d),q=(e,n)=>[...e.children].find(c=>c.localName===n);
function prepare(raw){ // stable ids and photo positions
  const d=parse(raw);let i=0;for(const n of d.querySelectorAll('note')){n.setAttribute('id','n'+i++);const c=[...n.childNodes].find(x=>x.nodeType===8&&/imgpos/.test(x.data))||(n.previousSibling&&n.previousSibling.nodeType===8?n.previousSibling:null),m=c&&/(-?[\d.]+),\s*(-?[\d.]+)/.exec(c.data);if(m)n.setAttribute('data-p',m[1]+','+m[2])}return ser(d);
}
function melody(d){ // first note of each chord in the top staff
  const P=d.querySelector('part');return[...P.querySelectorAll('note')].filter(n=>q(n,'pitch')&&!q(n,'chord')&&!q(n,'grace')&&(!q(n,'staff')||q(n,'staff').textContent==='1')&&(!q(n,'voice')||q(n,'voice').textContent==='1')).map(n=>{const[x,y]=(n.getAttribute('data-p')||'').split(',').map(Number);return{n,x,y}}).filter(m=>m.x>=0);
}
function setWord(d,n,t,more,was){for(const l of[...n.children].filter(c=>c.localName==='lyric'))l.remove();if(!t)return;const l=d.createElement('lyric'),s=d.createElement('syllabic'),x=d.createElement('text');l.setAttribute('number','1');s.textContent=was?(more?'middle':'end'):(more?'begin':'single');x.textContent=t;l.append(s,x);n.append(l)}
function sing(k){ // write verse k into the score
  const d=parse(xml);for(const l of d.querySelectorAll('lyric'))l.remove();
  if(k>=0){const M=melody(d);let was=false;sys.forEach((s,i)=>{const N=M.filter(m=>m.y>=s.y0&&m.y<=s.y1).sort((a,b)=>a.x-b.x);if(!s.rows.length||!N.length)return;const r=s.rows[Math.min(k,s.rows.length-1)];
    const got=new Map(Lyrics.match(r.s,N.map(m=>m.x),s.unit*1.6).map(([a,b])=>[a,b]));r.s.forEach((y,j)=>{if(got.has(j))setWord(d,N[got.get(j)].n,y.t,y.more,was);was=!!y.more})})}
  xml=ser(d);
}

// ---- Result, with fixes ----
async function engrave(){
  if(!tk){await script(LIB.vrv);for(let i=0;i<400&&!tk;i++){try{tk=new verovio.toolkit()}catch(e){await new Promise(r=>setTimeout(r,50))}}}
}
function show(){
  const w=Math.max(320,$('score').clientWidth-4);tk.setOptions({inputFrom:'xml',scale:36,pageWidth:Math.round(Math.max(w,520)*100/36),pageHeight:60000,adjustPageHeight:true,header:'none',footer:'none',breaks:'auto',spacingNonLinear:.55,pageMarginLeft:20,pageMarginRight:20});
  tk.loadData(xml);const d=new DOMParser().parseFromString(tk.renderToSVG(1),'image/svg+xml').documentElement;d.querySelectorAll('script,foreignObject,image').forEach(e=>e.remove());const hh=parseFloat(d.getAttribute('height')),ww=parseFloat(d.getAttribute('width'));d.setAttribute('viewBox',`0 0 ${ww} ${hh}`);$('score').replaceChildren(document.importNode(d,true));
  let s;try{s=Score.parse(xml)}catch(e){s=null}
  const N=s?s.line(s.best).notes.length:0;$('sum').textContent=s?`${s.measures.length} measure, ${N} nota sa melody.`+(verses.length?` ${verses.length} hanay ng lyrics ang nakita.`:' Walang nabasang lyrics.'):'Walang nota.';
  const W=s?s.warnings:['Walang nabasang nota.'];$('warn').hidden=!W.length;$('warn').innerHTML='<ul>'+W.map(t=>`<li>${esc(t)}</li>`).join('')+'</ul>';mark();return s;
}
const LEN=[['whole',0,4],['half',1,3],['half',0,2],['quarter',1,1.5],['quarter',0,1],['eighth',1,.75],['eighth',0,.5],['16th',0,.25]],LN=['4 beat','3 beat','2 beat','1 1/2 beat','1 beat','3/4 beat','1/2 beat','1/4 beat'];
$('len').innerHTML=LN.map((t,i)=>`<option value="${i}">${t}</option>`).join('');
const cur=d=>pickd&&[...d.querySelectorAll('note')].find(n=>n.getAttribute('id')===pickd);
function mark(){
  $('score').querySelectorAll('.sel').forEach(e=>e.classList.remove('sel'));const e=pickd&&document.getElementById(pickd),n=e&&cur(parse(xml)),p=n&&q(n,'pitch');$('edit').hidden=!p&&!hist.length;
  $('edit').querySelectorAll('button:not([data-e=undo]),input,select').forEach(b=>b.disabled=!p);$('edit').querySelector('[data-e=undo]').disabled=!hist.length;if(!p){$('what').textContent='';return}
  e.classList.add('sel');const a=+(q(p,'alter')?.textContent||0);$('what').textContent=q(p,'step').textContent+(a>0?'♯':a<0?'♭':'')+q(p,'octave').textContent;
  const ty=q(n,'type')?.textContent,dt=[...n.children].filter(c=>c.localName==='dot').length;$('len').value=LEN.findIndex(l=>l[0]===ty&&l[1]===dt);$('word').value=q(n,'lyric')?.querySelector('text')?.textContent||'';
}
function change(f){const d=parse(xml),n=cur(d);if(!n)return;hist.push(xml);f(d,n);xml=ser(d);show()}
const put=(d,n,name,v,before)=>{let e=q(n,name);if(!e){e=d.createElement(name);const b=before&&[...n.children].find(c=>before.includes(c.localName));b?n.insertBefore(e,b):n.append(e)}e.textContent=v;return e};
function keyAlter(d,n,step){let f=0;const P=n.closest('part');for(const k of P.querySelectorAll('key > fifths'))if(k.compareDocumentPosition(n)&4)f=+k.textContent;const S='FCGDAEB';return f>0&&S.indexOf(step)<f?1:f<0&&S.indexOf(step)>=7+f?-1:0}
function alter(d,n,a){const p=q(n,'pitch'),s=q(p,'step').textContent;q(p,'alter')?.remove();if(a){const e=d.createElement('alter');e.textContent=a;p.insertBefore(e,q(p,'octave'))}q(n,'accidental')?.remove();if(a!==keyAlter(d,n,s))put(d,n,'accidental',a>0?'sharp':a<0?'flat':'natural',['time-modification','stem','notehead','staff','beam','notations','lyric'])}
$('edit').onclick=e=>{const k=e.target.dataset.e;if(!k)return;
  if(k==='undo'){if(hist.length){xml=hist.pop();show()}return}
  change((d,n)=>{const p=q(n,'pitch');if(k==='up'||k==='down'){const S='CDEFGAB',i=S.indexOf(q(p,'step').textContent)+7*+q(p,'octave').textContent+(k==='up'?1:-1);q(p,'step').textContent=S[i%7];q(p,'octave').textContent=Math.floor(i/7);alter(d,n,keyAlter(d,n,S[i%7]))}
    else if(k==='rest'){const nx=n.nextElementSibling;if(q(n,'chord'))n.remove();else if(nx&&nx.localName==='note'&&q(nx,'chord')){q(nx,'chord').remove();n.remove()}else{p.replaceWith(d.createElement('rest'));for(const t of['accidental','lyric','tie','stem','beam','notations'])for(const c of[...n.children].filter(c=>c.localName===t))c.remove()}pickd=null}
    else alter(d,n,{sharp:1,flat:-1,nat:0}[k])})};
$('len').onchange=()=>change((d,n)=>{const[t,dots,b]=LEN[+$('len').value];let v=1;for(const x of n.closest('part').querySelectorAll('divisions'))if(x.compareDocumentPosition(n)&4)v=+x.textContent;
  let g=n;while(q(g,'chord'))g=g.previousElementSibling;for(;;){const dur=b*v;if(dur%1){for(const x of n.closest('part').querySelectorAll('divisions,duration'))x.textContent=+x.textContent*4;v*=4}put(d,g,'duration',b*v);for(const c of[...g.children].filter(c=>['dot','beam','time-modification'].includes(c.localName)))c.remove();const ty=put(d,g,'type',t,['dot','accidental','stem','staff','notations','lyric']);if(dots)ty.after(d.createElement('dot'));const nx=g.nextElementSibling;if(!nx||nx.localName!=='note'||!q(nx,'chord'))break;g=nx}});
$('word').onchange=()=>change((d,n)=>{const v=$('word').value.trim();setWord(d,n,v.replace(/-+$/,''),/-$/.test(v),false)});
$('score').onclick=e=>{const g=e.target.closest('g.note');pickd=g?g.id:null;mark()};
$('verse').onchange=()=>{hist.push(xml);sing(+$('verse').value);show()};
$('again').onclick=()=>{$('done').hidden=$('look').hidden=true;$('pick').hidden=false;scrollTo(0,0)};

$('go').onclick=async()=>{
  if(!self.crossOriginIsolated||typeof SharedArrayBuffer==='undefined')return fail('Hindi kaya ng browser na ito ang pagbasa ng photo. Subukan ang bagong Chrome, Edge, o Safari.');
  $('go').disabled=true;$('oops').hidden=$('done').hidden=true;$('pick').hidden=true;$('work').hidden=false;wanted=true;stage('Kinukuha ang tagabasa…',0);$('work').scrollIntoView({block:'nearest'});
  try{
    const r=await read();xml=prepare(r.xml);sys=r.strips.map(s=>({...s,rows:[]}));verses=[];hist=[];pickd=null;let top={title:'',tempo:0};
    stage('Tinatapos ang lyrics…',.9);const o=await r.job;if(o){o.out.forEach((w,i)=>sys[i].rows=Lyrics.rows(w,sys[i]));top=topInfo(o.h)}
    const C={};sys.forEach(s=>C[s.rows.length]=(C[s.rows.length]||0)+1);const n=+Object.keys(C).filter(k=>+k).sort((a,b)=>C[b]-C[a]||b-a)[0]||0;
    verses=[...Array(n)].map((_,k)=>{const s=sys.find(s=>s.rows.length===n);return s.rows[k].s.map(y=>y.t+(y.more?'':' ')).join('').trim().slice(0,40)});
    $('verse').innerHTML=verses.map((t,i)=>`<option value="${i}">${i+1}. ${esc(t)}…</option>`).join('')+'<option value="-1">Walang lyrics</option>';$('vf').hidden=!n;
    if(n)sing(0);$('title').value=top.title||'';$('tempo').value=(top.tempo>140&&/<beat-type>8</.test(xml)?Math.round(top.tempo/2):top.tempo)||90; // in x/8 time a big number counts eighth notes
    
    stage('Iginuguhit…',.98);await engrave();$('work').hidden=true;$('done').hidden=false;show();$('done').scrollIntoView();
  }catch(e){console.warn(e);const m=e.message||'';
    fail(m==='nostaff'?'Walang nakitang staff sa photo. Lapitan ang pahina, at siguraduhing kita ang 5 guhit.':/memory|allocation|RangeError/i.test(m)?'Kinapos sa memory ang device. Isara ang ibang app, o subukan sa computer.':/fetch|net|model \d/i.test(m)?'Naputol ang download. Tingnan ang internet, saka ulitin.':'Hindi nabasa ang photo. Subukan ang mas malinaw na kuha.')}
  finally{$('go').disabled=false}
};
// ---- Over to SingSong ----
$('use').onclick=async()=>{
  const d=parse(xml),t=Math.max(30,Math.min(240,+$('tempo').value||90)),m=d.querySelector('part > measure');for(const s of d.querySelectorAll('sound[tempo], metronome'))(s.closest('direction')||s).remove();
  const dir=d.createElement('direction');const dt=d.createElement('direction-type'),mt=d.createElement('metronome'),bu=d.createElement('beat-unit'),pm=d.createElement('per-minute'),so=d.createElement('sound');bu.textContent='quarter';pm.textContent=t;mt.append(bu,pm);dt.append(mt);so.setAttribute('tempo',t);dir.append(dt,so);const at=q(m,'attributes');at?at.after(dir):m.prepend(dir);
  for(const n of d.querySelectorAll('[data-p]'))n.removeAttribute('data-p');
  try{const out=ser(d);Score.parse(out);const rec={id:'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),title:$('title').value.trim()||'Kinunan na sheet',xml:out,added:Date.now()};
    const me=localStorage.getItem('in');if(me&&me!=='1'){rec.own=me;rec.dirty=Date.now()}
    await new Promise((y,n)=>{const r=indexedDB.open('singsong',2);r.onupgradeneeded=()=>{for(const n of['songs','takes'])if(!r.result.objectStoreNames.contains(n))r.result.createObjectStore(n,{keyPath:'id'})};r.onerror=()=>n(r.error);r.onsuccess=()=>{const t=r.result.transaction('songs','readwrite');t.objectStore('songs').put(rec);t.oncomplete=y;t.onerror=()=>n(t.error)}});
    localStorage.lastSong=rec.id;location.href='../#awit'}
  catch(e){fail(e.user?e.message:'Hindi ma-save ang kanta sa browser na ito.')}
};
}
