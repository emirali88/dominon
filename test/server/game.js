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
const TECHS={
  agriculture:{name:'Gelişmiş Tarım',era:1,requires:[],cost:{gold:180,food:80,wood:60},time:60000,effect:'+%20 yiyecek üretimi',description:'Sulama, ürün rotasyonu ve daha verimli tarım yöntemleri.'},
  masonry:{name:'Taş Ustalığı',era:1,requires:[],cost:{gold:160,wood:80,stone:100},time:65000,effect:'Savunma yapıları daha verimli',description:'Kale, sur ve şehir altyapısı için gelişmiş taş işçiliği.'},
  metallurgy:{name:'İleri Metalurji',era:1,requires:[],cost:{gold:220,wood:60,iron:80},time:75000,effect:'+%20 demir üretimi',description:'Daha verimli fırınlar ve dayanıklı metal alaşımları.'},
  commerce:{name:'Kraliyet Ticareti',era:1,requires:[],cost:{gold:250,food:80,wood:80},time:70000,effect:'+%15 altın geliri',description:'Pazarlar, ölçü standartları ve güvenli ticaret yolları.'},
  engineering:{name:'Mühendislik',era:2,requires:['masonry','metallurgy'],cost:{gold:420,wood:180,stone:180,iron:100},time:110000,effect:'İmparatorluk Çağı açılır',description:'Köprüler, makineler ve büyük ölçekli altyapı.'},
  steam:{name:'Buhar Gücü',era:3,requires:['engineering'],cost:{gold:650,wood:220,stone:160,iron:260},time:145000,effect:'+%10 tüm üretim',description:'Buhar makineleriyle üretim ve ulaşımda yeni dönem.'},
  railways:{name:'Demiryolları',era:3,requires:['steam'],cost:{gold:900,wood:260,stone:240,iron:360},time:180000,effect:'+%15 tüm üretim',description:'Şehirleri ve sanayi merkezlerini demiryollarıyla bağla.'},
  electricity:{name:'Elektrik',era:4,requires:['railways'],cost:{gold:1400,wood:200,stone:250,iron:500},time:220000,effect:'+%20 altın ve yiyecek üretimi',description:'Şehir aydınlatması, elektrikli makineler ve modern altyapı.'},
  telegraph:{name:'Telgraf ve Haberleşme',era:4,requires:['electricity'],cost:{gold:1700,wood:280,stone:180,iron:420},time:240000,effect:'Modernleşme Çağı ve diplomasi avantajı',description:'Krallıklar arası hızlı haberleşme ağları.'}
};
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
    for(const q of db.prepare('SELECT * FROM research_queue WHERE kingdom_id=? AND finish_at<=?').all(kid,t)){
      const tech=TECHS[q.technology_id];
      if(tech){
        db.prepare('INSERT OR IGNORE INTO research VALUES(?,?,?)').run(kid,q.technology_id,t);
        db.prepare('UPDATE kingdoms SET era=MAX(era,?) WHERE id=?').run(tech.era,kid);
        db.prepare('INSERT INTO royal_messages(from_kingdom_id,to_kingdom_id,category,text,ts) VALUES(NULL,?,?,?,?)').run(kid,'council',tech.name+' araştırması tamamlandı. Yeni bilgiler krallığımıza kazandırıldı.',t);
      }
      db.prepare('DELETE FROM research_queue WHERE kingdom_id=?').run(kid);}
  })();}
const snapshot=kid=>({
  buildings:levels(kid),
  buildQ:db.prepare('SELECT id,territory_id t,type,to_level "to",finish_at fin FROM build_queue WHERE kingdom_id=? ORDER BY finish_at').all(kid),
  recruitQ:db.prepare('SELECT id,territory_id t,unit,count,finish_at fin FROM recruit_queue WHERE kingdom_id=? ORDER BY finish_at').all(kid),
  units:db.prepare('SELECT territory_id t,unit,count FROM units WHERE kingdom_id=? AND count>0').all(kid),
  research:db.prepare('SELECT technology_id,completed_at FROM research WHERE kingdom_id=? ORDER BY completed_at').all(kid),
  researchQ:db.prepare('SELECT technology_id,started_at,finish_at FROM research_queue WHERE kingdom_id=?').get(kid),upkeep:upkeep(kid)});
const audit=(kid,action,detail)=>db.prepare('INSERT INTO audit(ts,kingdom_id,action,detail) VALUES(?,?,?,?)').run(Date.now(),kid,action,JSON.stringify(detail));
module.exports={BUILDINGS,UNITS,TECHS,RES,costAt,buildMs,levels,buildingProd,capBonus,upkeep,wallBonus,processQueues,snapshot,audit,SPEED};
