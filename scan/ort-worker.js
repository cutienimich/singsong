// Runs homr's AI models with onnxruntime-web. Results go back through shared memory, so Python can wait for them.
let ctl,data,sess={},kept={},next=1,ready;
const T={float32:Float32Array,int64:BigInt64Array,int32:Int32Array,uint8:Uint8Array,bool:Uint8Array};
const reply=o=>{const s=new TextEncoder().encode(JSON.stringify(o));new Uint8Array(ctl,16,s.length).set(s);const c=new Int32Array(ctl);c[1]=s.length;Atomics.store(c,0,1);Atomics.notify(c,0)};
const fetchModel=async n=>{const url=new URL('models/'+n,location.href).href;let c=null;try{c=await caches.open('singsong-models-1')}catch(e){}
  let r=c&&await c.match(url);if(!r){r=await fetch(url);if(!r.ok)throw Error('model '+r.status);if(c)try{await c.put(url,r.clone())}catch(e){}}
  const total=+r.headers.get('content-length')||0,rd=r.body.getReader(),parts=[];let got=0;
  for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;postMessage({model:n,got,total})}
  const b=new Uint8Array(got);let at=0;for(const p of parts){b.set(p,at);at+=p.length}return b};
onmessage=async e=>{const m=e.data;if(!m.init)return;
  ({ctl,data}=m);
  try{
    importScripts(URL.createObjectURL(new Blob([await(await fetch(m.ort+'ort.wasm.min.js')).text()],{type:'text/javascript'})));
    ort.env.wasm.wasmPaths=m.ort;ort.env.wasm.numThreads=m.threads;ort.env.logLevel='error';
    const files={};await Promise.all(m.models.map(async n=>{files[n]=await fetchModel(n)}));
    for(const n of m.models){sess[n]=await ort.InferenceSession.create(files[n],{executionProviders:['wasm'],graphOptimizationLevel:'all'});delete files[n]}
    m.port.onmessage=go;postMessage({ready:1});
  }catch(err){postMessage({error:String(err&&err.message||err)})}};
async function go(e){const{meta,arrays}=e.data;
  try{
    const s=sess[meta.model];if(!s)throw Error('no model '+meta.model);if(meta.op==='load')return reply({ok:1});
    const f={},used=[];
    for(const[n,v]of Object.entries(meta.inputs)){if(v.handle){f[n]=kept[v.handle];used.push(v.handle)}else{const u=arrays[v.i];f[n]=new ort.Tensor(v.type,new T[v.type](u.buffer,u.byteOffset,u.byteLength/T[v.type].BYTES_PER_ELEMENT),v.dims)}}
    // The decoder is handed the page again for every note. That part never changes, so do not copy it back out each time.
    const same={},ask=meta.outputs||s.outputNames,step=meta.inputs.cache_len?Number(f.cache_len.data[0]):0;
    if(step>1)for(const n of ask){const i='cache_in'+n.slice(9);if(n.startsWith('cache_out')&&f[i]&&f[i].dims[2]>1000)same[n]=meta.inputs[i].handle}
    const r=await s.run(f,ask.filter(n=>!same[n])),stay=new Set(Object.values(same));for(const h of used)if(!stay.has(h))delete kept[h];
    let at=0;const outputs=[];
    for(const n of ask){if(same[n]){outputs.push({handle:same[n]});continue}const x=r[n];if(n.startsWith('cache_out')){kept[next]=x;outputs.push({handle:next++});continue}
      const u=new Uint8Array(x.data.buffer,x.data.byteOffset,x.data.byteLength);if(at+u.length>data.byteLength)throw Error('too large');
      new Uint8Array(data,at,u.length).set(u);outputs.push({at,bytes:u.length,type:x.type,dims:[...x.dims]});at+=u.length+(-u.length&7)}
    reply({outputs});
  }catch(err){reply({error:String(err&&err.message||err)})}}
