// DOMINION map renderer: static terrain layer (coast, depth, rivers, relief symbols) + border geometry.
// Runs in browser and in Node (for visual verification).
(function(root){
const HSL={plains:[86,32,46],forest:[112,30,31],mountain:[30,7,47],desert:[40,48,62],snow:[200,20,90],lake:[200,45,42]};
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
const hsl=(h,s,l)=>`hsl(${h},${s}%,${Math.max(4,Math.min(97,l))}%)`;
const lerp=(a,b,t)=>a+(b-a)*t, mix=(a,b,t)=>a.map((v,i)=>Math.round(lerp(v,b[i],t)));
const poly=(g,c)=>{g.beginPath();(c.np||c.p).forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();};
// Deterministic organic edge displacement (same polyline for both cells sharing an edge => no gaps).
function ek(a,b){const fw=a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1]),p=fw?a:b,q=fw?b:a,dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy);if(L<8)return[];
  const nx=-dy/L,ny=dx/L,seed=p[0]*131+p[1]*17+q[0]*7+q[1]*3,pts=[.18,.38,.62,.82].map((t,i)=>{const o=(hash(seed+i*5.1)-.5)*L*.30;return[p[0]+dx*t+nx*o,p[1]+dy*t+ny*o];});return fw?pts:pts.reverse();}
function prepare(cells){for(const c of cells){const p=c.p,r=[];for(let i=0;i<p.length-1;i++){r.push(p[i],...ek(p[i],p[i+1]));}c.np=r;}}
function area(c){let a=0;const p=c.p;for(let i=0;i<p.length-1;i++)a+=p[i][0]*p[i+1][1]-p[i+1][0]*p[i][1];return Math.abs(a)/2;}
function depthMap(cells){const d=new Array(cells.length).fill(99),q=[];cells.forEach(c=>{if(c.t!=='ocean'){d[c.id]=0;q.push(c.id);}});
  for(let i=0;i<q.length;i++){const c=cells[q[i]];for(const n of c.nb)if(d[n]>d[c.id]+1){d[n]=d[c.id]+1;q.push(n);}}return d;}
function findRivers(cells){const out=[],used=new Set();
  const src=cells.filter(c=>c.t!=='ocean'&&c.t!=='lake'&&c.e>0.4&&hash(c.id*3.1)<0.35).sort((a,b)=>b.e-a.e).slice(0,26);
  for(const s of src){if(used.has(s.id))continue;const pts=[[s.x,s.y]],seen=new Set([s.id]);let cur=s,ok=false;
    for(let i=0;i<60;i++){let best=null;for(const n of cur.nb){const c=cells[n];if(seen.has(n))continue;if(!best||c.e<best.e)best=c;}
      if(!best||best.e>cur.e+0.025)break;seen.add(best.id);
      if(best.t==='ocean'||best.t==='lake'){pts.push([(cur.x+best.x)/2,(cur.y+best.y)/2]);ok=true;break;}
      pts.push([best.x,best.y]);cur=best;if(used.has(best.id)){ok=true;break;}}
    if(ok&&pts.length>=5){pts.forEach((_,i)=>{});seen.forEach(id=>used.add(id));out.push(pts);}}
  return out;}
function peak(g,x,y,s){g.fillStyle='#7d766b';g.beginPath();g.moveTo(x-s,y+s*.55);g.lineTo(x,y-s);g.lineTo(x+s*.15,y+s*.55);g.closePath();g.fill();
  g.fillStyle='#b4ad9f';g.beginPath();g.moveTo(x,y-s);g.lineTo(x+s,y+s*.55);g.lineTo(x+s*.15,y+s*.55);g.closePath();g.fill();
  g.fillStyle='#f1efe8';g.beginPath();g.moveTo(x,y-s);g.lineTo(x+s*.34,y-s*.4);g.lineTo(x+s*.05,y-s*.52);g.lineTo(x-s*.2,y-s*.36);g.closePath();g.fill();}
function tree(g,x,y,s,conifer){g.fillStyle='rgba(0,0,0,.22)';g.beginPath();g.ellipse(x+s*.3,y+s*.9,s*.9,s*.35,0,0,7);g.fill();
  if(conifer){g.fillStyle='#244a2c';g.beginPath();g.moveTo(x,y-s*1.5);g.lineTo(x+s*.9,y+s*.8);g.lineTo(x-s*.9,y+s*.8);g.closePath();g.fill();g.fillStyle='#2f6338';g.beginPath();g.moveTo(x,y-s*1.5);g.lineTo(x+s*.9,y+s*.8);g.lineTo(x+s*.05,y+s*.8);g.closePath();g.fill();}
  else{g.fillStyle='#2c5a2f';g.beginPath();g.arc(x,y,s,0,7);g.fill();g.fillStyle='#41793f';g.beginPath();g.arc(x-s*.3,y-s*.3,s*.6,0,7);g.fill();}}
function buildStatic(make,cells,W,H,S){
  const cv=make(W*S,H*S),g=cv.getContext('2d');g.setTransform(S,0,0,S,0,0);g.lineJoin='round';g.lineCap='round';
  const dep=depthMap(cells),shallow=[70,150,158],deep=[10,38,60];
  g.fillStyle=`rgb(${deep})`;g.fillRect(0,0,W,H);
  for(const c of cells){if(c.t!=='ocean')continue;const t=Math.min(1,Math.pow((dep[c.id]-1)/7,.7)),j=(hash(c.id)-.5)*5;
    const col=mix(shallow,deep,t).map(v=>Math.max(0,v+j));g.fillStyle=g.strokeStyle=`rgb(${col})`;poly(g,c);g.fill();g.lineWidth=1.4;g.stroke();}
  try{const t=make(W*S,H*S),tg=t.getContext('2d');tg.drawImage(cv,0,0);g.save();g.setTransform(1,0,0,1,0,0);g.filter='blur('+(14*S)+'px)';g.drawImage(t,0,0);g.restore();}catch(e){}
  // wave strokes in open water
  g.strokeStyle='rgba(190,230,235,.09)';g.lineWidth=.9;
  for(let i=0;i<2600;i++){const x=hash(i*1.7)*W,y=hash(i*2.9+5)*H,w=6+hash(i)*10;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+w/2,y-2.5,x+w,y);g.stroke();}
  // coastal glow + land
  for(const [w,a] of [[16,.07],[10,.10],[5,.16]]){g.strokeStyle=`rgba(180,235,235,${a})`;g.lineWidth=w;for(const c of cells)if(c.t!=='ocean'&&c.nb.some(n=>cells[n].t==='ocean')){poly(g,c);g.stroke();}}
  g.fillStyle='rgba(0,0,0,.28)';for(const c of cells)if(c.t!=='ocean'&&c.nb.some(n=>cells[n].t==='ocean')){g.save();g.translate(1.6,2.2);poly(g,c);g.fill();g.restore();}
  const mk=()=>{const t=make(W*S,H*S),x=t.getContext('2d');x.setTransform(S,0,0,S,0,0);x.lineJoin='round';return[t,x];};
  const [Lc,lg]=mk();
  for(const c of cells){if(c.t==='ocean')continue;const [h,s,l]=HSL[c.t],j=(hash(c.id*5.3)-.5)*7;lg.fillStyle=lg.strokeStyle=hsl(h+(hash(c.id)-.5)*8,s,l+j+(c.e-.3)*22);poly(lg,c);lg.fill();lg.lineWidth=1.2;lg.stroke();}
  g.drawImage(Lc,0,0,W,H);
  try{const [Bc,bg]=mk();bg.setTransform(1,0,0,1,0,0);bg.filter='blur('+(6*S)+'px)';bg.drawImage(Lc,0,0);bg.filter='none';
    const [Mc,mg]=mk();mg.fillStyle=mg.strokeStyle='#000';for(const c of cells)if(c.t!=='ocean'){poly(mg,c);mg.fill();mg.lineWidth=1;mg.stroke();}
    bg.globalCompositeOperation='destination-in';bg.setTransform(1,0,0,1,0,0);bg.drawImage(Mc,0,0);g.drawImage(Bc,0,0,W,H);}catch(e){}
  const E=buildEdges(cells),line=pts=>{g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);};
  g.lineWidth=.7;g.strokeStyle='rgba(20,15,5,.09)';g.beginPath();for(const e of E)if(cells[e.c[0]].t!=='ocean'&&cells[e.c[1]].t!=='ocean')line(e.pts);g.stroke();
  g.strokeStyle='rgba(25,18,8,.72)';g.lineWidth=1.5;g.beginPath();for(const e of E)if((cells[e.c[0]].t==='ocean')!==(cells[e.c[1]].t==='ocean'))line(e.pts);g.stroke();
  // rivers
  for(const r of findRivers(cells)){g.strokeStyle='rgba(20,50,70,.5)';g.lineWidth=3.2;trace(g,r);g.strokeStyle='#5fa5c0';g.lineWidth=1.8;trace(g,r);}
  // relief symbols
  for(const c of cells){if(c.t==='ocean'||c.t==='lake')continue;const r=Math.sqrt(area(c)/Math.PI)*.62,id=c.id;
    const pt=i=>{const a=hash(id*9+i)*6.283,d=Math.sqrt(hash(id*7+i*3+1))*r;return[c.x+Math.cos(a)*d,c.y+Math.sin(a)*d];};
    if(c.t==='mountain'){const n=3+Math.floor(hash(id)*3);const pts=Array.from({length:n},(_,i)=>pt(i)).sort((a,b)=>a[1]-b[1]);pts.forEach((q,i)=>peak(g,q[0],q[1],8+hash(id+i)*6));}
    else if(c.t==='forest'){const n=6+Math.floor(hash(id)*5);Array.from({length:n},(_,i)=>pt(i)).sort((a,b)=>a[1]-b[1]).forEach((q,i)=>tree(g,q[0],q[1],3+hash(id+i*2)*1.6,c.y<H*.3));}
    else if(c.t==='snow'){const n=2+Math.floor(hash(id)*3);Array.from({length:n},(_,i)=>pt(i)).forEach((q,i)=>tree(g,q[0],q[1],3.2,true));g.fillStyle='rgba(255,255,255,.5)';for(let i=0;i<8;i++){const q=pt(i+20);g.fillRect(q[0],q[1],1.6,1.6);}}
    else if(c.t==='desert'){g.strokeStyle='rgba(120,85,30,.45)';g.lineWidth=1;for(let i=0;i<4;i++){const q=pt(i);g.beginPath();g.moveTo(q[0]-6,q[1]);g.quadraticCurveTo(q[0],q[1]-4,q[0]+6,q[1]);g.stroke();}}
    else if(c.t==='plains'&&hash(id*2)<.55){g.strokeStyle='rgba(30,70,20,.35)';g.lineWidth=.9;for(let i=0;i<5;i++){const q=pt(i);g.beginPath();g.moveTo(q[0],q[1]);g.lineTo(q[0]-1.5,q[1]-4);g.moveTo(q[0],q[1]);g.lineTo(q[0]+1.5,q[1]-4);g.stroke();}}
    if(hash(id*11)<.045&&c.t!=='snow'&&c.t!=='mountain'){const q=pt(50); // small settlement
      g.fillStyle='rgba(0,0,0,.25)';g.fillRect(q[0]-3,q[1]+3,8,2);g.fillStyle='#d9cdb2';g.fillRect(q[0]-3,q[1]-1,6,4);g.fillStyle='#8a3b2c';g.beginPath();g.moveTo(q[0]-4,q[1]-1);g.lineTo(q[0],q[1]-5);g.lineTo(q[0]+4,q[1]-1);g.fill();}}
  // grain + vignette
  for(let i=0;i<28000;i++){g.fillStyle=hash(i)<.5?'rgba(255,255,255,.035)':'rgba(0,0,0,.05)';g.fillRect(hash(i*1.3)*W,hash(i*2.1+1)*H,1,1);}
  const v=g.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,W*.62);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,10,20,.5)');g.fillStyle=v;g.fillRect(0,0,W,H);
  return cv;}
function trace(g,pts){g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length-1;i++){const m=[(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2];g.quadraticCurveTo(pts[i][0],pts[i][1],m[0],m[1]);}g.lineTo(pts[pts.length-1][0],pts[pts.length-1][1]);g.stroke();}
function buildEdges(cells){const m=new Map();for(const c of cells){const p=c.p;for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1],k=(a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1]))?a+'|'+b:b+'|'+a;let e=m.get(k);if(!e)m.set(k,e={a,b,c:[]});e.c.push(c.id);}}
  return[...m.values()].filter(e=>e.c.length===2).map(e=>{e.pts=[e.a,...ek(e.a,e.b),e.b];return e;});}
const EMB={crown:'M15 70 10 30 35 50 50 20 65 50 90 30 85 70ZM15 77h70v9H15Z',sword:'M46 6h8v54h-8ZM28 60h44v8H28ZM45 68h10v20H45Z',
  tower:'M24 90V28h11v11h8V28h14v11h8V28h11v62ZM42 90V68a8 8 0 0116 0v22Z',star:'M50 6l12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 37l30-3Z',
  moon:'M64 8a42 42 0 100 84 34 34 0 010-84Z',tree:'M50 6 22 48h14L18 72h26v18h12V72h26L64 48h14Z',
  wheel:'M50 10a40 40 0 100 80 40 40 0 000-80Zm0 12a28 28 0 110 56 28 28 0 010-56ZM46 10h8v80h-8ZM10 46h80v8H10Z',
  fleur:'M50 6c12 14 14 28 0 42-14-14-12-28 0-42ZM50 52c-14-5-28 1-36 14 12 0 21 2 29 9l7-5 7 5c8-7 17-9 29-9-8-13-22-19-36-14ZM36 78h28v9H36Z'};
root.MapRender={prepare,buildStatic,buildEdges,EMB,hash,area,HSL};
if(typeof module!=='undefined')module.exports=root.MapRender;
})(typeof window!=='undefined'?window:globalThis);
