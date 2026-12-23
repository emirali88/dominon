const express=require('express'),http=require('http'),{WebSocketServer}=require('ws'),bcrypt=require('bcryptjs'),crypto=require('crypto'),path=require('path');
const db=require('./db'),{generate}=require('./worldgen'),G=require('./game');
const PORT=Number(process.env.PORT)||3000,HOST=process.env.HOST||'0.0.0.0',RES=['gold','food','wood','stone','iron'];
// ---- world bootstrap (generated once, persisted) ----
let m=db.prepare("SELECT v FROM meta WHERE k='world'").get(),world;
if(m)world=JSON.parse(m.v);else{world=generate(Number(process.env.WORLD_SEED)||1337);
  db.prepare("INSERT INTO meta VALUES('world',?)").run(JSON.stringify(world));
  const ins=db.prepare('INSERT INTO territories(id) VALUES(?)');db.transaction(()=>world.cells.filter(c=>c.land).forEach(c=>ins.run(c.id)))();console.log('world generated');}
const cell=id=>world.cells[id];
// ---- helpers ----
const now=()=>Date.now(),rate=new Map();

const SEASONS=[
{id:'spring',name:'İlkbahar',icon:'🌱',effect:'Yiyecek +%15',description:'Doğa canlanıyor.',mult:{food:1.15}},
{id:'summer',name:'Yaz',icon:'☀️',effect:'Yiyecek +%8 · Altın +%3',description:'Uzun günler ve canlı pazarlar.',mult:{food:1.08,gold:1.03}},
{id:'autumn',name:'Sonbahar',icon:'🍂',effect:'Yiyecek +%20 · Odun +%8',description:'Hasat zamanı.',mult:{food:1.20,wood:1.08}},
{id:'winter',name:'Kış',icon:'❄️',effect:'Yiyecek −%18 · Odun +%12',description:'Zorlu kış koşulları.',mult:{food:.82,wood:1.12}}
];
const WEATHERS=[
{id:'clear',name:'Açık hava',icon:'🌤️',effect:'Ek etki yok',description:'Sakin hava.',mult:{}},
{id:'rain',name:'Yağmur',icon:'🌧️',effect:'Yiyecek +%8',description:'Yağmur tarlaları besliyor.',mult:{food:1.08}},
{id:'fog',name:'Sis',icon:'🌫️',effect:'Altın −%3',description:'Ticaret yavaşlıyor.',mult:{gold:.97}},
{id:'snow',name:'Kar yağışı',icon:'🌨️',effect:'Yiyecek −%10',description:'Soğuk hava etkisini gösteriyor.',mult:{food:.90}},
{id:'storm',name:'Fırtına',icon:'⛈️',effect:'Tüm üretim −%5',description:'Fırtına üretimi zorluyor.',mult:{gold:.95,food:.95,wood:.95,stone:.95,iron:.95}}
];
const WORLD_EVENTS=[
{id:'festival',name:'Kraliyet Festivali',icon:'🎉',effect:'Altın +%12',description:'Şehirlerde kutlama ve pazar hareketliliği.',mult:{gold:1.12}},
{id:'harvest',name:'Büyük Hasat',icon:'🌾',effect:'Yiyecek +%20',description:'Bereketli hasat bütün krallıklara ulaşıyor.',mult:{food:1.20}},
{id:'tradefair',name:'Büyük Ticaret Fuarı',icon:'🛒',effect:'Altın +%15',description:'Uzak diyarlardan tüccarlar geliyor.',mult:{gold:1.15}},
{id:'drought',name:'Kuraklık',icon:'🏜️',effect:'Yiyecek −%18',description:'Yağış azlığı tarımı zorluyor.',mult:{food:.82}}
];
function worldStatus(){
 const t=now();let row=db.prepare('SELECT * FROM world_cycle WHERE id=1').get();
 if(!row){db.prepare('INSERT INTO world_cycle(id,season_index,weather_index,event_index,season_started_at,weather_started_at,event_started_at) VALUES(1,0,0,0,?,?,?)').run(t,t,t);row=db.prepare('SELECT * FROM world_cycle WHERE id=1').get();}
 const sm=Math.max(60000,Number(process.env.DOMINION_SEASON_MS)||900000),wm=Math.max(30000,Number(process.env.DOMINION_WEATHER_MS)||240000),em=Math.max(60000,Number(process.env.DOMINION_EVENT_MS)||720000);
 let si=row.season_index,wi=row.weather_index,ei=row.event_index,ss=row.season_started_at,ws=row.weather_started_at,es=row.event_started_at;
 if(t-ss>=sm){const n=Math.floor((t-ss)/sm);si=(si+n)%SEASONS.length;ss+=n*sm;addRoyalMessage(null,null,'world','Dünyada mevsim değişti: '+SEASONS[si].name+'.');}
 if(t-ws>=wm){const n=Math.floor((t-ws)/wm);wi=(wi+n)%WEATHERS.length;ws+=n*wm;addRoyalMessage(null,null,'world','Hava değişti: '+WEATHERS[wi].name+'.');}
 if(t-es>=em){const n=Math.floor((t-es)/em);ei=(ei+n)%WORLD_EVENTS.length;es+=n*em;addRoyalMessage(null,null,'world','Yeni dünya olayı: '+WORLD_EVENTS[ei].name+'.');}
 if(si!==row.season_index||wi!==row.weather_index||ei!==row.event_index||ss!==row.season_started_at||ws!==row.weather_started_at||es!==row.event_started_at)
  db.prepare('UPDATE world_cycle SET season_index=?,weather_index=?,event_index=?,season_started_at=?,weather_started_at=?,event_started_at=? WHERE id=1').run(si,wi,ei,ss,ws,es);
 return {season:SEASONS[si],weather:WEATHERS[wi],event:WORLD_EVENTS[ei],nextSeasonAt:ss+sm,nextWeatherAt:ws+wm,nextEventAt:es+em};
}
function applyWorldModifiers(p){const w=worldStatus();for(const r of RES)p[r]*=(w.season.mult[r]||1)*(w.weather.mult[r]||1)*(w.event.mult[r]||1);return p;}
const DAILY_QUESTS=[
{key:'expand',title:'Yeni Ufuklar',description:'En az iki bölgeyi yönet.',metric:'territories',goal:2,gold:160,food:100,icon:'🧭'},
{key:'builder',title:'Şehir Kurucusu',description:'Toplam bir bina seviyesi geliştir.',metric:'buildings',goal:1,gold:120,food:0,icon:'🏗️'},
{key:'scholar',title:'Bilgi Işığı',description:'Bir teknoloji araştırmasını tamamla.',metric:'research',goal:1,gold:200,food:0,icon:'📖'}
];
const ACHIEVEMENTS=[
{key:'founder',title:'İlk Adım',description:'Kendi krallığını kur.',icon:'🏛️'},
{key:'expander',title:'Yeni Ufuklar',description:'En az beş bölgeyi yönet.',icon:'🗺️'},
{key:'architect',title:'Usta Mimar',description:'Beş bina seviyesi geliştir.',icon:'🏗️'},
{key:'scholar',title:'Bilginin Koruyucusu',description:'Üç teknoloji araştırmasını tamamla.',icon:'📚'},
{key:'diplomat',title:'Barış Elçisi',description:'Bir krallıkla ittifak veya ticaret kur.',icon:'🤝'},
{key:'metropolis',title:'Canlı Şehirler',description:'Toplam nüfusu 3.000 üzerine çıkar.',icon:'🏙️'}
];
function syncDailyQuests(kid){
 const day=new Date(now()).toISOString().slice(0,10),vals={
 territories:db.prepare('SELECT COUNT(*) n FROM territories WHERE owner_id=?').get(kid).n,
 buildings:db.prepare('SELECT COALESCE(SUM(b.level),0) n FROM buildings b JOIN territories t ON t.id=b.territory_id WHERE t.owner_id=?').get(kid).n,
 research:db.prepare('SELECT COUNT(*) n FROM research WHERE kingdom_id=?').get(kid).n};
 for(const q of DAILY_QUESTS){
  db.prepare('INSERT OR IGNORE INTO daily_quests(kingdom_id,quest_day,quest_key,title,description,progress,goal,reward_gold,reward_food) VALUES(?,?,?,?,?,0,?,?,?)').run(kid,day,q.key,q.title,q.description,q.goal,q.gold,q.food);
  db.prepare('UPDATE daily_quests SET title=?,description=?,progress=MIN(goal,?) WHERE kingdom_id=? AND quest_day=? AND quest_key=?').run(q.title,q.description,vals[q.metric],kid,day,q.key);
 }
 return db.prepare('SELECT quest_key,title,description,progress,goal,reward_gold,reward_food,claimed_at FROM daily_quests WHERE kingdom_id=? AND quest_day=? ORDER BY quest_key').all(kid,day).map(x=>({...x,icon:DAILY_QUESTS.find(q=>q.key===x.quest_key)?.icon||'⭐'}));
}
function syncAchievements(kid){
 const ids=owned(kid),buildings=db.prepare('SELECT COALESCE(SUM(b.level),0) n FROM buildings b JOIN territories t ON t.id=b.territory_id WHERE t.owner_id=?').get(kid).n;
 const research=db.prepare('SELECT COUNT(*) n FROM research WHERE kingdom_id=?').get(kid).n;
 const diplomacy=db.prepare("SELECT COUNT(*) n FROM diplomacy WHERE (kingdom_a=? OR kingdom_b=?) AND status IN ('allied','trade')").get(kid,kid).n;
 const pop=ids.reduce((sum,id)=>sum+(cell(id)?.pop||0),0);
 const cond={founder:ids.length>0,expander:ids.length>=5,architect:buildings>=5,scholar:research>=3,diplomat:diplomacy>0,metropolis:pop>=3000};
 for(const a of ACHIEVEMENTS)if(cond[a.key])db.prepare('INSERT OR IGNORE INTO achievement_unlocks(kingdom_id,achievement_key,unlocked_at) VALUES(?,?,?)').run(kid,a.key,now());
 const got=new Map(db.prepare('SELECT achievement_key,unlocked_at FROM achievement_unlocks WHERE kingdom_id=?').all(kid).map(x=>[x.achievement_key,x.unlocked_at]));
 return ACHIEVEMENTS.map(a=>({...a,unlocked:got.has(a.key),unlocked_at:got.get(a.key)||null}));
}
function getChronicle(kid){return db.prepare('SELECT id,ts,action,detail FROM audit WHERE kingdom_id=? ORDER BY ts DESC LIMIT 30').all(kid);}

function limited(key,max,ms){const t=now(),a=(rate.get(key)||[]).filter(x=>t-x<ms);a.push(t);rate.set(key,a);return a.length>max;}
const owned=kid=>db.prepare('SELECT id FROM territories WHERE owner_id=?').all(kid).map(r=>r.id);
function perHour(kid){const p={gold:0,food:0,wood:0,stone:0,iron:0};
  for(const id of owned(kid)){const c=cell(id);for(const r of RES)p[r]+=6*c.res[r]*(1+c.pop/4000);}
  const b=G.buildingProd(kid),u=G.upkeep(kid);for(const r of RES)p[r]+=b[r];
  const tech=new Set(db.prepare('SELECT technology_id FROM research WHERE kingdom_id=?').all(kid).map(r=>r.technology_id));
  if(tech.has('agriculture'))p.food*=1.2;
  if(tech.has('metallurgy'))p.iron*=1.2;
  if(tech.has('commerce'))p.gold*=1.15;
  if(tech.has('steam'))for(const r of RES)p[r]*=1.1;
  if(tech.has('railways'))for(const r of RES)p[r]*=1.15;
  if(tech.has('electricity')){p.gold*=1.2;p.food*=1.2;}
  applyWorldModifiers(p);
  const trade=db.prepare("SELECT COUNT(*) n FROM diplomacy WHERE status='trade' AND (kingdom_a=? OR kingdom_b=?) AND trade_until>?").get(kid,kid,now()).n;
  if(trade)p.gold*=1+Math.min(.20,trade*.05);
  const tax=db.prepare('SELECT tax_rate FROM kingdoms WHERE id=?').get(kid),population=owned(kid).reduce((sum,id)=>sum+cell(id).pop,0);
  p.gold+=30-u.gold+Math.round(population*(tax?.tax_rate??10)*0.001);p.food+=30-u.food;return p;}
function income(kid){const base=Object.fromEntries(RES.map(r=>[r,0]));
  for(const id of owned(kid)){const c=cell(id);for(const r of RES)base[r]+=6*c.res[r]*(1+c.pop/4000);}base.gold+=30;base.food+=30;
  return{base,build:G.buildingProd(kid),upkeep:G.upkeep(kid)};}
function tick(kid){G.processQueues(kid);const k=db.prepare('SELECT * FROM kingdoms WHERE id=?').get(kid);if(!k)return null;
  const dt=(now()-k.last_tick)/3600000,p=perHour(kid),cap=5000+owned(kid).length*500+G.capBonus(kid),u={};
  for(const r of RES)u[r]=Math.max(0,Math.min(cap,k[r]+p[r]*dt));
  if(k.cheat_resources)for(const r of RES)u[r]=999999999;
  else if(k.cheat_gold)u.gold=999999999;
  db.prepare('UPDATE kingdoms SET gold=?,food=?,wood=?,stone=?,iron=?,last_tick=? WHERE id=?').run(u.gold,u.food,u.wood,u.stone,u.iron,now(),kid);
  return{...k,...u,last_tick:now(),perHour:p,cap};}
const pub=k=>({motto:k.motto,id:k.id,name:k.name,tag:k.tag,color1:k.color1,color2:k.color2,pattern:k.pattern,emblem:k.emblem,capital_id:k.capital_id,is_ai:!!k.is_ai,personality:k.personality||'defensive',era:k.era||1,reputation:k.reputation||50,tax_rate:k.tax_rate??10,happiness:k.happiness??75});
const kingdoms=()=>db.prepare('SELECT * FROM kingdoms').all().map(pub);
const ownership=()=>db.prepare('SELECT id,owner_id FROM territories WHERE owner_id IS NOT NULL').all();
function addRoyalMessage(fromId,toId,category,message){
  db.prepare('INSERT INTO royal_messages(from_kingdom_id,to_kingdom_id,category,text,ts) VALUES(?,?,?,?,?)').run(fromId||null,toId||null,category,String(message).slice(0,500),now());
}
const pairIds=(a,b)=>a<b?[a,b]:[b,a];
function relationOf(a,b){const [x,y]=pairIds(a,b);return db.prepare('SELECT * FROM diplomacy WHERE kingdom_a=? AND kingdom_b=?').get(x,y)||{kingdom_a:x,kingdom_b:y,status:'neutral',relation:50,trade_until:0,last_contact_at:0};}
function setRelation(a,b,status,delta=0){
  const [x,y]=pairIds(a,b),old=relationOf(a,b),score=Math.max(0,Math.min(100,old.relation+delta));
  db.prepare('INSERT INTO diplomacy(kingdom_a,kingdom_b,status,relation,trade_until,last_contact_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(kingdom_a,kingdom_b) DO UPDATE SET status=excluded.status,relation=excluded.relation,trade_until=excluded.trade_until,updated_at=excluded.updated_at')
    .run(x,y,status,score,status==='trade'?now()+86400000:old.trade_until,old.last_contact_at,now());
}
const AI_KINGS=[
  {key:'north',name:'Veyr Krallığı',tag:'VEYR',ruler:'Kral Aurelian',personality:'diplomatic',motto:'Sözümüz çelikten keskindir.',color1:'#294a70',color2:'#d2b36b',pattern:'diagonal',emblem:'crown'},
  {key:'sun',name:'Solmere İmparatorluğu',tag:'SOL',ruler:'İmparatoriçe Elira',personality:'industrialist',motto:'Bilgi, gücün temelidir.',color1:'#8a6728',color2:'#e2c77c',pattern:'quarters',emblem:'star'},
  {key:'ash',name:'Ashford Hanedanlığı',tag:'ASH',ruler:'Kral Thorne',personality:'expansionist',motto:'Sınırlarımız ufuktur.',color1:'#702f32',color2:'#d5d0bd',pattern:'horizontal',emblem:'sword'},
  {key:'mere',name:'Norhaven Krallığı',tag:'NOR',ruler:'Kraliçe Maelis',personality:'defensive',motto:'Halkımızın huzuru.',color1:'#35614d',color2:'#d9dfc9',pattern:'cross',emblem:'tower'}
];
function seedAiKingdoms(){
  if(db.prepare('SELECT COUNT(*) n FROM kingdoms WHERE is_ai=1').get().n)return;
  for(let i=0;i<AI_KINGS.length;i++){
    const d=AI_KINGS[i],target=[[.18,.24],[.78,.22],[.22,.76],[.80,.77]][i];
    const candidates=world.cells.filter(c=>c.land&&!['mountain','snow','lake'].includes(c.terrain)&&!db.prepare('SELECT owner_id FROM territories WHERE id=?').get(c.id)?.owner_id);
    candidates.sort((a,b)=>Math.hypot(a.x/world.W-target[0],a.y/world.H-target[1])-Math.hypot(b.x/world.W-target[0],b.y/world.H-target[1]));
    let capital=null;
    for(const c of candidates){
      const area=new Set([c.id,...c.nb]);c.nb.forEach(n=>(cell(n).nb||[]).forEach(x=>area.add(x)));
      if([...area].some(id=>db.prepare('SELECT owner_id FROM territories WHERE id=?').get(id)?.owner_id))continue;
      capital=c;break;
    }
    if(!capital)continue;
    const username='ai_'+d.key;let u=db.prepare('SELECT id FROM users WHERE username=?').get(username);
    if(!u){const uid=db.prepare('INSERT INTO users(username,pass_hash,created_at,display_name) VALUES(?,?,?,?)').run(username,'!NPC_ONLY_'+crypto.randomBytes(24).toString('hex'),now(),d.ruler).lastInsertRowid;u={id:uid};}
    const existing=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(u.id);if(existing)continue;
    const kid=db.prepare('INSERT INTO kingdoms(user_id,name,tag,color1,color2,pattern,emblem,capital_id,gold,food,wood,stone,iron,last_tick,created_at,motto,is_ai,personality,era,reputation,ai_last_action) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?)')
      .run(u.id,d.name,d.tag,d.color1,d.color2,d.pattern,d.emblem,capital.id,2200,1800,1200,900,650,now(),now(),d.motto,d.personality,1,65,now()).lastInsertRowid;
    const territoryIds=[capital.id,...capital.nb.map(id=>cell(id)).filter(c=>c.land&&!['mountain','snow','lake'].includes(c.terrain)&&!db.prepare('SELECT owner_id FROM territories WHERE id=?').get(c.id)?.owner_id).sort((a,b)=>b.strategic-a.strategic).slice(0,2).map(c=>c.id)];
    territoryIds.forEach(id=>db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(kid,now(),id));
    db.prepare('INSERT INTO buildings(territory_id,type,level) VALUES(?,?,?)').run(capital.id,'barracks',1);
    db.prepare('INSERT INTO buildings(territory_id,type,level) VALUES(?,?,?)').run(capital.id,'farm',1);
    db.prepare('INSERT INTO buildings(territory_id,type,level) VALUES(?,?,?)').run(capital.id,'wall',1);
    db.prepare('INSERT INTO units(kingdom_id,territory_id,unit,count) VALUES(?,?,?,?)').run(kid,capital.id,'spearman',8);
    addRoyalMessage(kid,null,'world',d.name+' kuruldu. '+d.ruler+' krallığın başına geçti.');
  }
}
if(process.env.DOMINION_TESTING!=='1')seedAiKingdoms();
function pushDiplomacy(ws){
  const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);if(!mine)return;
  const others=db.prepare('SELECT k.*,u.username ruler_username,u.display_name ruler_display FROM kingdoms k JOIN users u ON u.id=k.user_id WHERE k.id<>? ORDER BY k.is_ai DESC,k.name').all(mine.id).map(k=>{
    const r=relationOf(mine.id,k.id);return{...pub(k),ruler_name:k.ruler_display||k.ruler_username,relation:r.relation,status:r.status,trade_until:r.trade_until};
  });
  const offers=db.prepare("SELECT o.*,k.name from_name,k.tag from_tag,k.is_ai from_ai FROM diplomacy_offers o JOIN kingdoms k ON k.id=o.from_id WHERE o.to_id=? AND o.status='pending' AND o.expires_at>? ORDER BY o.created_at DESC").all(mine.id,now());
  send(ws,{type:'diplomacy_state',kingdoms:others,offers});
}

// ---- http ----
const app=express();app.use(require('compression')());app.use(express.json({limit:'10kb'}));
// Serve Three.js from the locally installed npm package. The battle scene no longer
// depends on a third-party CDN, so the game still renders 3D when that CDN is blocked.
app.use('/vendor',express.static(path.join(__dirname,'..','node_modules','three','build'),{maxAge:'1d',immutable:true}));
app.use('/three-examples',express.static(path.join(__dirname,'..','node_modules','three','examples','jsm'),{maxAge:'1d',immutable:true}));
app.use(express.static(path.join(__dirname,'..','public'),{maxAge:0,etag:true}));
app.get('/health',(_req,res)=>{try{db.prepare('SELECT 1 AS ok').get();res.status(200).json({ok:true,uptime:Math.floor(process.uptime()),timestamp:now()});}catch(e){console.error('health check failed',e);res.status(503).json({ok:false});}});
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
  const t=tick(k.id);ws.kid=k.id;
  const royalMessages=db.prepare('SELECT m.id,m.category,m.text,m.ts,k.name speaker,k.tag speaker_tag,k.is_ai speaker_ai FROM royal_messages m LEFT JOIN kingdoms k ON k.id=m.from_kingdom_id WHERE m.to_kingdom_id IS NULL OR m.to_kingdom_id=? ORDER BY m.ts DESC LIMIT 30').all(k.id);
  return{kingdom:pub(t),res:Object.fromEntries(RES.map(r=>[r,Math.floor(t[r])])),cheats:{resources:!!t.cheat_resources,gold:!!t.cheat_gold},perHour:t.perHour,cap:t.cap,territories:owned(k.id),royalMessages,worldStatus:worldStatus(),quests:syncDailyQuests(k.id),achievements:syncAchievements(k.id),chronicle:getChronicle(k.id),...G.snapshot(k.id),income:income(k.id),now:now()};}
function pushState(ws){const s=kState(ws);send(ws,{type:'state',state:s});}
const CONQUEST_COST={gold:150,food:100,wood:50,stone:0,iron:0},COOLDOWN=3000;
wss.on('connection',ws=>{
  ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true;});
  ws.on('error',()=>{});
  const init=()=>{send(ws,{type:'defs',buildings:G.BUILDINGS,units:G.UNITS,technologies:G.TECHS});pushState(ws);pushDiplomacy(ws);send(ws,{type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});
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
      db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(kid,now(),territory);G.audit(kid,'found_kingdom',{name,territory});return kid;});
    try{tx();}catch(e){return send(ws,{type:'error',error:e.message==='taken'?'Bu bölge zaten sahipli.':e.message==='near'?'Başka bir krallığa çok yakın.':'Hata.'});}
    const playerKingdom=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);
    const ai=db.prepare('SELECT id FROM kingdoms WHERE is_ai=1 ORDER BY RANDOM() LIMIT 1').get();
    if(ai&&playerKingdom)addRoyalMessage(ai.id,playerKingdom.id,'diplomacy','Yeni hükümdar, krallığınızın kuruluşunu öğrendik. Sınırlarımızda barış ve karşılıklı saygı olmasını umuyoruz.');
    pushState(ws);pushDiplomacy(ws);bcast({type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});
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
  if(m.type==='cheat_code'){
    if(limited('cheat'+ws.user.id,5,10000))return send(ws,{type:'error',error:'Kod denemeleri için biraz bekle.'});
    const code=typeof m.code==='string'?m.code.trim().toLocaleLowerCase('tr-TR'):'';
    if(code!=='sevimsiz')return send(ws,{type:'error',error:'Kod geçersiz.'});
    const k=db.prepare('SELECT id,cheat_resources,cheat_resources_restore,cheat_gold,cheat_gold_restore,gold,food,wood,stone,iron FROM kingdoms WHERE user_id=?').get(ws.user.id);
    if(!k)return send(ws,{type:'error',error:'Önce krallık kur.'});
    const active=!k.cheat_resources;
    if(active){
      // Preserve the pre-cheat balance for every resource. Migrate any old gold-only cheat back first.
      const previous={
        gold:k.cheat_gold?Number(k.cheat_gold_restore??k.gold):Number(k.gold),
        food:Number(k.food),wood:Number(k.wood),stone:Number(k.stone),iron:Number(k.iron)
      };
      db.prepare('UPDATE kingdoms SET cheat_resources=1,cheat_resources_restore=?,cheat_gold=0,cheat_gold_restore=NULL,gold=?,food=?,wood=?,stone=?,iron=?,last_tick=? WHERE id=?')
        .run(JSON.stringify(previous),...RES.map(()=>999999999),now(),k.id);
    }else{
      let previous;
      try{previous=JSON.parse(k.cheat_resources_restore||'{}');}catch{return send(ws,{type:'error',error:'Kaynak kayıt verisi okunamadı.'});}
      if(!previous||RES.some(r=>!Number.isFinite(Number(previous[r]))||Number(previous[r])<0))
        return send(ws,{type:'error',error:'Kaynak kayıt verisi geçersiz.'});
      db.prepare('UPDATE kingdoms SET cheat_resources=0,cheat_resources_restore=NULL,cheat_gold=0,cheat_gold_restore=NULL,gold=?,food=?,wood=?,stone=?,iron=?,last_tick=? WHERE id=?')
        .run(...RES.map(r=>Number(previous[r])),now(),k.id);
    }
    send(ws,{type:'cheat_result',active});
    pushState(ws);
    return;
  }
  if(!ws.kid&&!db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id))return send(ws,{type:'error',error:'Önce krallık kur.'});
  if(m.type==='sync')return pushState(ws);
  if(m.type==='claim_quest'){
    const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);if(!mine)return send(ws,{type:'error',error:'Önce krallık kur.'});
    const day=new Date(now()).toISOString().slice(0,10);syncDailyQuests(mine.id);
    const result=db.transaction(()=>{
      const q=db.prepare('SELECT * FROM daily_quests WHERE kingdom_id=? AND quest_day=? AND quest_key=?').get(mine.id,day,String(m.quest_key||''));
      if(!q)return 'Görev bulunamadı.';
      if(q.claimed_at)return 'Ödül zaten alındı.';
      if(q.progress<q.goal)return 'Görev henüz tamamlanmadı.';
      const changed=db.prepare('UPDATE daily_quests SET claimed_at=? WHERE kingdom_id=? AND quest_day=? AND quest_key=? AND claimed_at IS NULL').run(now(),mine.id,day,q.quest_key);
      if(!changed.changes)return 'Ödül zaten alındı.';
      db.prepare('UPDATE kingdoms SET gold=gold+?,food=food+? WHERE id=?').run(q.reward_gold,q.reward_food,mine.id);
      G.audit(mine.id,'quest_claim',{quest:q.quest_key,gold:q.reward_gold,food:q.reward_food});return null;
    })();
    if(result)return send(ws,{type:'error',error:result});
    addRoyalMessage(null,mine.id,'council','Günlük görev tamamlandı. Ödül hazinene eklendi.');return pushState(ws);
  }
  if(m.type==='set_tax'){
    const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id),rate=Number(m.rate);
    if(!mine)return send(ws,{type:'error',error:'Önce krallık kur.'});
    if(!Number.isInteger(rate)||rate<0||rate>30)return send(ws,{type:'error',error:'Vergi oranı 0 ile 30 arasında olmalı.'});
    const happiness=Math.max(25,Math.min(95,90-Math.max(0,rate-5)*2));
    db.prepare('UPDATE kingdoms SET tax_rate=?,happiness=? WHERE id=?').run(rate,happiness,mine.id);
    addRoyalMessage(null,mine.id,'council','Kraliyet Konseyi vergi oranını %'+rate+' olarak belirledi. Halk memnuniyeti '+happiness+' seviyesinde.');
    pushState(ws);return;
  }
  if(m.type==='rankings'){const rows=db.prepare('SELECT * FROM kingdoms').all().map(k=>{const ids=owned(k.id);
      return{...pub(k),territories:ids.length,pop:ids.reduce((s,i)=>s+cell(i).pop,0),units:db.prepare('SELECT COALESCE(SUM(count),0) n FROM units WHERE kingdom_id=?').get(k.id).n};});
    return send(ws,{type:'rankings',rows:rows.sort((a,b)=>b.territories-a.territories||b.pop-a.pop).slice(0,50)});}

  if(m.type==='diplomacy_state')return pushDiplomacy(ws);
  if(m.type==='diplomacy_action'){
    const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);if(!mine)return send(ws,{type:'error',error:'Önce krallık kur.'});
    if(limited('dip'+ws.user.id,12,30000))return send(ws,{type:'error',error:'Diplomasi işlemleri için biraz bekle.'});
    const action=String(m.action||''),target=Number(m.kingdom_id);
    if(action==='accept'||action==='reject'){
      const offer=db.prepare("SELECT * FROM diplomacy_offers WHERE id=? AND to_id=? AND status='pending' AND expires_at>?").get(Number(m.offer_id),mine.id,now());
      if(!offer)return send(ws,{type:'error',error:'Teklif artık geçerli değil.'});
      const accepted=action==='accept';db.prepare('UPDATE diplomacy_offers SET status=? WHERE id=?').run(accepted?'accepted':'rejected',offer.id);
      const from=db.prepare('SELECT * FROM kingdoms WHERE id=?').get(offer.from_id);
      if(accepted)setRelation(mine.id,from.id,offer.kind==='alliance'?'allied':'trade',offer.kind==='alliance'?12:8);
      addRoyalMessage(mine.id,from.id,'diplomacy',accepted?'Teklifinizi kabul ediyoruz. İki krallık için yeni bir dönem başlasın.':'Teklifinizi şu aşamada kabul edemiyoruz.');
      addRoyalMessage(from.id,mine.id,'diplomacy',accepted?'Diplomatik teklif kabul edildi.':'Diplomatik teklif reddedildi.');
    }else{
      const other=db.prepare('SELECT * FROM kingdoms WHERE id=?').get(target);
      if(!Number.isInteger(target)||!other||target===mine.id)return send(ws,{type:'error',error:'Geçersiz krallık.'});
      const rel=relationOf(mine.id,target);
      if(action==='war'||action==='peace'){
        setRelation(mine.id,target,action==='war'?'war':'neutral',action==='war'?-18:12);
        addRoyalMessage(mine.id,target,'diplomacy',action==='war'?'Krallığımız iki ülke arasında savaş hâli ilan etmiştir.':'Barış görüşmelerinin yeniden başlamasını teklif ediyoruz.');
        addRoyalMessage(target,mine.id,'diplomacy',action==='war'?'Savaş ilanınız sarayımıza ulaştı. Ordularımız hazır.':'Barış teklifiniz kraliyet konseyinde değerlendiriliyor.');
      }else if(action==='alliance'||action==='trade'){
        if(rel.status==='war'&&action==='alliance')return send(ws,{type:'error',error:'Önce barış yapmalısınız.'});
        const open=db.prepare("SELECT id FROM diplomacy_offers WHERE from_id=? AND to_id=? AND status='pending' AND expires_at>?").get(mine.id,target,now());
        if(open)return send(ws,{type:'error',error:'Bu krallığa zaten bekleyen bir teklif gönderdin.'});
        const message=action==='alliance'?'Krallıklarımız arasında karşılıklı savunma ve dostluk anlaşması öneriyoruz.':'Krallıklarımız arasında düzenli ticaret yolları açmayı öneriyoruz.';
        const offerId=db.prepare("INSERT INTO diplomacy_offers(from_id,to_id,kind,status,message,created_at,expires_at) VALUES(?,?,?,'pending',?,?,?)").run(mine.id,target,action,message,now(),now()+86400000).lastInsertRowid;
        if(other.is_ai){
          const bonus=other.personality==='diplomatic'?18:other.personality==='industrialist'?10:other.personality==='defensive'?5:-8;
          const threshold=action==='alliance'?58:42,accepted=rel.relation+bonus>=threshold;
          db.prepare('UPDATE diplomacy_offers SET status=? WHERE id=?').run(accepted?'accepted':'rejected',offerId);
          if(accepted)setRelation(mine.id,target,action==='alliance'?'allied':'trade',action==='alliance'?14:10);
          addRoyalMessage(target,mine.id,'diplomacy',accepted?(action==='alliance'?'Teklifinizi kabul ediyoruz. Krallıklarımızın dostluğu güçlensin.':'Ticaret anlaşmanızı kabul ediyoruz. Kervanlarımız yola çıkıyor.'):(action==='alliance'?'İttifak teklifiniz için henüz yeterli güven oluşmadı.':'Ticaret koşullarını şu an uygun bulmuyoruz.'));
        }else addRoyalMessage(mine.id,target,'diplomacy',message);
      }else return send(ws,{type:'error',error:'Bilinmeyen diplomasi işlemi.'});
    }
    pushDiplomacy(ws);pushState(ws);
    wss.clients.forEach(c=>{if(c.kid===target||c.kid===mine.id){pushDiplomacy(c);pushState(c);}});
    return;
  }
  if(m.type==='research'){
    const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);if(!mine)return send(ws,{type:'error',error:'Önce krallık kur.'});
    const tech=G.TECHS[m.technology_id];if(!tech)return send(ws,{type:'error',error:'Bilinmeyen teknoloji.'});
    const done=new Set(db.prepare('SELECT technology_id FROM research WHERE kingdom_id=?').all(mine.id).map(r=>r.technology_id));
    if(done.has(m.technology_id))return send(ws,{type:'error',error:'Bu teknoloji zaten araştırıldı.'});
    if(db.prepare('SELECT 1 FROM research_queue WHERE kingdom_id=?').get(mine.id))return send(ws,{type:'error',error:'Araştırma kuyruğun dolu.'});
    if(!tech.requires.every(id=>done.has(id)))return send(ws,{type:'error',error:'Önce gerekli teknolojileri araştırmalısın.'});
    const k=tick(mine.id);for(const r of RES)if((tech.cost[r]||0)>k[r])return send(ws,{type:'error',error:'Araştırma için yeterli kaynak yok.'});
    db.prepare('UPDATE kingdoms SET '+RES.map(r=>r+'='+r+'-'+(tech.cost[r]||0)).join(',')+' WHERE id=?').run(mine.id);
    const finish=now()+tech.time;db.prepare('INSERT INTO research_queue(kingdom_id,technology_id,started_at,finish_at) VALUES(?,?,?,?)').run(mine.id,m.technology_id,now(),finish);
    G.audit(mine.id,'research',{technology:m.technology_id,cost:tech.cost});addRoyalMessage(null,mine.id,'council','Kraliyet akademisi '+tech.name+' araştırmasına başladı.');
    return pushState(ws);
  }
  if(m.type==='attack'){
    const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id),targetId=Number(m.territory);
    if(!mine)return send(ws,{type:'error',error:'Önce krallık kur.'});
    if(limited('attack'+ws.user.id,6,30000))return send(ws,{type:'error',error:'Saldırılar arasında biraz bekle.'});
    const target=Number.isInteger(targetId)?cell(targetId):null,tr=Number.isInteger(targetId)?db.prepare('SELECT owner_id FROM territories WHERE id=?').get(targetId):null;
    if(!target||!target.land||!tr?.owner_id||tr.owner_id===mine.id)return send(ws,{type:'error',error:'Saldırı hedefi geçersiz.'});
    const enemy=tr.owner_id,rel=relationOf(mine.id,enemy);
    if(rel.status!=='war')return send(ws,{type:'error',error:'Saldırmadan önce savaş ilan etmelisin.'});
    const neighbors=target.nb.filter(id=>db.prepare('SELECT 1 FROM territories WHERE id=? AND owner_id=?').get(id,mine.id));
    if(!neighbors.length)return send(ws,{type:'error',error:'Yalnızca komşu düşman bölgelerine saldırabilirsin.'});
    const attackRows=db.prepare('SELECT territory_id t,unit,count FROM units WHERE kingdom_id=? AND territory_id IN ('+neighbors.map(()=>'?').join(',')+')').all(mine.id,...neighbors);
    const defendRows=db.prepare('SELECT territory_id t,unit,count FROM units WHERE kingdom_id=? AND territory_id=?').all(enemy,targetId);
    const power=rows=>rows.reduce((sum,r)=>sum+r.count*(G.UNITS[r.unit].atk+G.UNITS[r.unit].def)*G.UNITS[r.unit].hp/100,0);
    const totalAttack=attackRows.reduce((sum,r)=>sum+r.count,0),attacking=power(attackRows),defending=power(defendRows)+target.defense*7;
    if(!attacking)return send(ws,{type:'error',error:'Sınır bölgesinde asker yok. Önce ordu eğit.'});
    let losses;
    if(attacking<=defending)losses=Math.min(totalAttack,Math.max(1,Math.ceil(totalAttack*.3)));
    else losses=Math.min(Math.max(0,totalAttack-1),Math.max(1,Math.ceil(totalAttack*.18)));
    for(const r of attackRows){const n=Math.min(losses,r.count);if(n){db.prepare('UPDATE units SET count=count-? WHERE kingdom_id=? AND territory_id=? AND unit=?').run(n,mine.id,r.t,r.unit);losses-=n;}}
    db.prepare('DELETE FROM units WHERE count<=0').run();
    if(attacking<=defending){
      addRoyalMessage(enemy,mine.id,'war','Savunma birliklerimiz saldırınızı püskürttü. Sınırlarımızı koruyoruz.');
      pushState(ws);return send(ws,{type:'error',error:'Saldırı başarısız oldu. Birliklerin kayıp verdi.'});
    }
    db.prepare('DELETE FROM units WHERE kingdom_id=? AND territory_id=?').run(enemy,targetId);
    db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(mine.id,now(),targetId);
    addRoyalMessage(mine.id,enemy,'war',target.n+' bölgesi fethedildi. Ordularımız sınırda zafer kazandı.');
    addRoyalMessage(enemy,mine.id,'war',target.n+' bölgesini kaybettik. Kraliyet konseyi karşılık vermeyi tartışıyor.');
    G.audit(mine.id,'attack',{target:targetId,enemy,attacking,defending});
    pushState(ws);bcast({type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});
    wss.clients.forEach(c=>{if(c.kid===enemy)pushState(c);});return;
  }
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
    const id=m.territory,c=Number.isInteger(m.territory)&&cell(id);
    if(!c||!c.land)return send(ws,{type:'error',error:'Geçersiz bölge.'});
    const outcome=db.transaction(()=>{
      const mine=db.prepare('SELECT id FROM kingdoms WHERE user_id=?').get(ws.user.id);
      if(!mine)return {error:'Önce krallık kur.'};
      const t=tick(ws.kid=mine.id),tr=db.prepare('SELECT owner_id FROM territories WHERE id=?').get(id);
      if(now()-t.last_action<COOLDOWN)return {error:'Yeni sefer için biraz bekle.'};
      if(!tr)return {error:'Bölge bulunamadı.'};
      if(tr.owner_id)return {error:tr.owner_id===t.id?'Bu bölge zaten senin.':'Bu bölge başka bir krallığa ait; ona saldırmak için savaş ilan etmelisin.'};
      const neighbors=c.nb.filter(n=>cell(n)?.land&&db.prepare('SELECT 1 FROM territories WHERE id=? AND owner_id=?').get(n,t.id));
      if(!neighbors.length)return {error:'Sadece sınırındaki bölgelerde sefer yapabilirsin.'};
      for(const r of RES)if(t[r]<CONQUEST_COST[r])return {error:'Sefer için yeterli kaynak yok.'};

      // Border volunteers form a small expedition even before the first barracks.
      // Trained units stationed on adjacent owned territories add their real server-side power.
      const armyRows=db.prepare('SELECT territory_id t,unit,count FROM units WHERE kingdom_id=? AND territory_id IN ('+neighbors.map(()=>'?').join(',')+') AND count>0').all(t.id,...neighbors);
      const armyPower=armyRows.reduce((sum,row)=>sum+row.count*(G.UNITS[row.unit].atk+G.UNITS[row.unit].def)*G.UNITS[row.unit].hp/100,0);
      const armyCount=armyRows.reduce((sum,row)=>sum+row.count,0);
      const volunteers=Math.max(4,Math.min(8,Math.ceil((c.pop||400)/170)));
      const terrainBonus={mountain:18,snow:20,forest:8,desert:4,lake:10,plains:0}[c.terrain]||0;
      const attackPower=Math.round(18+volunteers*8+armyPower);
      const defensePower=Math.round(c.defense*.8+c.strategic*6+(c.pop||0)/250+terrainBonus);
      const won=attackPower>=defensePower;
      const cost=CONQUEST_COST;
      db.prepare('UPDATE kingdoms SET gold=gold-?,food=food-?,wood=wood-?,last_action=? WHERE id=?')
        .run(cost.gold,cost.food,cost.wood,now(),t.id);

      let losses=0;
      if(armyCount){
        const lossRate=won?Math.min(.20,.035+defensePower/Math.max(1,attackPower)*.14):Math.min(.55,.22+defensePower/Math.max(1,attackPower)*.2);
        const requestedLosses=Math.min(armyCount,Math.ceil(armyCount*lossRate));
        let remainingLosses=requestedLosses;
        for(const row of armyRows){
          if(!remainingLosses)break;
          const lost=Math.min(remainingLosses,row.count);
          db.prepare('UPDATE units SET count=count-? WHERE kingdom_id=? AND territory_id=? AND unit=?').run(lost,t.id,row.t,row.unit);
          remainingLosses-=lost;
        }
        losses=requestedLosses;
        db.prepare('DELETE FROM units WHERE count<=0').run();
      }

      if(won){
        db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(t.id,now(),id);
        G.audit(t.id,'expand',{territory:id,name:c.name,attackPower,defensePower,armyCount,losses});
        addRoyalMessage(null,t.id,'war',c.name+' bölgesinde sefer başarıyla tamamlandı. Yeni topraklar krallığımıza katıldı.');
      }else{
        G.audit(t.id,'battle_defeat',{territory:id,name:c.name,attackPower,defensePower,armyCount,losses});
        addRoyalMessage(null,t.id,'war',c.name+' seferi başarısız oldu. Birliklerimiz yeniden düzenleniyor.');
      }
      return {won,kingdomId:t.id,armyCount,volunteers,attackPower,defensePower,losses,neighbors};
    })();
    if(!outcome||outcome.error)return send(ws,{type:'error',error:outcome?.error||'Sefer sonucu oluşturulamadı.'});
    const battleKingdom=db.prepare('SELECT id,name,tag,color1,color2 FROM kingdoms WHERE user_id=?').get(ws.user.id);
    if(!battleKingdom)return send(ws,{type:'error',error:'Sefer komutanlığı bulunamadı.'});
    const battle={
      target:{id,name:c.name,terrain:c.terrain,pop:c.pop,strategic:c.strategic,defense:c.defense},
      attacker:{id:battleKingdom.id,name:battleKingdom.name,tag:battleKingdom.tag,color1:battleKingdom.color1,color2:battleKingdom.color2,units:outcome.armyCount+outcome.volunteers,army:outcome.armyCount,volunteers:outcome.volunteers,power:outcome.attackPower},
      defender:{name:'Bölge Muhafızları',color1:'#765344',color2:'#d5c19b',units:Math.max(4,Math.ceil(outcome.defensePower/9)),power:outcome.defensePower},
      winner:outcome.won?'attacker':'defender',captured:outcome.won,losses:outcome.losses,
      attackerRemaining:Math.max(0,outcome.armyCount-outcome.losses)+outcome.volunteers
    };
    send(ws,{type:'battle_result',battle});
    pushState(ws);
    if(outcome.won)bcast({type:'ownership',changes:[{id,owner_id:battleKingdom.id}]});
    return;
  }
}

function worldPulse(){
  worldStatus();
  const players=db.prepare('SELECT * FROM kingdoms WHERE is_ai=0').all();
  const ais=db.prepare('SELECT * FROM kingdoms WHERE is_ai=1').all();
  for(const player of players)for(const ai of ais){
    let rel=relationOf(player.id,ai.id);
    const [pa,pb]=pairIds(player.id,ai.id);
    const hasRelation=db.prepare('SELECT 1 FROM diplomacy WHERE kingdom_a=? AND kingdom_b=?').get(pa,pb);
    if(!hasRelation){setRelation(player.id,ai.id,'neutral',0);rel=relationOf(player.id,ai.id);}
    if(now()-rel.last_contact_at>120000){
      const lines={
        allied:'Dostluğumuz güçleniyor. Ortak geleceğimiz için yeni projeler hazırlıyoruz.',
        trade:'Ticaret kervanlarımızın güvenle ilerlediğini bildirmek isterim.',
        war:'Sınırlarımızdaki durum ciddiyetini koruyor. Sarayımız gelişmeleri izliyor.',
        neutral:ai.personality==='diplomatic'?'Elçilerimiz iki krallık arasında kalıcı bir dostluk kurmak istiyor.':
          ai.personality==='expansionist'?'Haritamızda yeni hedefler belirledik. Güçlü krallıklarla dengeli ilişkiler kurmak isteriz.':
          ai.personality==='industrialist'?'Akademilerimiz yeni makineler üzerinde çalışıyor. Bilgi ve ticaret paylaşımına açığız.':
          'Halkımız sınırlarımızda barış istiyor. Komşuluk ilişkilerimizi geliştirelim.'
      };
      addRoyalMessage(ai.id,player.id,'diplomacy',lines[rel.status]||lines.neutral);
      db.prepare('UPDATE diplomacy SET last_contact_at=?,updated_at=? WHERE kingdom_a=? AND kingdom_b=?').run(now(),now(),pa,pb);
      if(rel.status==='neutral'&&rel.relation>=48&&['diplomatic','industrialist'].includes(ai.personality)&&Math.random()<.10){
        const kind=ai.personality==='diplomatic'?'alliance':'trade';
        const msg=kind==='alliance'?'Krallıklarımız arasında dostluk ve karşılıklı destek anlaşması öneriyoruz.':'Üretim fazlamızı paylaşacağımız bir ticaret anlaşması öneriyoruz.';
        db.prepare("INSERT INTO diplomacy_offers(from_id,to_id,kind,status,message,created_at,expires_at) VALUES(?,?,?,'pending',?,?,?)").run(ai.id,player.id,kind,msg,now(),now()+86400000);
        addRoyalMessage(ai.id,player.id,'diplomacy',kind==='alliance'?'Majesteleri, ittifak teklifimizi değerlendirmenizi bekliyoruz.':'Majesteleri, ticaret anlaşması teklifimizi sarayınıza iletiyoruz.');
      }
    }
  }
  let changed=false;
  for(const ai of ais){
    tick(ai.id);
    if(now()-ai.ai_last_action<180000)continue;
    const frontier=new Set();
    for(const id of owned(ai.id))for(const n of cell(id).nb){
      if(cell(n).land&&!db.prepare('SELECT owner_id FROM territories WHERE id=?').get(n)?.owner_id)frontier.add(n);
    }
    const target=[...frontier].map(id=>cell(id)).sort((a,b)=>b.strategic-a.strategic)[0];
    const current=db.prepare('SELECT gold,food,wood FROM kingdoms WHERE id=?').get(ai.id);
    if(target&&current.gold>=150&&current.food>=100&&current.wood>=50){
      db.prepare('UPDATE kingdoms SET gold=gold-150,food=food-100,wood=wood-50,ai_last_action=? WHERE id=?').run(now(),ai.id);
      db.prepare('UPDATE territories SET owner_id=?,captured_at=? WHERE id=?').run(ai.id,now(),target.id);
      addRoyalMessage(ai.id,null,'world',ai.name+' sınırlarını genişleterek '+target.name+' bölgesini kontrol altına aldı.');
      changed=true;
    }else db.prepare('UPDATE kingdoms SET ai_last_action=? WHERE id=?').run(now(),ai.id);
  }
  if(changed)bcast({type:'world',kingdoms:kingdoms(),ownership:ownership(),online:online()});
  for(const ws of wss.clients)if(ws.kid)pushState(ws);
}

const stateTimer=setInterval(()=>wss.clients.forEach(ws=>ws.kid&&pushState(ws)),15000);
const worldTimer=process.env.DOMINION_TESTING!=='1'?setInterval(worldPulse,45000):null;
const heartbeatTimer=setInterval(()=>{for(const ws of wss.clients){if(ws.isAlive===false){ws.terminate();continue;}ws.isAlive=false;try{ws.ping();}catch{ws.terminate();}}},25000);
[stateTimer,worldTimer,heartbeatTimer].filter(Boolean).forEach(t=>t&&t.unref&&t.unref());
server.keepAliveTimeout=65000;server.headersTimeout=66000;server.on('error',err=>console.error('DOMINION server error:',err));
let shuttingDown=false;
function shutdown(signal){
 if(shuttingDown)return;shuttingDown=true;console.log('DOMINION shutting down:',signal);
 clearInterval(stateTimer);if(worldTimer)clearInterval(worldTimer);clearInterval(heartbeatTimer);
 for(const ws of wss.clients){try{ws.close(1001,'Server restarting');}catch{ws.terminate();}}
 const hardStop=setTimeout(()=>{for(const ws of wss.clients)ws.terminate();process.exit(0);},6000);hardStop.unref();
 if(server.listening)server.close(()=>{clearTimeout(hardStop);process.exit(0);});else{clearTimeout(hardStop);process.exit(0);}
}
process.once('SIGTERM',()=>shutdown('SIGTERM'));process.once('SIGINT',()=>shutdown('SIGINT'));
process.on('unhandledRejection',err=>console.error('Unhandled rejection:',err));
server.listen(PORT,HOST,()=>console.log('DOMINION ready. Open http://localhost:'+PORT+' (bound to '+HOST+'); health: http://localhost:'+PORT+'/health'));
module.exports={server,shutdown};
