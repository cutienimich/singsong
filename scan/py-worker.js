// Runs homr (Python) in the browser with Pyodide.
let ctl,data,port,py;
self.ortCall=(meta,arrays)=>{const c=new Int32Array(ctl);Atomics.store(c,0,0);port.postMessage({meta:JSON.parse(meta),arrays:arrays.map(a=>a.slice())});Atomics.wait(c,0,0);return new TextDecoder().decode(new Uint8Array(ctl,16,c[1]).slice())};
self.ortRead=(at,n)=>new Uint8Array(data,at,n).slice();
const text=async u=>{const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);return r.text()};
onmessage=async e=>{const m=e.data;
  try{
    if(m.init){({ctl,data,port}=m);
      const{loadPyodide}=await import(m.pyodide+'pyodide.mjs');py=await loadPyodide({indexURL:m.pyodide});
      await py.loadPackage(['numpy','opencv-python','typing-extensions','pillow'],{messageCallback:()=>{}});
      py.unpackArchive(await(await fetch('homr.zip')).arrayBuffer(),'zip');
      py.setStdout({batched:()=>{}});py.setStderr({batched:s=>{const k=/Running TrOmr inference on staff image (\d+)/.exec(s);if(k)postMessage({staff:+k[1]+1})}});
      py.runPython(await text('shim.py'));py.FS.writeFile('reader.py',await text('reader.py'));py.runPython('import reader');postMessage({ready:1});return}
    py.FS.writeFile('/tmp/page.png',m.image);
    const step=(s,n,st,h)=>{if(s==='text'){const g=st.toJs({dict_converter:Object.fromEntries});postMessage({text:1,strips:g.map(x=>({...x,png:new Uint8Array(x.png)})),head:new Uint8Array(h.toJs())})}else postMessage({step:s,n})},f=py.globals.get('reader')||py.pyimport('reader'),r=f.read_sheet('/tmp/page.png',step,!!m.fast);
    postMessage({xml:r});
  }catch(err){const s=String(err);postMessage({error:/NoStaffDetected/.test(s)?'nostaff':s.slice(-900)})}};
