// Game rules: buildings, units, queues. All values server-side only.
const db=require('./db');
const SPEED=Number(process.env.DOMINION_SPEED)||1; // >1 makes builds/training faster (used by tests)
const BUILDINGS={
  farm:{name:'Çiftlik',cost:{wood:60,stone:20},base:30,max:10,prod:{food:40},desc:'+40 yiyecek/sa × seviye'},
  lumber:{name:'Kereste Atölyesi',cost:{wood:40,stone:30},base:30,max:10,prod:{wood:40},desc:'+40 odun/sa × seviye'},
  quarry:{name:'Taş Ocağı',cost:{wood:60,gold:40},base:35,max:10,prod:{stone:30},desc:'+30 taş/sa × seviye'},
  mine:{name:'Demir Madeni',cost:{wood:80,stone:60,gold:60},base:45,max:10,prod:{iron:25},desc:'+25 demir/sa × seviye'},
  market:{name:'Pazar',cost:{wood:80,stone:60,gold:100},base:45,max:10,prod:{gold:50},desc:'+50 altın/sa × seviye'},
  warehouse:{name:'Depo',cost:{wood:120,stone:80},base:40,max:10,cap:2000,desc:'+2000 depolama × seviye'},
  barracks:{name:'Kışla',cost:{wood:150,stone:100,gold:100},base:60,max:5,desc:'Mızrakçı/Kılıççı eğitimi'},
  archery:{name:'Okçuluk Alanı',cost:{wood:150,stone:60,gold:100},base:60,max:5,desc:'Okçu eğitimi'},
  stable:{name:'Ahır',cost:{wood:200,stone:80,gold:150},base:75,max:5,desc:'Süvari eğitimi'},
  wall:{name:'Sur',cost:{stone:250,gold:100},base:60,max:5,def:0.25,desc:'+%25 savunma × seviye'}};
const UNITS={
  spearman:{name:'Mızrakçı',req:['barracks',1],cost:{gold:20,food:30,wood:10},time:8,hp:100,atk:8,def:10,upkeep:{gold:0.5,food:1}},
  swordsman:{name:'Kılıççı',req:['barracks',2],cost:{gold:40,food:30,iron:20},time:12,hp:120,atk:14,def:12,upkeep:{gold:1,food:1}},
  archer:{name:'Okçu',req:['archery',1],cost:{gold:30,food:25,wood:25},time:10,hp:70,atk:12,def:4,upkeep:{gold:0.8,food:1}},
  cavalry:{name:'Süvari',req:['stable',1],cost:{gold:80,food:60,iron:30},time:20,hp:160,atk:18,def:10,upkeep:{gold:2,food:2}}};
const RES=['gold','food','wood','stone','iron'];
const costAt=(def,level)=>Object.fromEntries(Object.entries(def.cost).map(([r,v])=>[r,Math.ceil(v*Math.pow(1.6,level))]));
const buildMs=(def,level)=>Math.ceil(def.base*Math.pow(1.5,level)*1000/SPEED);
const levels=kid=>db.prepare('SELECT b.territory_id t,b.type,b.level FROM buildings b JOIN territories x ON x.id=b.territory_id WHERE x.owner_id=?').all(kid);
function buildingProd(kid){const p=Object.fromEntries(RES.map(r=>[r,0]));
  for(const b of levels(kid)){const d=BUILDINGS[b.type];if(d.prod)for(const r in d.prod)p[r]+=d.prod[r]*b.level;}return p;}
const capBonus=kid=>levels(kid).reduce((s,b)=>s+(BUILDINGS[b.type].cap||0)*b.level,0);
function upkeep(kid){const u={gold:0,food:0};
  for(const r of db.prepare('SELECT unit,SUM(count) n FROM units WHERE kingdom_id=? GROUP BY unit').all(kid)){const d=UNITS[r.unit];u.gold+=d.upkeep.gold*r.n;u.food+=d.upkeep.food*r.n;}
  for(const r of db.prepare('SELECT unit,SUM(count) n FROM recruit_queue WHERE kingdom_id=? GROUP BY unit').all(kid)){const d=UNITS[r.unit];u.gold+=d.upkeep.gold*r.n;u.food+=d.upkeep.food*r.n;}
  return u;}
const wallBonus=(tid)=>{const w=db.prepare("SELECT level FROM buildings WHERE territory_id=? AND type='wall'").get(tid);return 1+(w?w.level*BUILDINGS.wall.def:0);};
function processQueues(kid){const t=Date.now();
  db.transaction(()=>{
    for(const q of db.prepare('SELECT * FROM build_queue WHERE kingdom_id=? AND finish_at<=?').all(kid,t)){
      const own=db.prepare('SELECT 1 FROM territories WHERE id=? AND owner_id=?').get(q.territory_id,kid);
      if(own)db.prepare('INSERT INTO buildings VALUES(?,?,?) ON CONFLICT(territory_id,type) DO UPDATE SET level=excluded.level').run(q.territory_id,q.type,q.to_level);
      db.prepare('DELETE FROM build_queue WHERE id=?').run(q.id);}
    for(const q of db.prepare('SELECT * FROM recruit_queue WHERE kingdom_id=? AND finish_at<=?').all(kid,t)){
      db.prepare('INSERT INTO units VALUES(?,?,?,?) ON CONFLICT(kingdom_id,territory_id,unit) DO UPDATE SET count=count+excluded.count').run(kid,q.territory_id,q.unit,q.count);
      db.prepare('DELETE FROM recruit_queue WHERE id=?').run(q.id);}
  })();}
const snapshot=kid=>({
  buildings:levels(kid),
  buildQ:db.prepare('SELECT id,territory_id t,type,to_level "to",finish_at fin FROM build_queue WHERE kingdom_id=? ORDER BY finish_at').all(kid),
  recruitQ:db.prepare('SELECT id,territory_id t,unit,count,finish_at fin FROM recruit_queue WHERE kingdom_id=? ORDER BY finish_at').all(kid),
  units:db.prepare('SELECT territory_id t,unit,count FROM units WHERE kingdom_id=? AND count>0').all(kid),upkeep:upkeep(kid)});
const audit=(kid,action,detail)=>db.prepare('INSERT INTO audit(ts,kingdom_id,action,detail) VALUES(?,?,?,?)').run(Date.now(),kid,action,JSON.stringify(detail));
module.exports={BUILDINGS,UNITS,RES,costAt,buildMs,levels,buildingProd,capBonus,upkeep,wallBonus,processQueues,snapshot,audit,SPEED};
