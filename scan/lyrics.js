// Puts the printed words under the right notes. Works on positions only: where each word sits, and where each note sits.
window.Lyrics=(()=>{
  const LET=/[\p{L}]/u,med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]||0;
  // OCR words of one strip -> rows of syllables {t, x, more}
  function rows(words,strip){
    const w=words.filter(q=>q.text.trim()).map(q=>({t:q.text.trim(),c:q.confidence,x0:q.bbox.x0,x1:q.bbox.x1,y:(q.bbox.y0+q.bbox.y1)/2,h:q.bbox.y1-q.bbox.y0,s:(q.symbols||[]).map(s=>({t:s.text,x:(s.bbox.x0+s.bbox.x1)/2}))}));
    const H=med(w.filter(q=>LET.test(q.t)&&q.c>50).map(q=>q.h))||20,R=[];
    for(const q of w.sort((a,b)=>a.y-b.y)){if(q.h>H*2||q.c<20)continue;const r=R.find(r=>Math.abs(r.y-q.y)<H*.62);if(r){r.w.push(q);r.y=r.y+(q.y-r.y)/r.w.length}else R.push({y:q.y,w:[q]})}
    return R.sort((a,b)=>a.y-b.y).map(r=>{
      const D=(strip.dash||[]).filter(d=>Math.abs(d[1]-r.y)<H*.4).map(d=>d[0]).sort((a,b)=>a-b),P=[];
      for(const q of r.w.sort((a,b)=>a.x0-b.x0)){
        const n=q.t.length,S=q.s.length?q.s:[...q.t].map((t,i)=>({t,x:q.x0+(i+.5)*(q.x1-q.x0)/n}));let cur=null,last=null;
        for(const s of S){
          if(/^[-–—_~=]+$/.test(s.t)){if(cur)cur.more=true;cur=null;last=s.x;continue}
          if(cur&&last!=null&&D.some(d=>d>last&&d<s.x)){cur.more=true;cur=null}
          const t=(q.t.replace(/[.,!?]/g,'')==='|'?'I':s.t).replace(/[|\[\]{}<>*#“”"‘]/g,'');if(!t){last=s.x;continue}
          if(!cur)P.push(cur={t:'',x0:s.x,x1:s.x,c:q.c});cur.t+=t;cur.x1=s.x;last=s.x}
      }
      const out=[];for(const p of P){if(/^\d+[.,:]?$/.test(p.t))continue;if(!LET.test(p.t))continue;out.push({t:p.t,x0:p.x0,x1:p.x1,c:p.c,more:!!p.more})}
      out.forEach((p,i)=>{const n=out[i+1];if(n&&D.some(d=>d>p.x1&&d<n.x0))p.more=true;p.x=strip.x0+(p.x0+p.x1)/2/strip.k});
      const L=out.reduce((a,q)=>a+q.t.length,0);return{y:r.y,s:out,c:L?out.reduce((a,q)=>a+q.c*q.t.length,0)/L:0};
    }).filter(r=>r.s.length>=2&&r.c>58&&r.s.reduce((a,q)=>a+q.t.length,0)>=5);
  }
  // Keep the order; a syllable may not share a note; notes may be left without words (slurs)
  function match(sy,nx,unit){
    let best=null;const n=sy.length,m=nx.length;
    for(let off=-2;off<=2;off+=.5){
      const D=[...Array(n+1)].map(()=>new Float64Array(m+1)),B=[...Array(n+1)].map(()=>new Uint8Array(m+1));
      for(let i=1;i<=n;i++){D[i][0]=i*7;B[i][0]=1}for(let j=1;j<=m;j++){D[0][j]=j*1.1;B[0][j]=2}
      for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){const d=Math.abs(sy[i-1].x-nx[j-1]-off*unit)/unit,a=D[i-1][j-1]+Math.min(d*d*.25,20),b=D[i-1][j]+7,c=D[i][j-1]+1.1;
        if(a<=b&&a<=c){D[i][j]=a;B[i][j]=0}else if(c<=b){D[i][j]=c;B[i][j]=2}else{D[i][j]=b;B[i][j]=1}}
      const cost=D[n][m]+Math.abs(off)*.2;
      if(!best||cost<best.cost){const p=[];let i=n,j=m;while(i||j){const b=B[i][j];if(b===0){p.push([i-1,j-1]);i--;j--}else if(b===1)i--;else j--}best={cost,p:p.reverse()}}
    }
    return best.p;
  }
  return{rows,match};
})();
