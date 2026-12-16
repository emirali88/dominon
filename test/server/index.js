const express=require('express'),http=require('http'),{WebSocketServer}=require('ws'),bcrypt=require('bcryptjs'),crypto=require('crypto'),path=require('path');
const db=require('./db'),{generate}=require('./worldgen'),G=require('./game');
const PORT=process.env.PORT||3000,RES=['gold','food','wood','stone','iron'];
// ---- world bootstrap (generated once, persisted) ----
let m=db.prepare("SELECT v FROM meta WHERE k='world'").get(),world;
if(m)world=JSON.parse(m.v);else{world=generate(Number(process.env.WORLD_SEED)||1337);
  db.prepare("INSERT INTO meta VALUES('world',?)").run(JSON.stringify(world));
  const ins=db.prepare('INSERT INTO territories(id) VALUES(?)');db.transaction(()=>world.cells.filter(c=>c.land).forEach(c=>ins.run(c.id)))();console.log('world generated');}
const cell=id=>world.cells[id];
// ---- helpers ----
const now=()=>Date.now(),rate=new Map();
function limited(key,max,ms){const t=now(),a=(rate.get(key)||[]).filter(x=>t-x<ms);a.push(t);rate.set(key,a);return a.length>max;}
const owned=kid=>db.prepare('SELECT id FROM territories WHERE owner_id=?').all(kid).map(r=>r.id);
function perHour(kid){const p={gold:0,food:0,wood:0,stone:0,iron:0};
  for(const id of owned(kid)){const c=cell(id);for(const r of RES)p[r]+=6*c.res[r]*(1+c.pop/4000);}
  const b=G.buildingProd(kid),u=G.upkeep(kid);for(const r of RES)p[r]+=b[r];
  p.gold+=30-u.gold;p.food+=30-u.food;return p;}
function income(kid){const base=Object.fromEntries(RES.map(r=>[r,0]));
  for(const id of owned(kid)){const c=cell(id);for(const r of RES)base[r]+=6*c.res[r]*(1+c.pop/4000);}base.gold+=30;base.food+=30;
  return{base,build:G.buildingProd(kid),upkeep:G.upkeep(kid)};}
function tick(kid){G.processQueues(kid);const k=db.prepare('SELECT * FROM kingdoms WHERE id=?').get(kid);if(!k)return null;
  const dt=(now()-k.last_tick)/3600000,p=perHour(kid),cap=5000+owned(kid).length*500+G.capBonus(kid),u={};
  for(const r of RES)u[r]=Math.max(0,Math.min(cap,k[r]+p[r]*dt));
  db.prepare('UPDATE kingdoms SET gold=?,food=?,wood=?,stone=?,iron=?,last_tick=? WHERE id=?').run(u.gold,u.food,u.wood,u.stone,u.iron,now(),kid);
  return{...k,...u,last_tick:now(),perHour:p,cap};}
const pub=k=>({motto:k.motto,id:k.id,name:k.name,tag:k.tag,color1:k.color1,color2:k.color2,pattern:k.pattern,emblem:k.emblem,capital_id:k.capital_id});
const kingdoms=()=>db.prepare('SELECT * FROM kingdoms').all().map(pub);
const ownership=()=>db.prepare('SELECT id,owner_id FROM territories WHERE owner_id IS NOT NULL').all();
// ---- http ----
const app=express();app.use(require('compression')());app.use(express.json({limit:'10kb'}));
app.use(express.static(path.join(__dirname,'..','public'),{maxAge:0,etag:true}));
const cookie=(req,n)=>(req.headers.cookie||'').split(';').map(s=>s.trim().split('=')).find(a=>a[0]===n)?.[1];
function userFrom(req){const t=cookie(req,'sid');if(!t)return null;
  return db.prepare('SELECT u.id,u.username,u.display_name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?').get(t,now());}
const setSession=(res,uid)=>{const t=crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(t,uid,now()+365*864e5);
  res.setHeader('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${365*86400}`);};
const validName=s=>typeof s==='string'&&/^[A-Za-z0-9_]{3,20}$/.test(s);
app.post('/api/register',(req,res)=>{const{username,password}=req.body||{};
  if(limited('reg'+req.ip,10,36e5))return res.status(429).json({error:'Çok fazla deneme.'});
  if(!validName(username))return res.status(400).json({error:'Kullanıcı adı 3-20 karakter (harf, rakam, _).'});
  if(typeof password!=='string'||password.length<8||password.length>72)return res.status(400).json({error:'Şifre 8-72 karakter olmalı.'});
  if(db.prepare('SELECT 1 FROM users WHERE username=?').get(username))return res.status(409).json({error:'Bu kullanıcı adı alınmış.'});
  const id=db.prepare('INSERT INTO users(username,pass_hash,created_at) VALUES(?,?,?)').run(username,bcrypt.hashSync(password,11),now()).lastInsertRowid;
  setSession(res,id);res.json({ok:true});});
app.post('/api/login',(req,res)=>{const{username,password}=req.body||{};
  if(limited('login'+req.ip,15,6e5))return res.status(429).json({error:'Çok fazla deneme, sonra tekrar dene.'});
  const u=typeof username==='string'&&db.prepare('SELECT * FROM users WHERE username=?').get(username);
  if(!u||typeof password!=='string'||!bcrypt.compareSync(password,u.pass_hash))return res.status(401).json({error:'Hatalı kullanıcı adı veya şifre.'});
  setSession(res,u.id);res.json({ok:true});});
app.post('/api/logout',(req,res)=>{const t=cookie(req,'sid');if(t)db.prepare('DELETE FROM sessions WHERE token=?').run(t);
  res.setHeader('Set-Cookie','sid=; Max-Age=0; Path=/');res.json({ok:true});});
const genRec=()=>crypto.randomBytes(12).toString('hex').match(/.{4}/g).join('-').toUpperCase();
const okImg=v=>typeof v==='string'&&v.length<=60000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+={0,2}$/.test(v);
const dname=uid=>{const u=db.prepare('SELECT username,display_name FROM users WHERE id=?').get(uid);return u?(u.display_name||u.username):'?';};
app.post('/api/guest',(req,res)=>{if(limited('guest'+req.ip,40,36e5))return res.status(429).json({error:'Çok fazla deneme.'});
  const n=db.prepare('SELECT COUNT(*) c FROM users').get().c+1;
  const id=db.prepare('INSERT INTO users(username,pass_hash,created_at,display_name,recovery) VALUES(?,?,?,?,?)').run('g'+crypto.randomBytes(6).toString('hex'),'!'+crypto.randomBytes(16).toString('hex'),now(),'Hükümdar '+n,genRec()).lastInsertRowid;
  setSession(res,id);res.json({ok:true});});
app.post('/api/recover',(req,res)=>{if(limited('rec'+req.ip,10,6e5))return res.status(429).json({error:'Çok fazla deneme.'});
  const code=typeof req.body?.code==='string'?req.body.code.trim().toUpperCase():'';const u=code.length>=10&&db.prepare('SELECT id FROM users WHERE recovery=?').get(code);
  if(!u)return res.status(404).json({error:'Kurtarma kodu geçersiz.'});setSession(res,u.id);res.json({ok:true});});
app.get('/api/me',(req,res)=>{const u=userFrom(req);if(!u)return res.status(401).json({error:'auth'});
  let r=db.prepare('SELECT id,username,display_name,bio,avatar,recovery FROM users WHERE id=?').get(u.id);
  if(!r.recovery){const c=genRec();db.prepare('UPDATE users SET recovery=? WHERE id=?').run(c,u.id);r={...r,recovery:c};}
  const k=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(u.id);
  res.json({user:{id:r.id,name:r.display_name||r.username,bio:r.bio,avatar:r.avatar,recovery:r.recovery},hasKingdom:!!k,kingdomId:k?k.id:null});});
let worldJson=null;
app.get('/api/world',(req,res)=>{if(!userFrom(req))return res.status(401).end();
  if(!worldJson)worldJson=JSON.stringify({W:world.W,H:world.H,cells:world.cells.map(c=>({id:c.id,t:c.terrain,p:c.poly,x:c.x,y:c.y,n:c.name,e:c.e,pop:c.pop,def:c.defense,sv:c.strategic,res:c.res,nb:c.nb}))});
  res.type('json').send(worldJson);});
// ---- websocket ----
const server=http.createServer(app),wss=new WebSocketServer({noServer:true,maxPayload:100*1024});
server.on('upgrade',(req,sock,head)=>{const u=userFrom(req);if(!u){sock.destroy();return;}
  wss.handleUpgrade(req,sock,head,ws=>{ws.user=u;wss.emit('connection',ws);});});
const send=(ws,o)=>ws.readyState===1&&ws.send(JSON.stringify(o));
const bcast=o=>wss.clients.forEach(c=>send(c,o));
const online=()=>[...new Set([...wss.clients].map(c=>c.user.id))].length;
function kState(ws){const k=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);if(!k)return null;
  const t=tick(k.id);ws.kid=k.id;return{kingdom:pub(t),res:Object.fromEntries(RES.map(r=>[r,Math.floor(t[r])])),perHour:t.perHour,cap:t.cap,territories:owned(k.id),...G.snapshot(k.id),income:income(k.id),now:now()};}
function pushState(ws){const s=kState(ws);send(ws,{type:'state',state:s});}
const CONQUEST_COST={gold:150,food:100,wood:50,stone:0,iron:0},COOLDOWN=3000;
wss.on('connection',ws=>{
  ws.on('error',()=>{});
  const init=()=>{send(ws,{type:'defs',buildings:G.BUILDINGS,units:G.UNITS});pushState(ws);send(ws,{type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});
    send(ws,{type:'chat_history',msgs:db.prepare('SELECT name,text,ts FROM chat ORDER BY id DESC LIMIT 50').all().reverse()});};
  init();bcast({type:'online',n:online()});
  ws.on('close',()=>bcast({type:'online',n:online()}));
  ws.on('message',raw=>{
    if(limited('ws'+ws.user.id,40,5000))return send(ws,{type:'error',error:'Çok hızlı istek.'});
    let m;try{m=JSON.parse(raw);}catch{return;}
    if(raw.length>2000&&!/^update_/.test(m&&m.type))return send(ws,{type:'error',error:'Mesaj çok büyük.'});
    try{handle(ws,m);}catch(e){console.error(e);send(ws,{type:'error',error:'Sunucu hatası.'});}});
});
const HEX=/^#[0-9a-fA-F]{6}$/,PATTERNS=['solid','horizontal','vertical','diagonal','cross','chevron','quarters','saltire'],EMBLEMS=['crown','sword','tower','star','moon','tree','wheel','fleur'];
function handle(ws,m){
  if(m.type==='create_kingdom'){
    if(db.prepare('SELECT 1 FROM kingdoms WHERE user_id=?').get(ws.user.id))return send(ws,{type:'error',error:'Zaten bir krallığın var.'});
    const{name,tag,color1,color2,pattern,emblem,territory}=m,motto=typeof m.motto==='string'?m.motto.trim().slice(0,60):'';
    if(typeof name!=='string'||!/^[A-Za-z0-9ğüşıöçĞÜŞİÖÇ' -]{3,24}$/.test(name))return send(ws,{type:'error',error:'Krallık adı 3-24 karakter.'});
    if(typeof tag!=='string'||!/^[A-Za-z0-9]{2,4}$/.test(tag))return send(ws,{type:'error',error:'Kısaltma 2-4 harf/rakam.'});
    if(!HEX.test(color1)||!HEX.test(color2)||!PATTERNS.includes(pattern)||!EMBLEMS.includes(emblem))return send(ws,{type:'error',error:'Geçersiz bayrak.'});
    if(db.prepare('SELECT 1 FROM kingdoms WHERE name=?').get(name))return send(ws,{type:'error',error:'Bu krallık adı alınmış.'});
    const c=Number.isInteger(territory)&&cell(territory);
    if(!c||!c.land||['mountain','snow'].includes(c.terrain))return send(ws,{type:'error',error:'Bu bölge başlangıç için uygun değil.'});
    const tx=db.transaction(()=>{ // atomic: check-and-claim
      const t=db.prepare('SELECT owner_id FROM territories WHERE id=?').get(territory);if(!t||t.owner_id)throw new Error('taken');
      const near=[territory,...c.nb,...c.nb.flatMap(n=>cell(n).nb||[])];
      if(near.some(n=>db.prepare('SELECT owner_id FROM territories WHERE id=?').get(n)?.owner_id))throw new Error('near');
      const kid=db.prepare('INSERT INTO kingdoms(user_id,name,tag,color1,color2,pattern,emblem,capital_id,gold,food,wood,stone,iron,last_tick,created_at,motto) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(ws.user.id,name,tag.toUpperCase(),color1,color2,pattern,emblem,territory,1000,800,500,300,200,now(),now(),motto).lastInsertRowid;
      db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(kid,now(),territory);return kid;});
    try{tx();}catch(e){return send(ws,{type:'error',error:e.message==='taken'?'Bu bölge zaten sahipli.':e.message==='near'?'Başka bir krallığa çok yakın.':'Hata.'});}
    pushState(ws);bcast({type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});
    wss.clients.forEach(c=>c!==ws&&pushState(c));return;}
  if(m.type==='update_profile'){
    if(limited('pupd'+ws.user.id,15,36e5))return send(ws,{type:'error',error:'Çok fazla değişiklik, sonra dene.'});
    const dn=typeof m.display_name==='string'?m.display_name.trim():'',bio=typeof m.bio==='string'?m.bio.trim().slice(0,160):'';
    if(!/^[\p{L}\p{N} _'.-]{3,20}$/u.test(dn))return send(ws,{type:'error',error:'Oyuncu adı 3-20 karakter olmalı (harf, rakam, boşluk).'});
    if(m.avatar!==undefined&&m.avatar!==''&&!okImg(m.avatar))return send(ws,{type:'error',error:'Geçersiz resim (png/jpeg/webp, küçük boyutlu olmalı).'});
    db.prepare('UPDATE users SET display_name=?,bio=? WHERE id=?').run(dn,bio,ws.user.id);
    if(m.avatar!==undefined)db.prepare('UPDATE users SET avatar=? WHERE id=?').run(m.avatar,ws.user.id);
    return send(ws,{type:'saved',what:'profile',name:dn,bio,avatar:m.avatar});}
  if(m.type==='update_kingdom'){
    const k=db.prepare('SELECT * FROM kingdoms WHERE user_id=?').get(ws.user.id);if(!k)return send(ws,{type:'error',error:'Önce krallık kur.'});
    if(limited('kupd'+ws.user.id,15,36e5))return send(ws,{type:'error',error:'Çok fazla değişiklik, sonra dene.'});
    const name=typeof m.name==='string'?m.name.trim():k.name,tag=typeof m.tag==='string'?m.tag:k.tag,motto=typeof m.motto==='string'?m.motto.trim().slice(0,60):k.motto;
    const c1=m.color1??k.color1,c2=m.color2??k.color2,pat=m.pattern??k.pattern,emb=m.emblem??k.emblem;
    if(!/^[A-Za-z0-9ğüşıöçĞÜŞİÖÇ' -]{3,24}$/.test(name))return send(ws,{type:'error',error:'Krallık adı 3-24 karakter.'});
    if(!/^[A-Za-z0-9]{2,4}$/.test(tag))return send(ws,{type:'error',error:'Kısaltma 2-4 harf/rakam.'});
    if(!HEX.test(c1)||!HEX.test(c2)||!PATTERNS.includes(pat)||!EMBLEMS.includes(emb))return send(ws,{type:'error',error:'Geçersiz bayrak.'});
    if(m.image!==undefined&&m.image!==''&&!okImg(m.image))return send(ws,{type:'error',error:'Geçersiz resim.'});
    if(db.prepare('SELECT 1 FROM kingdoms WHERE name=? AND id<>?').get(name,k.id))return send(ws,{type:'error',error:'Bu krallık adı alınmış.'});
    db.prepare('UPDATE kingdoms SET name=?,tag=?,motto=?,color1=?,color2=?,pattern=?,emblem=? WHERE id=?').run(name,tag.toUpperCase(),motto,c1,c2,pat,emb,k.id);
    if(m.image!==undefined)db.prepare('UPDATE kingdoms SET image=? WHERE id=?').run(m.image,k.id);
    G.audit(k.id,'update_kingdom',{name});send(ws,{type:'saved',what:'kingdom'});
    bcast({type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});return wss.clients.forEach(c=>c.kid===k.id&&pushState(c));}
  if(m.type==='profile'){const k=db.prepare('SELECT * FROM kingdoms WHERE id=?').get(m.kingdom_id);if(!k)return send(ws,{type:'error',error:'Krallık bulunamadı.'});
    const u=db.prepare('SELECT id,username,display_name,bio,avatar FROM users WHERE id=?').get(k.user_id),ids=owned(k.id);
    return send(ws,{type:'profile',data:{kingdom:{...pub(k),image:k.image,founded:k.created_at},ruler:{name:u.display_name||u.username,bio:u.bio,avatar:u.avatar},
      stats:{territories:ids.length,pop:ids.reduce((a,i)=>a+cell(i).pop,0),units:db.prepare('SELECT COALESCE(SUM(count),0) n FROM units WHERE kingdom_id=?').get(k.id).n,online:[...wss.clients].some(c=>c.user.id===k.user_id)}}});}
  if(!ws.kid&&!db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id))return send(ws,{type:'error',error:'Önce krallık kur.'});
  if(m.type==='sync')return pushState(ws);
  if(m.type==='rankings'){const rows=db.prepare('SELECT * FROM kingdoms').all().map(k=>{const ids=owned(k.id);
      return{...pub(k),territories:ids.length,pop:ids.reduce((s,i)=>s+cell(i).pop,0),units:db.prepare('SELECT COALESCE(SUM(count),0) n FROM units WHERE kingdom_id=?').get(k.id).n};});
    return send(ws,{type:'rankings',rows:rows.sort((a,b)=>b.territories-a.territories||b.pop-a.pop).slice(0,50)});}
  if(m.type==='chat'){const k=db.prepare('SELECT id,name FROM kingdoms WHERE user_id=?').get(ws.user.id);
    const text=typeof m.text==='string'?m.text.trim().slice(0,200):'';if(!text)return;
    if(limited('chat'+ws.user.id,6,10000))return send(ws,{type:'error',error:'Çok hızlı mesaj.'});
    const ts=now();db.prepare('INSERT INTO chat(kingdom_id,name,text,ts) VALUES(?,?,?,?)').run(k.id,dname(ws.user.id),text,ts);
    return bcast({type:'chat',msg:{name:dname(ws.user.id),text,ts}});}
  if(m.type==='build'||m.type==='recruit'){
    const t0=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id),tid=m.territory;
    const res=db.transaction(()=>{const k=tick(t0.id);
      if(!Number.isInteger(tid)||!db.prepare('SELECT 1 FROM territories WHERE id=? AND owner_id=?').get(tid,k.id))return'Bu bölge senin değil.';
      let cost,fin,pend;
      if(m.type==='build'){const d=G.BUILDINGS[m.building];if(!d)return'Geçersiz bina.';
        const cur=db.prepare('SELECT level FROM buildings WHERE territory_id=? AND type=?').get(tid,m.building)?.level||0;
        if(db.prepare('SELECT 1 FROM build_queue WHERE territory_id=? AND type=?').get(tid,m.building))return'Bu bina zaten inşa ediliyor.';
        if(db.prepare('SELECT COUNT(*) n FROM build_queue WHERE kingdom_id=?').get(k.id).n>=3)return'İnşaat kuyruğu dolu (3).';
        if(cur>=d.max)return'Maksimum seviye.';cost=G.costAt(d,cur);fin=now()+G.buildMs(d,cur);pend=['INSERT INTO build_queue(kingdom_id,territory_id,type,to_level,finish_at) VALUES(?,?,?,?,?)',[k.id,tid,m.building,cur+1,fin]];}
      else{const d=G.UNITS[m.unit],n=m.count;if(!d)return'Geçersiz birim.';if(!Number.isInteger(n)||n<1||n>50)return'Miktar 1-50 olmalı.';
        const lv=db.prepare('SELECT level FROM buildings WHERE territory_id=? AND type=?').get(tid,d.req[0])?.level||0;
        if(lv<d.req[1])return`Gerekli: ${G.BUILDINGS[d.req[0]].name} seviye ${d.req[1]} (bu bölgede).`;
        if(db.prepare('SELECT COUNT(*) n FROM recruit_queue WHERE kingdom_id=?').get(k.id).n>=5)return'Eğitim kuyruğu dolu (5).';
        cost=Object.fromEntries(Object.entries(d.cost).map(([r,v])=>[r,v*n]));fin=now()+Math.ceil(d.time*n*1000/G.SPEED);pend=['INSERT INTO recruit_queue(kingdom_id,territory_id,unit,count,finish_at) VALUES(?,?,?,?,?)',[k.id,tid,m.unit,n,fin]];}
      for(const r of RES)if((cost[r]||0)>k[r])return'Yetersiz kaynak.';
      db.prepare(`UPDATE kingdoms SET ${RES.map(r=>r+'='+r+'-'+(cost[r]||0)).join(',')} WHERE id=?`).run(k.id);
      db.prepare(pend[0]).run(...pend[1]);G.audit(k.id,m.type,{tid,m:m.building||m.unit,n:m.count,cost});return null;})();
    if(res)return send(ws,{type:'error',error:res});return pushState(ws);}
  if(m.type==='conquer'){
    const id=m.territory,c=Number.isInteger(id)&&cell(id);if(!c||!c.land)return send(ws,{type:'error',error:'Geçersiz bölge.'});
    const res=db.transaction(()=>{
      const t=tick(ws.kid=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id).id);
      if(now()-t.last_action<COOLDOWN)return'Biraz bekle.';
      const tr=db.prepare('SELECT owner_id FROM territories WHERE id=?').get(id);
      if(tr.owner_id)return tr.owner_id===t.id?'Bu bölge zaten senin.':'Bu bölge başka krallığa ait; savaş sistemi Aşama 4\'te eklenecek.';
      if(!c.nb.some(n=>cell(n).land&&db.prepare('SELECT 1 FROM territories WHERE id=? AND owner_id=?').get(n,t.id)))return'Sadece sınırındaki bölgeleri alabilirsin.';
      for(const r of RES)if(t[r]<CONQUEST_COST[r])return'Yetersiz kaynak.';
      db.prepare('UPDATE kingdoms SET gold=gold-?,food=food-?,wood=wood-?,last_action=? WHERE id=?').run(CONQUEST_COST.gold,CONQUEST_COST.food,CONQUEST_COST.wood,now(),t.id);
      db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(t.id,now(),id);return null;})();
    if(res)return send(ws,{type:'error',error:res});
    pushState(ws);return bcast({type:'ownership',changes:[{id,owner_id:ws.kid}]});}
}
setInterval(()=>wss.clients.forEach(ws=>ws.kid&&pushState(ws)),15000);
server.listen(PORT,()=>console.log('DOMINION http://localhost:'+PORT));
module.exports={server};
