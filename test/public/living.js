/* DOMINION Living World UI. Loaded after app.js; original map and game client remain intact. */
(function(){
'use strict';
const eras={1:'ORTA ÇAĞ',2:'İMPARATORLUK',3:'SANAYİ ÇAĞI',4:'MODERN ÇAĞ'};
const eraNames={1:'Orta Çağ',2:'İmparatorluk Çağı',3:'Sanayi Çağı',4:'Modern Çağ'};
const statusNames={neutral:'Tarafsız',allied:'Müttefik',trade:'Ticaret ortağı',war:'Savaşta'};
const personalityNames={diplomatic:'Diplomatik',industrialist:'Sanayici',expansionist:'Yayılmacı',defensive:'Savunmacı'};
const categoryNames={world:'DÜNYA HABERİ',diplomacy:'DİPLOMASİ',war:'SAVAŞ HABERİ',council:'KRALİYET KONSEYİ'};
let diplomacyData=null,royalIndex=0;
function renderRoyal(){
 if(!state)return;
 const feed=state.royalMessages||[];
 if(royalIndex>=feed.length)royalIndex=0;
 const item=feed.length?feed[royalIndex]:{speaker:'Kraliyet Konseyi',category:'council',text:'Majesteleri, krallığınızın yönetimi hazır. Elçilerden gelecek haberler burada duyurulacak.',ts:Date.now()};
 const seal=document.getElementById('royalSeal');if(!seal)return;
 document.getElementById('royalSpeaker').textContent=item.speaker||'Kraliyet Konseyi';
 document.getElementById('royalMeta').textContent=(categoryNames[item.category]||'SARAYDAN HABERLER')+(item.ts?' · '+new Date(item.ts).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}):'');
 document.getElementById('royalText').textContent=item.text||'';
 seal.textContent=item.speaker_ai?'♛':item.category==='war'?'⚔':'✉';
 document.getElementById('royalIndex').textContent=feed.length?(royalIndex+1)+'/'+feed.length:'—';
 document.getElementById('royalbar').classList.toggle('royal-war',item.category==='war');
}
document.getElementById('royalPrev').addEventListener('click',function(){const n=state&&state.royalMessages?state.royalMessages.length:0;if(n){royalIndex=Math.min(n-1,royalIndex+1);renderRoyal();}});
document.getElementById('royalNext').addEventListener('click',function(){if(royalIndex>0){royalIndex--;renderRoyal();}});
document.getElementById('royalHistory').addEventListener('click',function(){setView('news');});
const baseTop=renderTop;
renderTop=function(){baseTop();const badge=document.getElementById('eraBadge');if(badge&&state)badge.textContent=eras[state.kingdom.era||1]||eras[1];};
const baseRail=buildRail;
buildRail=function(){
 const items=[['world','map','Dünya'],['kingdom','crown','Krallık'],['army','sword','Ordu'],['dip','scales','Diplomasi'],['res','book','Teknoloji'],['council','crown','Konsey'],['news','chat','Haberler'],['rank','trophy','Sıralama'],['settings','gear','Ayarlar']];
 document.getElementById('rail').innerHTML=items.map(function(item){return '<button data-v="'+item[0]+'" class="'+(item[0]===viewName?'on':'')+'" title="'+item[2]+'">'+ic(item[1])+'<span>'+item[2]+'</span></button>';}).join('');
 document.getElementById('rail').onclick=function(e){const b=e.target.closest('button[data-v]');if(b)setView(b.dataset.v===viewName&&viewName!=='world'?'world':b.dataset.v);};
};
function closeButton(){return '<button class="ibtn" onclick="setView(\'world\')">'+ic('close')+'</button>';}
function renderDiplomacy(){
 const panel=document.getElementById('view'),others=diplomacyData&&diplomacyData.kingdoms||[],offers=diplomacyData&&diplomacyData.offers||[];
 let html='<h2><span>'+ic('scales')+' Kraliyet Diplomasisi</span>'+closeButton()+'</h2><p class="hint">Hükümdarlarla ittifak kur, ticaret yolları aç veya savaş ilan et. Kararlar krallık ilişkilerini değiştirir.</p><h3 class="subhead">Krallıklar ve hükümdarlar</h3><div class="diplomacy-grid">';
 if(!diplomacyData)html+='<p class="hint">Elçilerle bağlantı kuruluyor…</p>';
 else if(!others.length)html+='<p class="hint">Henüz başka krallık yok.</p>';
 else html+=others.map(function(k){
  let actions=k.status==='war'?'<button data-dip-action="peace" data-kingdom="'+k.id+'">Barış iste</button>':'<button data-dip-action="alliance" data-kingdom="'+k.id+'">İttifak</button><button data-dip-action="trade" data-kingdom="'+k.id+'">Ticaret</button><button class="danger" data-dip-action="war" data-kingdom="'+k.id+'">Savaş</button>';
  return '<article class="king-card"><div class="king-seal">'+(k.is_ai?'♛':'⚜')+'</div><div class="king-info"><b>'+esc(k.name)+'</b><small>'+esc(k.tag)+' · '+(eraNames[k.era]||eraNames[1])+'</small><small>'+(personalityNames[k.personality]||'Hükümdar')+' · İlişki '+k.relation+'/100</small><small>Durum: '+(statusNames[k.status]||statusNames.neutral)+'</small></div><div class="king-actions">'+actions+'</div></article>';
 }).join('');
 html+='</div><h3 class="subhead">Gelen teklifler</h3>';
 if(!offers.length)html+='<p class="hint">Bekleyen diplomatik teklif yok. Yeni teklifler bu alanda görünecek.</p>';
 else html+=offers.map(function(o){return '<article class="offer-row"><div><b>'+esc(o.from_name)+'</b><p>'+esc(o.message)+'</p><small>'+(o.kind==='alliance'?'İttifak teklifi':'Ticaret teklifi')+'</small></div><div><button data-offer-action="accept" data-offer="'+o.id+'">Kabul et</button><button data-offer-action="reject" data-offer="'+o.id+'">Reddet</button></div></article>';}).join('');
 panel.innerHTML=html;
 panel.querySelectorAll('[data-dip-action]').forEach(function(b){b.onclick=function(){send({type:'diplomacy_action',action:b.dataset.dipAction,kingdom_id:Number(b.dataset.kingdom)});};});
 panel.querySelectorAll('[data-offer-action]').forEach(function(b){b.onclick=function(){send({type:'diplomacy_action',action:b.dataset.offerAction,offer_id:Number(b.dataset.offer)});};});
}
function costText(cost){return Object.keys(cost||{}).filter(function(k){return cost[k];}).map(function(k){return fmt(cost[k])+' '+(RN[k]||k).toLowerCase();}).join(' · ');}
function renderResearch(){
 const panel=document.getElementById('view'),techs=defs&&defs.technologies||{},done=new Set((state.research||[]).map(function(x){return x.technology_id;})),q=state.researchQ;
 let html='<h2><span>'+ic('book')+' Teknoloji ve Medeniyet</span>'+closeButton()+'</h2><div class="era-banner">MEVCUT ÇAĞ · '+(eraNames[state.kingdom.era||1]||eraNames[1]).toUpperCase()+'</div><p class="hint">Araştırmalar üretimini güçlendirir ve krallığını Orta Çağ’dan modern döneme taşır. Aynı anda bir araştırma yürütülebilir.</p>';
 if(q)html+='<div class="research-current"><b>Devam eden araştırma: '+esc(techs[q.technology_id]?techs[q.technology_id].name:q.technology_id)+'</b><span class="cd" data-fin="'+q.finish_at+'"></span></div>';
 html+='<div class="tech-grid">';
 Object.keys(techs).forEach(function(id){
  const t=techs[id],finished=done.has(id),running=q&&q.technology_id===id,ready=t.requires.every(function(req){return done.has(req);}),requirements=t.requires.length?t.requires.map(function(req){return techs[req]?techs[req].name:req;}).join(', '):'Yok';
  const label=finished?'Tamamlandı':running?'Araştırılıyor':!ready?'Ön koşul gerekli':q?'Kuyruk dolu':'Araştırmayı başlat';
  html+='<article class="tech-card '+(finished?'complete':'')+'"><div class="tech-era">ÇAĞ '+t.era+'</div><h3>'+esc(t.name)+'</h3><p>'+esc(t.description)+'</p><div class="tech-effect">'+esc(t.effect)+'</div><small>Ön koşul: '+esc(requirements)+'</small><small>Maliyet: '+costText(t.cost)+'</small><button data-research="'+id+'" '+(finished||running||!ready||q?'disabled':'')+'>'+label+'</button></article>';
 });
 html+='</div>';panel.innerHTML=html;
 panel.querySelectorAll('[data-research]').forEach(function(b){b.onclick=function(){send({type:'research',technology_id:b.dataset.research});};});
}
function renderNews(){
 const panel=document.getElementById('view'),feed=state.royalMessages||[];
 let html='<h2><span>'+ic('chat')+' Dünya Haberleri ve Kraliyet Yazışmaları</span>'+closeButton()+'</h2><p class="hint">Elçilerden, hükümdarlardan ve kraliyet konseyinden gelen son gelişmeler.</p><div class="news-list">';
 if(!feed.length)html+='<p class="hint">Henüz haber yok.</p>';
 else feed.forEach(function(m){html+='<article class="news-item"><span class="news-kind">'+(categoryNames[m.category]||'HABER')+'</span><div><b>'+esc(m.speaker||'Kraliyet Konseyi')+'</b><p>'+esc(m.text)+'</p><small>'+new Date(m.ts).toLocaleString('tr-TR')+'</small></div></article>';});
 panel.innerHTML=html+'</div>';
}
function renderCouncil(){
 const panel=document.getElementById('view'),population=(state.territories||[]).reduce(function(sum,id){return sum+(cells[id]?cells[id].pop:0);},0),deficit=RES.filter(function(r){return state.perHour[r]<0;}),tax=state.kingdom.tax_rate===undefined?10:state.kingdom.tax_rate,happiness=state.kingdom.happiness===undefined?75:state.kingdom.happiness;
 let html='<h2><span>'+ic('crown')+' Kraliyet Konseyi</span>'+closeButton()+'</h2><div class="cards"><div class="stat"><small>Halk nüfusu</small><b>'+fmt(population)+'</b></div><div class="stat"><small>Halk memnuniyeti</small><b>'+happiness+'%</b></div><div class="stat"><small>Vergi oranı</small><b>'+tax+'%</b></div><div class="stat"><small>Çağ</small><b>'+(eraNames[state.kingdom.era||1]||eraNames[1])+'</b></div></div>'+
 '<article class="advisor-note"><b>Baş danışmanın raporu</b><p>'+(deficit.length?'Dikkat: '+deficit.map(function(r){return RN[r];}).join(', ')+' kaynaklarında saatlik açık var. Üretim binalarını geliştirmeni öneriyorum.':'Krallığının kaynak dengesi olumlu. Teknoloji ve diplomasi yatırımlarını sürdürebilirsin.')+'</p></article>'+
 '<h3 class="subhead">Vergi ve halk politikası</h3><div class="tax-control"><label for="taxRate">Vergi oranı</label><select id="taxRate">'+[0,5,10,15,20,25,30].map(function(n){return '<option value="'+n+'" '+(n===tax?'selected':'')+'>'+n+'%</option>';}).join('')+'</select><button id="saveTax">Vergiyi uygula</button><small>Vergi arttıkça altın geliri artar; yüksek oran halk memnuniyetini düşürür.</small></div>'+
 '<h3 class="subhead">Son saray konuşmaları</h3><div class="news-list">';
 (state.royalMessages||[]).slice(0,8).forEach(function(m){html+='<article class="news-item"><span class="news-kind">'+(categoryNames[m.category]||'HABER')+'</span><div><b>'+esc(m.speaker||'Kraliyet Konseyi')+'</b><p>'+esc(m.text)+'</p></div></article>';});
 panel.innerHTML=html+'</div>';
 const save=document.getElementById('saveTax');if(save)save.onclick=function(){send({type:'set_tax',rate:Number(document.getElementById('taxRate').value)});};
}
const baseRenderView=renderView;
renderView=function(){
 if(!state)return;
 if(viewName==='dip')return renderDiplomacy();
 if(viewName==='res')return renderResearch();
 if(viewName==='news')return renderNews();
 if(viewName==='council')return renderCouncil();
 return baseRenderView();
};
const baseSetView=setView;
setView=function(view){
 baseSetView(view);
 if(view==='dip'){diplomacyData=null;send({type:'diplomacy_state'});}
 if(state&&['dip','res','news','council'].includes(view))renderView();
};
window.setView=setView;
const baseRenderSel=renderSel;
renderSel=function(){
 baseRenderSel();
 if(!state||selected===null)return;
 const targetOwner=owner[selected],panel=document.getElementById('sel');
 if(!targetOwner||targetOwner===state.kingdom.id)return;
 const action=panel.querySelector('.act');if(!action)return;
 const relationship=(diplomacyData&&diplomacyData.kingdoms||[]).find(function(k){return k.id===targetOwner;});
 if(relationship&&relationship.status==='war'){
  action.innerHTML='<button class="primary" id="livingAttack">⚔ Saldırı düzenle</button><p class="hint">Savaş hâlindesiniz. Komşu bölgedeki birliklerin savaşa katılır.</p>';
  document.getElementById('livingAttack').onclick=function(){send({type:'attack',territory:selected});};
 }else{
  action.innerHTML='<button id="livingWar">Savaş ilan et</button><p class="hint">Düşman toprağına saldırmak için önce savaş ilan etmelisin.</p>';
  document.getElementById('livingWar').onclick=function(){send({type:'diplomacy_action',action:'war',kingdom_id:targetOwner});};
 }
};
const baseOnMsg=onMsg;
onMsg=function(message){
 baseOnMsg(message);
 if(message.type==='diplomacy_state'){
  diplomacyData=message;
  if(viewName==='dip')renderDiplomacy();
  if(selected!==null)renderSel();
 }
 if(message.type==='state'&&state){
  renderRoyal();
  if(['dip','res','news','council'].includes(viewName))renderView();
 }
 if(message.type==='world'&&selected!==null)renderSel();
};
window.DOMINION_LIVING_WORLD=true;
if(state){renderTop();buildRail();renderRoyal();}
boot();
})();