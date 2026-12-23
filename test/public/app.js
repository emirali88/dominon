'use strict';
const $=s=>document.querySelector(s),MR=window.MapRender;
const TN={plains:'Ova',forest:'Orman',mountain:'Dağlık',desert:'Çöl',snow:'Karlık',lake:'Göl',ocean:'Deniz'};
const TBG={plains:'linear-gradient(135deg,#6d8f3d,#34522a)',forest:'linear-gradient(135deg,#2f5a35,#142c1a)',mountain:'linear-gradient(135deg,#8a8377,#3d3a35)',desert:'linear-gradient(135deg,#d2b06b,#8d6a2f)',snow:'linear-gradient(135deg,#dfe9ee,#7e94a3)',lake:'linear-gradient(135deg,#3b7fa5,#17405c)'};
const RN={gold:'Altın',food:'Yiyecek',wood:'Odun',stone:'Taş',iron:'Demir'},RES=Object.keys(RN),PATS=['solid','horizontal','vertical','diagonal','cross','chevron','quarters','saltire'],EMBS=Object.keys(MR.EMB);
const RCOL={gold:'#e0b84a',food:'#7fb04a',wood:'#8a5a2b',stone:'#9aa0a6',iron:'#b0463a'};
const ic=(n,c='')=>`<svg class="ic ${c}"><use href="#i-${n}"/></svg>`,fmt=n=>Math.floor(n).toLocaleString('tr-TR'),sgn=n=>(n>=0?'+':'−')+fmt(Math.abs(n));
let world=null,cells=[],stat=null,edges=[],kingdoms={},owner={},state=null,defs=null,ws=null,selected=null,hover=null,mode='political',viewName='world',pickSel=null,authMode='login',rankRows=null,gotState=false;
let battlePending=false;
let dpr=devicePixelRatio||1,V={x:0,y:0,k:1},T={x:0,y:0,k:1},fitK=1,raf=0,borderPaths=new Map(),klabels=[],chatUnread=0;
const api=(u,b)=>fetch(u,{method:b?'POST':'GET',headers:{'Content-Type':'application/json'},body:b&&JSON.stringify(b)}).then(async r=>({ok:r.ok,status:r.status,...await r.json().catch(()=>({}))}));
const show=id=>['loading','create','game'].forEach(x=>$('#'+x).classList.toggle('hidden',x!==id));
const toast=(t,ok)=>{const e=$('#toast');e.textContent=t;e.className='show'+(ok?' ok':'');clearTimeout(toast.t);toast.t=setTimeout(()=>e.className='',3200);};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fatal=m=>{const f=$('#fatal');f.textContent='Hata: '+m;f.classList.remove('hidden');console.error(m);};
addEventListener('error',e=>fatal(e.message+(e.filename?' ('+e.filename.split('/').pop()+':'+e.lineno+')':'')));
addEventListener('unhandledrejection',e=>fatal(e.reason&&e.reason.message||String(e.reason)));
const prog=(p,t)=>{$('#lbar').style.width=p+'%';if(t)$('#ltxt').textContent=t;};
/* ---------- flags ---------- */
function drawFlag(c,k){const w=c.width,h=c.height,g=c.getContext('2d',{willReadFrequently:true});g.clearRect(0,0,w,h);g.save();g.fillStyle=k.color1;g.fillRect(0,0,w,h);g.fillStyle=k.color2;
  switch(k.pattern){case'horizontal':g.fillRect(0,h/2,w,h/2);break;case'vertical':g.fillRect(w/2,0,w/2,h);break;case'diagonal':g.beginPath();g.moveTo(w,0);g.lineTo(w,h);g.lineTo(0,h);g.fill();break;
   case'cross':g.fillRect(w*.38,0,w*.24,h);g.fillRect(0,h*.38,w,h*.24);break;case'chevron':g.beginPath();g.moveTo(0,0);g.lineTo(w*.5,h*.5);g.lineTo(0,h);g.lineTo(0,h*.76);g.lineTo(w*.26,h*.5);g.lineTo(0,h*.24);g.fill();break;
   case'quarters':g.fillRect(0,0,w/2,h/2);g.fillRect(w/2,h/2,w/2,h/2);break;case'saltire':g.lineWidth=h*.2;g.strokeStyle=k.color2;g.beginPath();g.moveTo(0,0);g.lineTo(w,h);g.moveTo(w,0);g.lineTo(0,h);g.stroke();break;}
  const px=g.getImageData(w>>1,(h>>1)+Math.round(h*.18),1,1).data,lum=(px[0]*.3+px[1]*.59+px[2]*.11)/255;
  const s=Math.min(w,h)*.55/100;g.translate(w/2-50*s,h/2-50*s);g.scale(s,s);const p=new Path2D(MR.EMB[k.emblem]||MR.EMB.crown);
  g.fillStyle=lum>.55?'#1a130c':'#f3e9cf';g.fill(p,'evenodd');g.lineWidth=2;g.strokeStyle='rgba(0,0,0,.5)';g.stroke(p);g.restore();
  const sh=g.createLinearGradient(0,0,w,h);sh.addColorStop(0,'rgba(255,255,255,.18)');sh.addColorStop(.5,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=sh;g.fillRect(0,0,w,h);
  g.strokeStyle='rgba(0,0,0,.8)';g.lineWidth=2;g.strokeRect(1,1,w-2,h-2);g.strokeStyle='rgba(232,201,135,.7)';g.lineWidth=1;g.strokeRect(2.5,2.5,w-5,h-5);}
const flagHTML=(k,w=34,h=22)=>`<canvas class="fl" data-k="${k.id}" width="${w*2}" height="${h*2}" style="width:${w}px;height:${h}px"></canvas>`;
const paintFlags=()=>document.querySelectorAll('canvas.fl').forEach(c=>{const k=kingdoms[c.dataset.k];if(k)drawFlag(c,k);});
/* ---------- boot ---------- */
let me=null;
async function boot(){show('loading');prog(10,'Oturum açılıyor…');
  if(location.protocol==='file:')return fatal('Dosyayı çift tıklayarak açmayın: terminalde "npm start" çalıştırıp http://localhost:3000 adresini açın.');
  try{let r=await api('/api/me');if(!r.ok){const g=await api('/api/guest',{});if(!g.ok)return fatal(g.error||'Hesap oluşturulamadı.');r=await api('/api/me');}
    me=r.user;
    if(!world){prog(35,'Dünya haritası yükleniyor…');const w=await api('/api/world');world=w;cells=w.cells;MR.prepare(cells);
      cells.forEach(c=>{c.land=c.t!=='ocean';c.r=Math.sqrt(MR.area(c)/Math.PI);c.path=new Path2D();c.np.forEach((q,i)=>i?c.path.lineTo(q[0],q[1]):c.path.moveTo(q[0],q[1]));c.path.closePath();c.dom=c.res?Object.entries(c.res).sort((a,b)=>b[1]-a[1])[0][0]:null;});
      await new Promise(r=>setTimeout(r,30));prog(70,'Kıtalar çiziliyor…');await new Promise(r=>setTimeout(r,30));
      const mapImage=new Image();mapImage.src='/assets/world-map.png.png';await new Promise((resolve,reject)=>{mapImage.onload=resolve;mapImage.onerror=()=>reject(new Error('Ana harita görseli yüklenemedi: '+mapImage.src));});stat=document.createElement('canvas');stat.width=world.W*1.5;stat.height=world.H*1.5;const mapCtx=stat.getContext('2d');mapCtx.imageSmoothingEnabled=true;mapCtx.imageSmoothingQuality='high';mapCtx.drawImage(mapImage,0,0,stat.width,stat.height);edges=MR.buildEdges(cells);}
    prog(95,'Krallığa bağlanılıyor…');connect(r.hasKingdom);}
  catch(x){fatal('Sunucuya ulaşılamadı. PowerShell\'de "npm start" çalışıyor mu? ('+x.message+')');}}
let reconnectDelay=1200,reconnectTimer=null;
function connect(has){
 if(ws&&(ws.readyState===WebSocket.CONNECTING||ws.readyState===WebSocket.OPEN))return;
 const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);ws=socket;
 const waitTimer=setTimeout(()=>{if(socket.readyState!==WebSocket.OPEN&&!gotState)toast('Sunucu yanıt vermiyor; yeniden deneniyor.');},12000);
 socket.onopen=()=>{clearTimeout(waitTimer);reconnectDelay=1200;};
 socket.onmessage=e=>{try{onMsg(JSON.parse(e.data));}catch(err){console.error('Geçersiz sunucu mesajı',err);}};
 socket.onerror=()=>{};
 socket.onclose=()=>{
  clearTimeout(waitTimer);
  if(state||!$('#game').classList.contains('hidden'))toast('Bağlantı koptu, yeniden bağlanılıyor…');
  clearTimeout(reconnectTimer);const delay=reconnectDelay;reconnectDelay=Math.min(30000,Math.round(reconnectDelay*1.7));
  reconnectTimer=setTimeout(()=>connect(true),delay);
 };
}
const send=o=>ws&&ws.readyState===1&&ws.send(JSON.stringify(o));
let roadPath=null;
function recalcOwners(){borderPaths=new Map();roadPath=new Path2D();
  for(const e of edges){const[a,b]=e.c,oa=owner[a],ob=owner[b];if(oa===ob)continue;for(const o of[oa,ob]){if(!o)continue;let p=borderPaths.get(o);if(!p)borderPaths.set(o,p=new Path2D());p.moveTo(e.pts[0][0],e.pts[0][1]);for(let i=1;i<e.pts.length;i++)p.lineTo(e.pts[i][0],e.pts[i][1]);}}
  const acc={};for(const id in owner){const o=owner[id],c=cells[id];(acc[o]=acc[o]||{x:0,y:0,n:0});acc[o].x+=c.x;acc[o].y+=c.y;acc[o].n++;
    for(const n of c.nb)if(n>c.id&&owner[n]===o){const d=cells[n],mx=(c.x+d.x)/2+(MR.hash(c.id*3+n)-.5)*14,my=(c.y+d.y)/2+(MR.hash(n*5+c.id)-.5)*14;roadPath.moveTo(c.x,c.y);roadPath.quadraticCurveTo(mx,my,d.x,d.y);}}
  klabels=Object.entries(acc).map(([o,a])=>({k:kingdoms[o],x:a.x/a.n,y:a.y/a.n,n:a.n})).filter(l=>l.k);}
function onMsg(m){switch(m.type){
 case'defs':defs=m;break;
 case'world':kingdoms={};m.kingdoms.forEach(k=>kingdoms[k.id]=k);owner={};m.ownership.forEach(o=>owner[o.id]=o.owner_id);recalcOwners();$('#onl').textContent='● '+m.online+' çevrimiçi';if(!$('#create').classList.contains('hidden'))drawPick();paintFlags();redraw();break;
 case'ownership':m.changes.forEach(c=>owner[c.id]=c.owner_id);recalcOwners();redraw();renderSel();break;
 case'battle_result':showBattleScene(m.battle);break;
 case'state':gotState=1;state=m.state;if(!state){show('create');initCreate();drawPick();return;}
   kingdoms[state.kingdom.id]=state.kingdom;
   if($('#game').classList.contains('hidden')){show('game');buildRail();buildModes();sizeCanvas();focusCell(state.kingdom.capital_id,3.2,true);}
   renderTop();renderSel();if(viewName!=='world'&&viewName!=='settings')renderView();else if(viewName==='settings'&&setTab==='codes')renderView();redraw();break;
 case'online':$('#onl').textContent='● '+m.n+' çevrimiçi';break;
 case'chat_history':$('#chat').innerHTML='';m.msgs.forEach(addChat);chatUnread=0;break;
 case'chat':addChat(m.msg);if($('#chatbox').classList.contains('hidden')){chatUnread++;$('#badge').classList.remove('hidden');}break;
 case'saved':toast('Kaydedildi.',true);if(m.what==='profile'){me.name=m.name;me.bio=m.bio;if(m.avatar!==undefined)me.avatar=m.avatar;pendAv=undefined;if(state)renderTop();}else{pendImg=undefined;profWant='own';send({type:'profile',kingdom_id:state.kingdom.id});}break;
 case'profile':if(profWant==='own'&&state&&m.data.kingdom.id===state.kingdom.id){profWant=null;ownImage=m.data.kingdom.image;if(viewName==='settings')renderView();}else showProfile(m.data);break;
 case'rankings':rankRows=m.rows;if(viewName==='rank')renderView();break;
 case'cheat_result':toast(m.active?'Tüm kaynaklar sınırsız oldu.':'Tüm kaynaklar eski miktarlarına döndürüldü.',true);break;
 case'error':if(battlePending)battleFailure(m.error);toast(m.error);$('#cerr').textContent=m.error;break;}}
/* ---------- chat ---------- */
function addChat(m){const d=$('#chat');d.insertAdjacentHTML('beforeend',`<div><b>${esc(m.name)}</b> ${esc(m.text)}</div>`);d.scrollTop=1e9;}
$('#ci').onkeydown=e=>{if(e.key==='Enter'&&e.target.value.trim()){send({type:'chat',text:e.target.value});e.target.value='';}};
$('#me').onclick=()=>setView('settings');
$('#btnChat').onclick=()=>{const b=$('#chatbox');b.classList.toggle('hidden');if(!b.classList.contains('hidden')){$('#badge').classList.add('hidden');$('#ci').focus();}};
/* ---------- creation ---------- */
function eligible(c){if(!c||!c.land||['mountain','snow','lake'].includes(c.t)||owner[c.id])return false;
  const near=new Set([c.id,...c.nb]);c.nb.forEach(n=>cells[n].nb.forEach(m=>near.add(m)));return![...near].some(n=>owner[n]);}
const avatarHTML=(src,name,sz=40)=>src?`<img class="av" src="${src}" style="width:${sz}px;height:${sz}px">`:`<div class="av" style="width:${sz}px;height:${sz}px;background:hsl(${[...name].reduce((a,c)=>a+c.charCodeAt(0),0)%360},35%,32%);font-size:${Math.round(sz*.42)}px">${esc((name||'?')[0].toUpperCase())}</div>`;
function flagEditor(root,init,onChange){
  root.innerHTML='<div class="two2"><label>Renk 1<input type="color" class="c1"></label><label>Renk 2<input type="color" class="c2"></label></div><div class="lbl">Bayrak deseni</div><div class="chips pats"></div><div class="lbl">Arma</div><div class="chips embs"></div><div class="flagwrap"><canvas class="pv" width="240" height="160"></canvas></div>';
  const st={color1:init.color1,color2:init.color2,pattern:PATS.includes(init.pattern)?init.pattern:'cross',emblem:EMBS.includes(init.emblem)?init.emblem:'crown'},c1=root.querySelector('.c1'),c2=root.querySelector('.c2'),pv=root.querySelector('.pv');c1.value=st.color1;c2.value=st.color2;
  const paint=()=>{drawFlag(pv,st);root.querySelectorAll('.pats canvas,.embs canvas').forEach(c=>{const k={...st};if(c.dataset.p)k.pattern=c.dataset.p;if(c.dataset.e)k.emblem=c.dataset.e;drawFlag(c,k);c.classList.toggle('on',c.dataset.p===st.pattern||c.dataset.e===st.emblem);});onChange&&onChange(st);};
  const chip=(box,attr,val)=>{const c=document.createElement('canvas');c.width=100;c.height=72;c.dataset[attr]=val;c.onclick=()=>{attr==='p'?st.pattern=val:st.emblem=val;paint();};root.querySelector(box).appendChild(c);};
  PATS.forEach(p=>chip('.pats','p',p));EMBS.forEach(e=>chip('.embs','e',e));c1.oninput=()=>{st.color1=c1.value;paint();};c2.oninput=()=>{st.color2=c2.value;paint();};paint();return{get:()=>({...st})};}
let fe=null;
function initCreate(){const d=$('#create');if(d.dataset.ready)return;d.dataset.ready=1;if(me)$('#pname').value=me.name;
  fe=flagEditor($('#flagEd'),{color1:'#7a1f1f',color2:'#d4af37',pattern:'cross',emblem:'crown'});
  const c=$('#cmap');c.onclick=e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)*world.W/r.width,y=(e.clientY-r.top)*world.H/r.height,h=nearest(x,y);
    if(!h||!h.land)return;if(!eligible(h)){$('#cerr').textContent='Bu bölge uygun değil (dağ/kar/göl, sahipli veya başka krallığa yakın). Karartılmamış bir bölge seç.';return toast($('#cerr').textContent);}pickSel=h.id;$('#pick').textContent='— '+h.n+' ('+TN[h.t]+')';drawPick();};
  $('#found').onclick=()=>{const er=t=>{$('#cerr').textContent=t;toast(t);};$('#cerr').textContent='';
    if($('#kname').value.trim().length<3)return er('Krallık adı en az 3 karakter olmalı.');if(!/^[A-Za-z0-9]{2,4}$/.test($('#ktag').value))return er('Kısaltma 2-4 harf/rakam olmalı (Türkçe karakter yok).');if(pickSel==null)return er('Önce haritadan bir başlangıç bölgesi seç.');
    const pn=$('#pname').value.trim();if(pn&&pn!==me.name)send({type:'update_profile',display_name:pn,bio:me.bio||''});
    send({type:'create_kingdom',name:$('#kname').value,tag:$('#ktag').value,motto:$('#motto').value,...fe.get(),territory:pickSel});};}
function drawPick(){const c=$('#cmap'),g=c.getContext('2d'),S=c.width/world.W;g.setTransform(1,0,0,1,0,0);g.drawImage(stat,0,0,c.width,c.height);g.setTransform(S,0,0,S,0,0);
  for(const x of cells){if(!x.land)continue;if(owner[x.id]){g.fillStyle=kingdoms[owner[x.id]]?.color1||'#f00';g.globalAlpha=.6;g.fill(x.path);g.globalAlpha=1;}else if(!eligible(x)){g.fillStyle='rgba(0,0,0,.42)';g.fill(x.path);}}
  if(pickSel!=null){g.lineWidth=3/S/2;g.strokeStyle='#ffe08a';g.fillStyle='rgba(255,224,138,.4)';g.fill(cells[pickSel].path);g.stroke(cells[pickSel].path);}}
/* ---------- map engine ---------- */
const cv=$('#map'),g=cv.getContext('2d'),mini=$('#mini'),mg=mini.getContext('2d');
function nearest(x,y){let b=null,bd=1e12;for(const c of cells){const d=(c.x-x)**2+(c.y-y)**2;if(d<bd){bd=d;b=c;}}return b;}
function sizeCanvas(){dpr=devicePixelRatio||1;const m=cv.parentElement;cv.width=m.clientWidth*dpr;cv.height=m.clientHeight*dpr;fitK=Math.min(m.clientWidth/world.W,m.clientHeight/world.H);redraw();}
addEventListener('resize',()=>!$('#game').classList.contains('hidden')&&sizeCanvas());
function clampT(){const w=cv.width/dpr,h=cv.height/dpr;T.k=Math.min(10,Math.max(fitK*.85,T.k));const mw=world.W*T.k,mh=world.H*T.k;
  T.x=mw<w?(w-mw)/2:Math.min(60,Math.max(w-mw-60,T.x));T.y=mh<h?(h-mh)/2:Math.min(60,Math.max(h-mh-60,T.y));}
function focusCell(id,k,snap){const c=cells[id],w=cv.width/dpr,h=cv.height/dpr;T.k=k||T.k;T.x=w/2-c.x*T.k;T.y=h/2-c.y*T.k;clampT();if(snap)V={...T};redraw();}
function redraw(){if(!raf)raf=requestAnimationFrame(frame);}

/* ---------- settlement sprites ---------- */
function house(g,x,y,s,tint){g.fillStyle='rgba(0,0,0,.28)';g.beginPath();g.ellipse(x+s*.1,y+s*.42,s*.7,s*.16,0,0,7);g.fill();
  g.fillStyle='#e8dec6';g.fillRect(x-s/2,y-s*.12,s,s*.52);g.fillStyle='#c9bd9f';g.fillRect(x+s*.15,y-s*.12,s*.35,s*.52);
  g.fillStyle=tint;g.beginPath();g.moveTo(x-s*.64,y-s*.1);g.lineTo(x,y-s*.68);g.lineTo(x+s*.64,y-s*.1);g.closePath();g.fill();g.strokeStyle='rgba(0,0,0,.55)';g.lineWidth=s*.07;g.stroke();
  g.fillStyle='#5a3d22';g.fillRect(x-s*.1,y+s*.14,s*.2,s*.26);}
function manor(g,x,y,w,kk){g.save();g.translate(x,y);g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.ellipse(0,w*.32,w*.7,w*.16,0,0,7);g.fill();
  g.fillStyle='#b5ab94';g.fillRect(-w*.62,-w*.05,w*1.24,w*.36);g.fillStyle='#8f8672';g.fillRect(-w*.62,w*.22,w*1.24,w*.09);
  g.fillStyle='#74b05a';g.fillRect(-w*.54,0,w*1.08,w*.26);
  g.fillStyle='#e8dec6';g.fillRect(-w*.3,-w*.28,w*.6,w*.4);g.fillStyle='#c9bd9f';g.fillRect(w*.1,-w*.28,w*.2,w*.4);
  g.fillStyle=kk.color1;g.beginPath();g.moveTo(-w*.38,-w*.26);g.lineTo(0,-w*.62);g.lineTo(w*.38,-w*.26);g.closePath();g.fill();g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=w*.05;g.stroke();
  g.fillStyle='#e8dec6';g.fillRect(w*.34,-w*.5,w*.2,w*.62);g.fillStyle=kk.color2;g.beginPath();g.moveTo(w*.3,-w*.5);g.lineTo(w*.44,-w*.8);g.lineTo(w*.58,-w*.5);g.closePath();g.fill();g.stroke();
  g.strokeStyle='rgba(0,0,0,.5)';g.lineWidth=w*.04;g.strokeRect(-w*.62,-w*.05,w*1.24,w*.36);g.restore();}
function castle(g,x,y,w,kk){g.save();g.translate(x,y);const h=w;g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(w*.05,h*.02,w*.75,h*.13,0,0,7);g.fill();
  const tw=(cx,ty,tww)=>{g.fillStyle='#d9d0ba';g.fillRect(cx-tww/2,-ty,tww,ty);g.fillStyle='#b9af97';g.fillRect(cx+tww*.1,-ty,tww*.4,ty);g.fillStyle=kk.color1;g.beginPath();g.moveTo(cx-tww*.65,-ty);g.lineTo(cx,-ty-tww*1.1);g.lineTo(cx+tww*.65,-ty);g.closePath();g.fill();g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=w*.03;g.stroke();g.fillStyle='#2a2118';g.fillRect(cx-tww*.1,-ty*.7,tww*.2,tww*.4);};
  g.fillStyle='#cfc6ae';g.fillRect(-w*.55,-h*.28,w*1.1,h*.28);g.fillStyle='#aea58d';g.fillRect(w*.1,-h*.28,w*.45,h*.28);
  for(let i=-5;i<5;i++){g.fillStyle='#cfc6ae';g.fillRect(w*.11*i,-h*.34,w*.07,h*.06);}
  g.fillStyle='#2a2118';g.beginPath();g.moveTo(-w*.1,0);g.lineTo(-w*.1,-h*.14);g.arc(0,-h*.14,w*.1,Math.PI,0);g.lineTo(w*.1,0);g.fill();
  tw(-w*.5,h*.62,w*.22);tw(w*.5,h*.62,w*.22);
  g.fillStyle='#e0d7c1';g.fillRect(-w*.17,-h*.62,w*.34,h*.36);g.fillStyle='#bdb39b';g.fillRect(w*.03,-h*.62,w*.14,h*.36);
  g.fillStyle=kk.color1;g.beginPath();g.moveTo(-w*.23,-h*.62);g.lineTo(0,-h*.9);g.lineTo(w*.23,-h*.62);g.closePath();g.fill();g.strokeStyle='rgba(0,0,0,.6)';g.stroke();
  g.strokeStyle='#3a2b1c';g.lineWidth=w*.03;g.beginPath();g.moveTo(0,-h*.9);g.lineTo(0,-h*1.15);g.stroke();
  g.fillStyle=kk.color1;g.fillRect(0,-h*1.15,w*.26,h*.1);g.fillStyle=kk.color2;g.fillRect(0,-h*1.05,w*.26,h*.07);g.restore();}
function frame(){raf=0;if(!world||$('#game').classList.contains('hidden'))return;
  const e=.22;V.x+=(T.x-V.x)*e;V.y+=(T.y-V.y)*e;V.k+=(T.k-V.k)*e;const moving=Math.abs(T.x-V.x)+Math.abs(T.y-V.y)>.3||Math.abs(T.k-V.k)>.0005;if(!moving)V={...T};
  const k=V.k,px=1/k;g.setTransform(1,0,0,1,0,0);g.fillStyle='#071822';g.fillRect(0,0,cv.width,cv.height);g.setTransform(dpr*k,0,0,dpr*k,dpr*V.x,dpr*V.y);g.imageSmoothingQuality='high';g.drawImage(stat,0,0,world.W,world.H);
  const me=state&&state.kingdom.id,gar={};if(state)state.units.forEach(u=>gar[u.t]=(gar[u.t]||0)+u.count);
  const x0=-V.x/k-60,y0=-V.y/k-60,x1=x0+cv.width/dpr/k+120,y1=y0+cv.height/dpr/k+120;
  for(const c of cells){if(!c.land||c.x<x0||c.x>x1||c.y<y0||c.y>y1)continue;const o=owner[c.id];
    if(mode==='political'&&o){g.globalAlpha=.4;g.fillStyle=kingdoms[o]?.color1||'#f0f';g.fill(c.path);}
    else if(mode==='resource'&&c.dom){g.globalAlpha=.55;g.fillStyle=RCOL[c.dom];g.fill(c.path);}
    else if(mode==='military'){const n=gar[c.id]||0;if(n){g.globalAlpha=Math.min(.85,.3+n/60);g.fillStyle='#c0392b';g.fill(c.path);}else if(o){g.globalAlpha=.18;g.fillStyle=kingdoms[o]?.color1||'#888';g.fill(c.path);}}
    g.globalAlpha=1;}
  for(const[o,p]of borderPaths){const kk=kingdoms[o];if(!kk)continue;g.lineJoin='round';g.lineCap='round';g.strokeStyle='rgba(0,0,0,.55)';g.lineWidth=6.5*px;g.stroke(p);g.strokeStyle=kk.color1;g.lineWidth=4.5*px;g.stroke(p);g.strokeStyle=kk.color2;g.lineWidth=1.4*px;g.stroke(p);}
  for(const id of[hover,selected]){if(id==null||!cells[id])continue;const c=cells[id];g.globalAlpha=id===selected?.22:.12;g.fillStyle='#fff';g.fill(c.path);g.globalAlpha=1;if(id===selected){g.strokeStyle='#ffe08a';g.lineWidth=2.5*px;g.stroke(c.path);}}
  if(k>2.6){g.font=`italic ${12*px}px Alegreya Sans, serif`;g.textAlign='center';g.fillStyle='rgba(255,255,255,.88)';g.strokeStyle='rgba(0,0,0,.75)';g.lineWidth=3*px;
    for(const c of cells){if(!c.land||c.x<x0||c.x>x1||c.y<y0||c.y>y1)continue;g.strokeText(c.n,c.x,c.y+26*px);g.fillText(c.n,c.x,c.y+26*px);}}
  for(const l of klabels){const sz=Math.min(30,Math.max(10,8+Math.sqrt(l.n)*3.4))*px;g.font=`700 ${sz}px Cinzel, serif`;g.textAlign='center';g.fillStyle='rgba(255,246,220,.96)';g.strokeStyle='rgba(0,0,0,.85)';g.lineWidth=sz*.18;
    if('letterSpacing' in g)g.letterSpacing=sz*.1+'px';g.strokeText(l.k.name.toUpperCase(),l.x,l.y-34*px);g.fillText(l.k.name.toUpperCase(),l.x,l.y-34*px);if('letterSpacing' in g)g.letterSpacing='0px';}
  if(roadPath){g.lineCap='butt';g.setLineDash([]);g.strokeStyle='rgba(235,220,180,.35)';g.lineWidth=3.4*px;g.stroke(roadPath);g.setLineDash([6*px,5*px]);g.strokeStyle='rgba(70,44,20,.8)';g.lineWidth=1.6*px;g.stroke(roadPath);g.setLineDash([]);}
  const showH=k>=fitK*1.25,hs=Math.max(5,Math.min(16,4+(k/fitK-1)*3.2))*px;
  for(const id in owner){const c=cells[id],kk=kingdoms[owner[id]];if(!kk||kk.capital_id===c.id||c.x<x0||c.x>x1||c.y<y0||c.y>y1)continue;
    if(showH){const n=2+Math.min(4,Math.floor(c.pop/260)),r=c.r*.5,pts=[];for(let i=0;i<n;i++){const a=MR.hash(c.id*7+i)*6.28+i*2.4,d=Math.sqrt((i+.6)/n)*r;pts.push([c.x+Math.cos(a)*d,c.y+Math.sin(a)*d*.8+6*px]);}pts.sort((a,b)=>a[1]-b[1]).forEach(p=>house(g,p[0],p[1],hs,kk.color1));}
    if(c.pop>650)manor(g,c.x,c.y-2*px,(showH?24:17)*px,kk);}
  for(const kk of Object.values(kingdoms)){if(owner[kk.capital_id]!==kk.id)continue;const c=cells[kk.capital_id];castle(g,c.x,c.y+12*px,Math.max(26,Math.min(46,22+(k/fitK)*5))*px,kk);}
  if(state)for(const u of Object.keys(gar)){const c=cells[u];g.fillStyle='rgba(10,12,14,.85)';g.fillRect(c.x-11*px,c.y+17*px,22*px,11*px);g.fillStyle='#b5483a';g.fillRect(c.x-11*px,c.y+17*px,3*px,11*px);g.fillStyle='#ffdca0';g.font=`700 ${9*px}px Alegreya Sans`;g.textAlign='center';g.fillText(gar[u],c.x+2*px,c.y+26*px);}
  drawMini();if(moving)redraw();}
function drawMini(){const w=mini.width,h=mini.height,s=w/world.W;mg.setTransform(1,0,0,1,0,0);mg.drawImage(stat,0,0,w,h);
  for(const id in owner){const c=cells[id];mg.fillStyle=kingdoms[owner[id]]?.color1||'#f00';mg.fillRect(c.x*s-1.5,c.y*s-1.5,3,3);}
  const cw=cv.width/dpr,ch=cv.height/dpr;mg.strokeStyle='#ffe08a';mg.lineWidth=1.5;mg.strokeRect(-V.x/V.k*s,-V.y/V.k*s,cw/V.k*s,ch/V.k*s);}
mini.onpointerdown=e=>{const r=mini.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*world.W,y=(e.clientY-r.top)/r.height*world.H,w=cv.width/dpr,h=cv.height/dpr;T.x=w/2-x*T.k;T.y=h/2-y*T.k;clampT();redraw();};
let drag=null;const toWorld=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left-V.x)/V.k,(e.clientY-r.top-V.y)/V.k];};
cv.style.touchAction='none';
cv.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,tx:T.x,ty:T.y,m:0};cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing';};
cv.onpointermove=e=>{if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.m=1;if(drag.m){T.x=drag.tx+dx;T.y=drag.ty+dy;clampT();V.x=T.x;V.y=T.y;redraw();$('#tip').classList.add('hidden');return;}}
  const[x,y]=toWorld(e),c=nearest(x,y),tip=$('#tip');const id=c&&c.land?c.id:null;if(id!==hover){hover=id;redraw();}
  if(id==null)return tip.classList.add('hidden');const o=owner[id]&&kingdoms[owner[id]];tip.innerHTML=`<b>${esc(c.n)}</b> <small>${TN[c.t]}${o?' · '+esc(o.name):' · Sahipsiz'}</small>`;tip.classList.remove('hidden');
  const r=cv.parentElement.getBoundingClientRect();tip.style.left=Math.min(e.clientX-r.left+16,r.width-220)+'px';tip.style.top=(e.clientY-r.top+16)+'px';};
cv.onpointerleave=()=>{hover=null;$('#tip').classList.add('hidden');redraw();};
cv.onpointerup=e=>{cv.style.cursor='grab';if(drag&&!drag.m){const[x,y]=toWorld(e),c=nearest(x,y);selected=c&&c.land?c.id:null;renderSel();redraw();}drag=null;};
cv.onwheel=e=>{e.preventDefault();const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,f=e.deltaY<0?1.25:.8,nk=Math.min(10,Math.max(fitK*.85,T.k*f));
  T.x=mx-(mx-T.x)*nk/T.k;T.y=my-(my-T.y)*nk/T.k;T.k=nk;clampT();redraw();};
function buildModes(){const M=[['political','Siyasi'],['terrain','Arazi'],['resource','Kaynak'],['military','Askeri']];$('#modes').innerHTML=M.map(([k,n])=>`<button data-m="${k}" class="${k===mode?'on':''}">${n}</button>`).join('');
  $('#modes').onclick=e=>{const b=e.target.closest('button');if(!b)return;mode=b.dataset.m;buildModes();redraw();};}
/* ---------- top bar, rail ---------- */
function renderTop(){const s=state,k=s.kingdom;$('#me').innerHTML=avatarHTML(me.avatar,me.name,30)+'<span>'+esc(me.name)+'</span>';drawFlag($('#kflag'),k);$('#kn').textContent=`[${k.tag}] ${k.name}`;$('#kmotto').textContent=k.motto||'';
  $('#res').innerHTML=RES.map(r=>{const net=s.perHour[r];return`<div class="chip" title="${RN[r]}: kapasite ${fmt(s.cap)}">${ic(r)}<div><b>${fmt(s.res[r])}</b><small class="${net>=0?'up':'dn'}">${sgn(net)}/sa</small></div><i style="width:${Math.min(100,s.res[r]/s.cap*100)}%"></i></div>`;}).join('');}
const RAIL=[['world','map','Dünya'],['kingdom','crown','Krallık'],['army','sword','Ordu'],['rank','trophy','Sıralama'],['dip','scales','Diplomasi',1],['res','book','Araştırma',1],['settings','gear','Ayarlar']];
function buildRail(){$('#rail').innerHTML=RAIL.map(([k,i,n,l])=>`<button data-v="${k}" class="${k===viewName?'on':''} ${l?'lk':''}" title="${l?n+' — yakında':n}">${ic(l?'lock':i)}<span>${n}</span></button>`).join('');
  $('#rail').onclick=e=>{const b=e.target.closest('button');if(!b)return;const v=b.dataset.v;if(['dip','res'].includes(v))return toast('Bu sistem henüz geliştirilmedi.');setView(v===viewName&&v!=='world'?'world':v);};}
function setView(v){viewName=v;buildRail();const el=$('#view');if(v==='world')return el.classList.add('hidden');el.classList.remove('hidden');if(v==='rank'){rankRows=null;send({type:'rankings'});}if(v==='settings'){pendAv=pendImg=undefined;if(state){profWant='own';send({type:'profile',kingdom_id:state.kingdom.id});}}renderView();}
/* ---------- territory panel ---------- */
const COSTTXT=o=>Object.entries(o).filter(([,v])=>v).map(([k,v])=>fmt(v)+' '+RN[k].toLowerCase()).join(' · ');
function startConquestBattle(id){
  if(battlePending)return;
  const c=cells[id];if(!c)return;
  battlePending=true;
  const battleScreen=$('#battle-screen');
  battleScreen.classList.remove('hidden');
  // Request browser fullscreen from the user's Fetih click; the CSS overlay remains full-viewport if denied.
  if(battleScreen.requestFullscreen&&!document.fullscreenElement)battleScreen.requestFullscreen().catch(()=>{});
  $('#battle-loading').classList.remove('hidden');
  $('#battle-stage').classList.add('hidden');
  $('#battle-heading').textContent=c.n;
  $('#battle-loading-message').textContent=c.n+' için sefer birlikleri hazırlanıyor…';
  $('#battle-result').classList.add('hidden');
  $('#battle-canvas').style.display='block';
  $('#battle-close').disabled=true;$('#battle-skip').disabled=true;
  if(!ws||ws.readyState!==WebSocket.OPEN){battleFailure('Sunucu bağlantısı yok. Yeniden bağlandıktan sonra tekrar dene.');return;}
  setTimeout(()=>{if(battlePending)send({type:'conquer',territory:id});},420);
}
function battleFailure(message){
  if(!battlePending)return;
  battlePending=false;
  $('#battle-loading').classList.add('hidden');$('#battle-stage').classList.remove('hidden');
  $('#battle-canvas').style.display='none';
  $('#battle-status').textContent='Sefer başlatılamadı';
  $('#battle-result-title').textContent='SEFER BAŞLATILAMADI';
  $('#battle-result-copy').textContent=message;
  $('#battle-result').classList.remove('hidden');
  $('#battle-close').disabled=false;$('#battle-skip').disabled=true;
}
function finishBattle(battle){
  if(!battlePending)return;
  battlePending=false;
  $('#battle-result-title').textContent=battle.captured?'ZAFER':'GERİ ÇEKİLME';
  $('#battle-result-copy').textContent=battle.captured
    ?battle.target.name+' krallığımıza katıldı. '+battle.losses+' eğitimli asker kaybedildi.'
    :'Muhafızlar bölgeyi korudu. '+battle.losses+' eğitimli asker kaybedildi; yeniden hazırlanmalısın.';
  $('#battle-result').classList.remove('hidden');
  $('#battle-close').disabled=false;$('#battle-skip').disabled=true;
  $('#battle-status').textContent=battle.captured?'Sefer kazanıldı':'Sefer kaybedildi';
}
function showBattleScene(battle){
  if(!battle||!battle.target)return battleFailure('Savaş raporu alınamadı.');
  $('#battle-loading').classList.add('hidden');$('#battle-stage').classList.remove('hidden');
  $('#battle-heading').textContent=battle.target.name+' · '+(TN[battle.target.terrain]||'SAVAŞ ALANI');
  $('#battle-status').textContent='Birinci şahıs savaş alanına girdin';
  $('#battle-attacker-name').textContent=battle.attacker.name;
  $('#battle-defender-name').textContent=battle.defender.name;
  $('#battle-attacker-force').textContent=battle.attacker.units+' birlik · güç '+battle.attacker.power;
  $('#battle-defender-force').textContent=battle.defender.units+' muhafız · güç '+battle.defender.power;
  $('#battle-caption').textContent='Birlikler çatışma hattına ilerliyor…';
  $('#battle-skip').disabled=false;
  let attempts=0;
  const run=()=>{
    if(!battlePending)return;
    if(window.DominionBattle){window.DominionBattle.play(battle,()=>finishBattle(battle));return;}
    if(attempts++<60){setTimeout(run,100);return;}
    $('#battle-caption').textContent='3B motor yüklenemedi; savaş sonucu sunucuda hesaplandı.';
    setTimeout(()=>finishBattle(battle),1800);
  };
  run();
}
function closeBattle(){
  if(battlePending)return;
  if(window.DominionBattle)window.DominionBattle.dispose();
  $('#battle-screen').classList.add('hidden');
  if(document.fullscreenElement===$('#battle-screen'))document.exitFullscreen().catch(()=>{});
  $('#battle-canvas').style.display='block';
}
$('#battle-close').onclick=closeBattle;
$('#battle-skip').onclick=()=>{if(window.DominionBattle)window.DominionBattle.skip();};
function renderSel(){const el=$('#sel');if(selected==null||!state)return el.innerHTML='<p class="hint pad">Haritada bir bölgeye tıkla.</p>';
  const c=cells[selected],o=owner[c.id],k=o&&kingdoms[o],mine=o===state.kingdom.id,borderIds=c.nb.filter(n=>owner[n]===state.kingdom.id),adj=!o&&borderIds.length>0,armyCount=state.units.filter(u=>borderIds.includes(u.t)).reduce((sum,u)=>sum+u.count,0);
  const prod=Object.entries(c.res).filter(([,v])=>v).map(([r,v])=>`<span style="margin-right:12px;white-space:nowrap">${ic(r)} ${v}</span>`).join('');
  let h=`<div class="thead" style="background:${TBG[c.t]}"><div><h3>${esc(c.n)}</h3><small>${TN[c.t]} · stratejik değer ${'★'.repeat(c.sv)}</small></div></div>
  <div class="owner ${k?'ownerbtn':''}" data-kid="${k?k.id:''}">${k?flagHTML(k)+`<div><b>${esc(k.name)}</b><br><small class="hint">${mine?'Senin krallığın':'['+esc(k.tag)+']'}${k&&k.capital_id===c.id?' · Başkent':''}</small></div>`:'<span class="hint">Sahipsiz topraklar</span>'}</div>
  <div class="rows"><div class="row"><span>${ic('pop')}Nüfus</span><b>${fmt(c.pop)}</b></div><div class="row"><span>${ic('shield')}Savunma</span><b>${c.def}</b></div><div class="row"><span>${ic('hammer')}Üretim</span><b>${prod}</b></div></div>`;
  if(!o)h+=`<div class="act"><button class="primary" id="cq" ${adj?'':'disabled'}>${adj?'🐎 Fetih seferini başlat':'Sınırında değil'}</button><p class="hint">Maliyet: 150 altın · 100 yiyecek · 50 odun</p><p class="hint">Sınır garnizonu: ${armyCount} eğitimli asker + yerel gönüllüler. Arazi savunması: ${Math.round(c.def*0.8+c.sv*6+c.pop/250+({mountain:18,snow:20,forest:8,desert:4,lake:10}[c.t]||0))} güç.</p></div>`;
  else if(mine)h+=mineHTML(c.id);else h+='<div class="act"><p class="hint">Savaş ve diplomasi sistemi yakında.</p></div>';
  el.innerHTML=h;paintFlags();const ob=el.querySelector('.owner.ownerbtn');if(ob)ob.onclick=()=>{profWant='modal';send({type:'profile',kingdom_id:+ob.dataset.kid});};const b=$('#cq');if(b)b.onclick=()=>startConquestBattle(c.id);}
function mineHTML(tid){if(!defs)return'';const lv={};state.buildings.filter(b=>b.t===tid).forEach(b=>lv[b.type]=b.level);
  const bq=state.buildQ.filter(q=>q.t===tid),rq=state.recruitQ.filter(q=>q.t===tid),gar=state.units.filter(u=>u.t===tid);let h='<div class="sec">Binalar</div>';
  for(const[k,d]of Object.entries(defs.buildings)){const cur=lv[k]||0,busy=bq.find(q=>q.type===k),cost=Object.fromEntries(Object.entries(d.cost).map(([r,v])=>[r,Math.ceil(v*Math.pow(1.6,cur))]));
    h+=`<div class="bld"><div><b>${d.name}</b><span class="pips">${Array.from({length:d.max},(_,i)=>`<i class="${i<cur?'f':''}"></i>`).join('')}</span><small>${d.desc}</small><small>${cur>=d.max?'Maksimum seviye':COSTTXT(cost)}</small></div>
    <button data-b="${k}" ${busy||cur>=d.max?'disabled':''}>${busy?'<span class="cd" data-fin="'+busy.fin+'"></span>':cur?'Yükselt':'İnşa et'}</button></div>`;}
  h+='<div class="sec">Garnizon</div><div class="rows"><div class="row"><span>Birlikler</span><b>'+(gar.length?gar.map(u=>defs.units[u.unit].name+' '+u.count).join(', '):'—')+'</b></div></div><div class="sec">Asker eğit</div>';
  for(const[k,d]of Object.entries(defs.units)){const ok=(lv[d.req[0]]||0)>=d.req[1];
    h+=`<div class="bld"><div><b>${d.name}</b><small>HP ${d.hp} · Saldırı ${d.atk} · Savunma ${d.def}</small><small>${ok?COSTTXT(d.cost)+' · '+d.time+' sn/birim':'Gerekli: '+defs.buildings[d.req[0]].name+' Sv '+d.req[1]}</small></div><button data-u="${k}" ${ok?'':'disabled'}>Eğit ×5</button></div>`;}
  if(rq.length)h+='<div class="rows"><small class="hint">Eğitimde: '+rq.map(q=>defs.units[q.unit].name+' ×'+q.count+' (<span class="cd" data-fin="'+q.fin+'"></span>)').join(', ')+'</small></div>';return h;}
$('#sel').addEventListener('click',e=>{const b=e.target.closest('[data-b],[data-u]');if(!b||selected==null)return;send(b.dataset.b?{type:'build',territory:selected,building:b.dataset.b}:{type:'recruit',territory:selected,unit:b.dataset.u,count:5});});
/* ---------- full views ---------- */
function renderView(){const el=$('#view');if(!state)return;if(viewName==='settings')return renderSettings();const close=`<button class="ibtn" onclick="setView('world')">${ic('close')}</button>`;let h='';
  if(viewName==='kingdom'){const s=state,inc=s.income;
    h=`<h2><span>${ic('crown')} Krallık — ${esc(s.kingdom.name)}</span>${close}</h2><div class="cards"><div class="stat"><small>Bölge</small><b>${s.territories.length}</b></div><div class="stat"><small>Nüfus</small><b>${fmt(s.territories.reduce((a,t)=>a+cells[t].pop,0))}</b></div><div class="stat"><small>Bina seviyesi</small><b>${s.buildings.reduce((a,b)=>a+b.level,0)}</b></div><div class="stat"><small>Asker</small><b>${s.units.reduce((a,u)=>a+u.count,0)}</b></div></div>
    <table><tr><th>Kaynak</th><th>Stok</th><th>Bölgeler</th><th>Binalar</th><th>Bakım</th><th>Net/sa</th><th>Kapasite</th></tr>${RES.map(r=>`<tr><td>${ic(r)} ${RN[r]}</td><td>${fmt(s.res[r])}</td><td>+${fmt(inc.base[r])}</td><td>+${fmt(inc.build[r])}</td><td>${inc.upkeep[r]?'−'+fmt(inc.upkeep[r]):'—'}</td><td class="${s.perHour[r]>=0?'up':'dn'}">${sgn(s.perHour[r])}</td><td>${fmt(s.cap)}</td></tr>`).join('')}</table>
    <h2 style="margin-top:22px;font-size:15px">Topraklar</h2><table><tr><th>Bölge</th><th>Arazi</th><th>Nüfus</th><th>Bina sv.</th></tr>${s.territories.map(t=>`<tr class="clk" data-f="${t}"><td>${esc(cells[t].n)}${t===s.kingdom.capital_id?' ★':''}</td><td>${TN[cells[t].t]}</td><td>${fmt(cells[t].pop)}</td><td>${s.buildings.filter(b=>b.t===t).reduce((a,b)=>a+b.level,0)}</td></tr>`).join('')}</table>`;}
  else if(viewName==='army'){const s=state,tot={};s.units.forEach(u=>tot[u.unit]=(tot[u.unit]||0)+u.count);const power=s.units.reduce((a,u)=>a+u.count*(defs.units[u.unit].atk+defs.units[u.unit].def)*defs.units[u.unit].hp/100,0);
    h=`<h2><span>${ic('sword')} Ordu</span>${close}</h2><div class="cards"><div class="stat"><small>Toplam asker</small><b>${Object.values(tot).reduce((a,b)=>a+b,0)}</b></div><div class="stat"><small>Güç</small><b>${fmt(power)}</b></div><div class="stat"><small>Bakım altın/sa</small><b>${fmt(s.upkeep.gold)}</b></div><div class="stat"><small>Bakım yiyecek/sa</small><b>${fmt(s.upkeep.food)}</b></div></div>
    <table><tr><th>Birim</th><th>Adet</th><th>HP</th><th>Saldırı</th><th>Savunma</th></tr>${Object.entries(defs.units).map(([k,d])=>`<tr><td>${d.name}</td><td>${tot[k]||0}</td><td>${d.hp}</td><td>${d.atk}</td><td>${d.def}</td></tr>`).join('')}</table>
    <h2 style="margin-top:22px;font-size:15px">Garnizonlar</h2>${s.units.length?`<table><tr><th>Bölge</th><th>Birlikler</th></tr>${[...new Set(s.units.map(u=>u.t))].map(t=>`<tr class="clk" data-f="${t}"><td>${esc(cells[t].n)}</td><td>${s.units.filter(u=>u.t===t).map(u=>defs.units[u.unit].name+' '+u.count).join(', ')}</td></tr>`).join('')}</table>`:'<p class="hint">Henüz askerin yok. Bir bölgende Kışla inşa edip asker eğit.</p>'}
    ${s.recruitQ.length?'<h2 style="margin-top:22px;font-size:15px">Eğitim kuyruğu</h2><table>'+s.recruitQ.map(q=>`<tr><td>${defs.units[q.unit].name} ×${q.count} — ${esc(cells[q.t].n)}</td><td><span class="cd" data-fin="${q.fin}"></span></td></tr>`).join('')+'</table>':''}<p class="hint" style="margin-top:16px">Ordu hareketi ve savaş sonraki sürümde.</p>`;}
  else if(viewName==='rank'){h=`<h2><span>${ic('trophy')} Sıralama — en güçlü krallıklar</span>${close}</h2>`+(rankRows?`<table><tr><th>#</th><th>Krallık</th><th>Bölge</th><th>Nüfus</th><th>Asker</th></tr>${rankRows.map((r,i)=>{kingdoms[r.id]=kingdoms[r.id]||r;return`<tr class="clk" data-kid="${r.id}"><td>${i+1}</td><td style="display:flex;gap:10px;align-items:center;text-align:left">${flagHTML(r)} <b>${esc(r.name)}</b> <small class="hint">[${esc(r.tag)}]</small></td><td>${r.territories}</td><td>${fmt(r.pop)}</td><td>${r.units}</td></tr>`}).join('')}</table>`:'<p class="hint">Yükleniyor…</p>');}
  el.innerHTML=h;paintFlags();el.querySelectorAll('[data-kid]').forEach(r=>r.onclick=()=>{profWant='modal';send({type:'profile',kingdom_id:+r.dataset.kid});});el.querySelectorAll('[data-f]').forEach(r=>r.onclick=()=>{selected=+r.dataset.f;setView('world');focusCell(selected,3);renderSel();});}
window.setView=setView;
let pendAv,pendImg,ownImage='',profWant=null,setTab='profile';
function pickImage(size,cb){const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=()=>{const f=inp.files[0];if(!f)return;const img=new Image();img.onload=()=>{let q=.85,s=size,out;const c=document.createElement('canvas');
  for(let i=0;i<6;i++){c.width=c.height=s;const x=c.getContext('2d'),m=Math.min(img.width,img.height);x.drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,s,s);out=c.toDataURL('image/jpeg',q);if(out.length<=55000)break;q-=.1;s=Math.round(s*.85);}
  URL.revokeObjectURL(img.src);if(out.length>58000)return toast('Resim çok büyük, daha küçük bir resim seç.');cb(out);};img.onerror=()=>toast('Resim okunamadı.');img.src=URL.createObjectURL(f);};inp.click();}
function renderSettings(){const el=$('#view'),close=`<button class="ibtn" onclick="setView('world')">${ic('close')}</button>`,k=state.kingdom;
  let h=`<h2><span>${ic('gear')} Ayarlar</span>${close}</h2><div class="stabs">${[['profile','Profil'],['kingdom','Krallık'],['account','Hesap'],['codes','Kod']].map(([t,n])=>`<button data-t="${t}" class="${t===setTab?'on':''}">${n}</button>`).join('')}</div>`;
  if(setTab==='profile'){const av=pendAv!==undefined?pendAv:me.avatar;
    h+=`<div class="form"><div class="imgrow">${avatarHTML(av,me.name,96)}<div style="display:flex;flex-direction:column;gap:8px"><button id="avBtn">Profil resmi seç</button><button id="avDel">Resmi kaldır</button></div></div>
    <label>Oyuncu adı<input id="sName" maxlength="20" value="${esc(me.name)}"></label><label>Hakkında<textarea id="sBio" maxlength="160">${esc(me.bio||'')}</textarea></label><button class="primary" id="sSaveP">Profili kaydet</button></div>`;}
  else if(setTab==='kingdom'){const img=pendImg!==undefined?pendImg:ownImage;
    h+=`<div class="form" style="max-width:none"><div style="display:grid;grid-template-columns:minmax(260px,1fr) minmax(260px,1fr);gap:24px"><div class="form"><div class="imgrow">${img?`<img class="prev" src="${img}">`:`<div class="prev hint">Resim yok</div>`}<div style="display:flex;flex-direction:column;gap:8px"><button id="kiBtn">Krallık resmi seç</button><button id="kiDel">Resmi kaldır</button></div></div>
    <label>Krallık adı<input id="kName" maxlength="24" value="${esc(k.name)}"></label><label>Kısaltma<input id="kTag" maxlength="4" value="${esc(k.tag)}"></label><label>Söz<input id="kMotto" maxlength="60" value="${esc(k.motto||'')}"></label><button class="primary" id="kSave">Krallığı kaydet</button></div><div id="flagEd2"></div></div></div>`;}
  else if(setTab==='account')h+=`<div class="form"><p class="hint">Giriş ekranı yok: bu tarayıcı hesabınıza otomatik bağlıdır. Başka bir tarayıcıda veya bilgisayarda devam etmek için aşağıdaki <b>kurtarma kodunu</b> saklayın. Kodu kimseyle paylaşmayın; kodu bilen hesabınıza girebilir.</p>
    <label>Kurtarma kodunuz<input id="recCode" readonly value="${esc(me.recovery||'')}"></label><button id="recCopy">Kodu kopyala</button>
    <label style="margin-top:14px">Başka bir hesabı kodla aç<input id="recIn" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"></label><button id="recGo">Bu kodla devam et</button><div class="err" id="recErr"></div></div>`;
  else h+=`<div class="form cheat-panel"><h3>Kraliyet kodları</h3><p class="hint">sevimsiz kodu tüm kaynakları sınırsız yapar. Aynı kodu tekrar girersen kapanır ve altın, yiyecek, odun, taş ve demir önceki miktarlarına döner.</p><label>Oyun kodu<input id="cheatCode" maxlength="40" autocomplete="off" placeholder="Kodu buraya yaz"></label><button class="primary" id="cheatApply">Kodu etkinleştir / kapat</button><p class="hint" id="cheatStatus">${state.cheats&&state.cheats.resources?'Tüm kaynaklar şu anda SINIRSIZ.':'Sınırsız kaynak modu kapalı.'}</p></div>`;
  el.innerHTML=h;el.querySelectorAll('.stabs button').forEach(b=>b.onclick=()=>{setTab=b.dataset.t;renderSettings();});
  const $$=s=>el.querySelector(s);
  if(setTab==='profile'){$$('#avBtn').onclick=()=>pickImage(160,d=>{pendAv=d;renderSettings();});$$('#avDel').onclick=()=>{pendAv='';renderSettings();};
    $$('#sSaveP').onclick=()=>{const o={type:'update_profile',display_name:$$('#sName').value,bio:$$('#sBio').value};if(pendAv!==undefined)o.avatar=pendAv;send(o);};}
  else if(setTab==='kingdom'){const f=flagEditor($$('#flagEd2'),k);$$('#kiBtn').onclick=()=>pickImage(220,d=>{pendImg=d;renderSettings();});$$('#kiDel').onclick=()=>{pendImg='';renderSettings();};
    $$('#kSave').onclick=()=>{const o={type:'update_kingdom',name:$$('#kName').value,tag:$$('#kTag').value,motto:$$('#kMotto').value,...f.get()};if(pendImg!==undefined){o.image=pendImg;ownImage=pendImg;}send(o);};}
  else if(setTab==='account'){$('#recCopy').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(me.recovery).then(()=>toast('Kopyalandı.',true),()=>toast('Kopyalanamadı; kodu elle seçip kopyala.'));};
    $('#recGo').onclick=async()=>{const r=await api('/api/recover',{code:$('#recIn').value});if(r.ok)location.reload();else $('#recErr').textContent=r.error||'Hata';};}
  else{$('#cheatApply').onclick=()=>{const code=$('#cheatCode').value.trim();if(!code)return toast('Önce bir kod gir.');send({type:'cheat_code',code});$('#cheatCode').value='';};}}
function showProfile(d){const k=d.kingdom,r=d.ruler,s=d.stats,m=$('#modal');kingdoms[k.id]=kingdoms[k.id]||k;
  m.innerHTML=`<div class="mbox panel"><div class="mhead" style="background:${k.image?`url(${k.image}) center/cover`:`linear-gradient(135deg,${k.color1},${k.color2})`}"><button class="ibtn" id="mclose">${ic('close')}</button></div>
  <div class="mbody"><div class="mflag">${flagHTML(k,84,56)}<div style="padding-bottom:4px"><h2>${esc(k.name)} <small class="hint">[${esc(k.tag)}]</small></h2><div class="mot">${esc(k.motto||'')}</div></div></div>
  <div class="ruler">${avatarHTML(r.avatar,r.name,52)}<div><small>Hükümdar</small><b>${esc(r.name)} ${s.online?'<span class="up">● çevrimiçi</span>':''}</b><small>${esc(r.bio||'')}</small></div></div>
  <div class="ruler-3d-card" style="margin:16px 0;padding:10px;border:1px solid rgba(203,174,113,.28);border-radius:12px;background:linear-gradient(135deg,rgba(40,31,22,.72),rgba(18,24,28,.86))">
    <div style="font-family:Cinzel,serif;color:#d9bd82;font-size:11px;letter-spacing:2px;margin:2px 0 7px">3D HÜKÜMDAR</div>
    <canvas id="ruler-3d-canvas" aria-label="3D hükümdar modeli" style="width:100%;height:210px;display:block"></canvas>
  </div>
  <div class="cards"><div class="stat"><small>Bölge</small><b>${s.territories}</b></div><div class="stat"><small>Nüfus</small><b>${fmt(s.pop)}</b></div><div class="stat"><small>Asker</small><b>${s.units}</b></div><div class="stat"><small>Kuruluş</small><b style="font-size:15px">${new Date(k.founded).toLocaleDateString('tr-TR')}</b></div></div></div></div>`;
  m.classList.remove('hidden');paintFlags();
  const mountRuler=()=>{const canvas=m.querySelector('#ruler-3d-canvas');if(canvas&&window.DominionKingPreview&&!m.classList.contains('hidden'))window.DominionKingPreview.mount(canvas,{color1:k.color1,color2:k.color2,name:k.name});};
  if(window.DominionKingPreview)mountRuler();else window.addEventListener('dominion-models-ready',mountRuler,{once:true});
  const cl=()=>{m.classList.add('hidden');window.DominionKingPreview?.dispose();};$('#mclose').onclick=cl;m.onclick=e=>{if(e.target===m)cl();};}
let skew=0,syncing=0;setInterval(()=>{if(state&&state.now)skew=state.now-Date.now();let due=false;
  document.querySelectorAll('.cd').forEach(e=>{const l=Math.ceil((+e.dataset.fin-(Date.now()+skew))/1000);if(l<=0){e.textContent='…';due=true;}else e.textContent=l>=60?Math.floor(l/60)+'dk '+l%60+'sn':l+' sn';});
  if(due&&!syncing){syncing=1;send({type:'sync'});setTimeout(()=>syncing=0,1500);}},500);
const fx=$('#fx'),fg=fx.getContext('2d'),cloud=(()=>{const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d');
  for(let i=0;i<22;i++){const cx=MR.hash(i*3.1)*1024,cy=MR.hash(i*7.7+1)*512,r=60+MR.hash(i*2.3)*110,gd=x.createRadialGradient(0,0,0,0,0,r);gd.addColorStop(0,'rgba(255,255,255,.55)');gd.addColorStop(1,'rgba(255,255,255,0)');x.save();x.translate(cx,cy);x.scale(1.8,.8);x.fillStyle=gd;x.beginPath();x.arc(0,0,r,0,7);x.fill();x.restore();}return c;})();
const calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function fxLoop(t){requestAnimationFrame(fxLoop);if(calm||!world||$('#game').classList.contains('hidden'))return;const tw=(cv.clientWidth/2)|0,th=(cv.clientHeight/2)|0;if(fx.width!==tw||fx.height!==th){fx.width=tw;fx.height=th;}
  fg.clearRect(0,0,tw,th);for(const[sp,al,sc]of[[.012,.2,1.3],[.02,.12,.9]]){const kz=Math.max(.5,V.k/fitK)**.5,sw=512*sc*kz,sh=256*sc*kz,ox=((V.x*.18+t*sp*.5)%sw+sw)%sw,oy=((V.y*.18)%sh+sh)%sh;fg.globalAlpha=al;for(let x=ox-sw;x<tw;x+=sw)for(let y=oy-sh;y<th;y+=sh)fg.drawImage(cloud,x,y,sw,sh);}fg.globalAlpha=1;}
requestAnimationFrame(fxLoop);
// Boot begins after living.js has installed its interface hooks.
