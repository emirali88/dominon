// Deterministic procedural world: Voronoi territories over noise-based continents.
const { Delaunay } = require('d3-delaunay');
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function makeNoise(seed){const r=rng(seed),G=64,g=Array.from({length:G*G},()=>r());
  const s=t=>t*t*(3-2*t),v=(x,y)=>g[((y%G+G)%G)*G+((x%G+G)%G)];
  const n=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),fx=s(x-xi),fy=s(y-yi);
    const a=v(xi,yi),b=v(xi+1,yi),c=v(xi,yi+1),d=v(xi+1,yi+1);return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy;};
  return(x,y)=>{let t=0,a=1,f=1,m=0;for(let i=0;i<5;i++){t+=n(x*f,y*f)*a;m+=a;a/=2;f*=2;}return t/m;};}
const W=2000,H=1200;
const P1=['Ald','Bran','Cor','Dun','Eld','Fal','Gar','Hal','Ire','Kel','Lor','Mar','Nor','Orm','Pen','Rav','Sil','Tor','Ul','Val','Wen','Yor'];
const P2=['mere','wick','ford','holt','gard','mont','haven','stead','crest','vale','moor','watch','reach','fell'];
function generate(seed=1337){
  const r=rng(seed),elev=makeNoise(seed),moist=makeNoise(seed+7);
  let pts=[];for(let i=0;i<1500;i++)pts.push([r()*W,r()*H]);
  for(let k=0;k<2;k++){const vor=new Delaunay(Float64Array.from(pts.flat())).voronoi([0,0,W,H]);
    pts=pts.map((p,i)=>{const c=vor.cellPolygon(i);if(!c)return p;let x=0,y=0;c.slice(0,-1).forEach(q=>{x+=q[0];y+=q[1];});return[x/(c.length-1),y/(c.length-1)];});}
  const vor=new Delaunay(Float64Array.from(pts.flat())).voronoi([0,0,W,H]);
  const cells=pts.map((p,i)=>{
    const nx=p[0]/W*2-1,ny=p[1]/H*2-1,mask=1-Math.pow(Math.max(Math.abs(nx),Math.abs(ny)),4)*1.05;
    const e=(elev(p[0]/175+3,p[1]/175)-0.5)*1.7*Math.min(1,mask+.15)+0.17*mask+0.02+(elev(p[0]/80+9,p[1]/80)-0.5)*0.14;
    const m=moist(p[0]/200+50,p[1]/200),lat=p[1]/H;
    let t;
    if(e<0.12)t='ocean'; else if(e<0.15)t='lake'; else if(e>0.5)t='mountain';
    else if(lat<0.14||lat>0.9)t='snow'; else if(m<0.38&&e<0.5)t='desert'; else if(m>0.52)t='forest'; else t='plains';
    return{id:i,x:+p[0].toFixed(1),y:+p[1].toFixed(1),e:+e.toFixed(3),terrain:t,poly:vor.cellPolygon(i).map(q=>[Math.round(q[0]),Math.round(q[1])])};});
  // lakes only if enclosed by land: otherwise treat as ocean
  const del=new Delaunay(Float64Array.from(pts.flat()));
  cells.forEach(c=>{c.nb=[...del.neighbors(c.id)];});
  cells.forEach(c=>{if(c.terrain==='lake'&&c.nb.some(n=>cells[n].terrain==='ocean'))c.terrain='ocean';});
  const prod={plains:{food:6,gold:2,wood:1,stone:0,iron:0},forest:{food:2,gold:1,wood:7,stone:1,iron:0},mountain:{food:0,gold:2,wood:1,stone:5,iron:6},
    desert:{food:0,gold:4,wood:0,stone:3,iron:1},snow:{food:1,gold:1,wood:2,stone:2,iron:3},lake:{food:4,gold:3,wood:0,stone:0,iron:0}};
  cells.forEach(c=>{c.land=!['ocean'].includes(c.terrain);
    if(c.land){c.name=P1[Math.floor(r()*P1.length)]+P2[Math.floor(r()*P2.length)];
      c.pop=Math.floor(200+r()*800);c.defense=Math.round((c.terrain==='mountain'?4:c.terrain==='forest'?2.5:1.5)*10+r()*10)/10;
      c.strategic=Math.floor(1+r()*5);c.res=prod[c.terrain];}});
  return{seed,W,H,cells};
}
module.exports={generate};
