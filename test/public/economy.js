/* DOMINION Economy UI — treasury, production and farming overview. */
(function(){
'use strict';
const lastStock=Object.create(null);
const n=value=>fmt(Math.max(0,Number(value)||0));
const signed=value=>(Number(value)>=0?'+':'−')+fmt(Math.abs(Number(value)||0));
const shortNames={gold:'ALTIN',food:'YİYECEK',wood:'ODUN',stone:'TAŞ',iron:'DEMİR'};
const resourceNotes={gold:'Vergi, pazarlar ve ticaret',food:'Çiftlikler ve verimli bölgeler',wood:'Ormanlar ve kereste atölyeleri',stone:'Dağlar ve taş ocakları',iron:'Dağlar ve demir madenleri'};

function renderEconomyBar(){
 const root=document.getElementById('res');
 if(!root||!state)return;
 root.classList.add('economy-resourcebar');
 root.setAttribute('role','button');root.setAttribute('tabindex','0');
 root.setAttribute('aria-label','Ekonomi panelini aç');root.title='Ekonomi panelini aç';
 root.innerHTML=RES.map(function(key){
  const stock=Math.max(0,Number(state.res[key])||0),rate=Number(state.perHour[key])||0,old=lastStock[key];
  const change=old===undefined?'':stock>old?'stock-up':stock<old?'stock-down':'';
  lastStock[key]=stock;
  const pct=Math.max(0,Math.min(100,stock/(Number(state.cap)||5000)*100));
  return '<div class="economy-chip '+(key==='gold'?'economy-chip-gold ':'')+change+'" title="'+RN[key]+' · '+signed(rate)+'/saat">'+
   '<span class="economy-chip-icon">'+ic(key)+'</span><span class="economy-chip-copy"><small>'+shortNames[key]+'</small><b>'+fmt(stock)+'</b><em class="'+(rate>=0?'up':'dn')+'">'+signed(rate)+'/sa</em></span>'+
   '<i class="economy-chip-fill" style="width:'+pct+'%"></i></div>';
 }).join('');
 root.onclick=function(){if(typeof window.setView==='function')window.setView('economy');};
 root.onkeydown=function(event){if(event.key==='Enter'||event.key===' '){event.preventDefault();if(typeof window.setView==='function')window.setView('economy');}};
}

function renderEconomy(){
 const panel=document.getElementById('view');if(!panel||!state)return;
 const s=state,inc=s.income||{base:{},build:{},upkeep:{}},base=inc.base||{},build=inc.build||{},upkeep=inc.upkeep||{};
 const territories=s.territories||[],buildings=s.buildings||[];
 const population=territories.reduce(function(sum,id){return sum+(cells[id]?Number(cells[id].pop)||0:0);},0);
 const farms=buildings.filter(function(b){return b.type==='farm';});
 const farmLevels=farms.reduce(function(sum,b){return sum+(Number(b.level)||0);},0);
 const farmSites=new Set(farms.map(function(b){return b.t;})).size;
 const farmerCapacity=farmLevels*20,farmers=Math.min(population,farmerCapacity);
 const markets=buildings.filter(function(b){return b.type==='market';});
 const marketLevels=markets.reduce(function(sum,b){return sum+(Number(b.level)||0);},0);
 const marketSites=new Set(markets.map(function(b){return b.t;})).size;
 const foodRate=Number(build.food)||0,marketGold=Number(build.gold)||0;
 const fullness=Math.max(0,Math.min(100,(Number(s.res.gold)||0)/(Number(s.cap)||5000)*100));
 const goldRate=Number(s.perHour.gold)||0;
 let html='<h2><span>'+ic('gold')+' Ekonomi ve Hazine</span><button class="ibtn" id="economyClose">'+ic('close')+'</button></h2>';
 html+='<section class="economy-hero"><div class="economy-coin"><span>₳</span><i></i></div>'+
  '<div class="economy-hero-main"><small>KRALLIK HAZİNESİ</small><strong>'+n(s.res.gold)+' <em>ALTIN</em></strong><span class="economy-net '+(goldRate>=0?'positive':'negative')+'">'+signed(goldRate)+' altın / saat</span></div>'+
  '<div class="economy-vault"><div><span>Hazine doluluğu</span><b>'+Math.round(fullness)+'%</b></div><div class="economy-vault-track"><i style="width:'+fullness+'%"></i></div><small>Kapasite: '+n(s.cap)+' altın</small></div></section>';
 html+='<div class="economy-resource-grid">';
 RES.forEach(function(key){
  const stock=Number(s.res[key])||0,net=Number(s.perHour[key])||0,pct=Math.max(0,Math.min(100,stock/(Number(s.cap)||5000)*100));
  html+='<article class="economy-resource-card resource-'+key+'"><div class="eco-resource-title">'+ic(key)+'<span>'+RN[key]+'</span></div><strong>'+n(stock)+'</strong>'+
   '<small class="eco-resource-note">'+resourceNotes[key]+'</small><div class="eco-stock-track"><i style="width:'+pct+'%"></i></div>'+
   '<div class="eco-resource-foot"><b class="'+(net>=0?'up':'dn')+'">'+signed(net)+'/sa</b><span>'+Math.round(pct)+'% depo</span></div></article>';
 });
 html+='</div><section class="economy-section"><div class="economy-section-head"><div><small>GELİR VE GİDER</small><h3>Kaynak akışı</h3></div><span class="economy-live">● CANLI</span></div><div class="economy-flow-list">';
 RES.forEach(function(key){
  const fromLand=Number(base[key])||0,fromBuildings=Number(build[key])||0,maintenance=Number(upkeep[key])||0,net=Number(s.perHour[key])||0;
  html+='<article class="economy-flow-row"><div class="eco-flow-name">'+ic(key)+'<b>'+RN[key]+'</b></div><div class="eco-flow-values">'+
   '<span><small>Bölgeler</small><b>+'+n(fromLand)+'</b></span><span><small>Binalar</small><b>+'+n(fromBuildings)+'</b></span>'+
   '<span><small>Bakım</small><b class="'+(maintenance?'dn':'')+'">'+(maintenance?'−'+n(maintenance):'—')+'</b></span>'+
   '<span class="eco-flow-net"><small>Net / saat</small><b class="'+(net>=0?'up':'dn')+'">'+signed(net)+'</b></span></div></article>';
 });
 html+='</div><p class="economy-footnote">Net değer; vergi, mevsim, hava durumu, ticaret ve asker bakımını birlikte yansıtır.</p></section>';
 const workforcePct=farmerCapacity?Math.round(farmers/farmerCapacity*100):0;
 html+='<section class="economy-section farm-economy"><div class="economy-section-head"><div><small>TARIM VE HALK</small><h3>Çiftçiler ve üretim</h3></div><span class="farm-weather">🌾 '+(s.worldStatus&&s.worldStatus.season?esc(s.worldStatus.season.name):'')+'</span></div>'+
  '<div class="farm-economy-grid"><div class="farm-visual"><div class="farm-sun"></div><div class="farm-hill hill-back"></div><div class="farm-hill hill-front"></div><div class="farm-crop crop-one">🌾</div><div class="farm-crop crop-two">🌿</div><div class="farm-crop crop-three">🌾</div><div class="farm-barn">⌂</div></div>'+
  '<div class="farm-stats"><div class="farm-stat-main"><small>ÇİFTÇİ İŞ GÜCÜ KAPASİTESİ</small><strong>'+n(farmers)+' <em>kişi</em></strong><p>'+n(farmLevels)+' çiftlik seviyesi · '+n(farmSites)+' tarım bölgesi</p></div>'+
  '<div class="farm-capacity"><div><span>İş gücü doluluğu</span><b>'+workforcePct+'%</b></div><div class="farm-track"><i style="width:'+workforcePct+'%"></i></div><small>Her çiftlik seviyesi 20 kişilik iş gücü kapasitesi sağlar. Toplam nüfus: '+n(population)+'</small></div>'+
  '<div class="farm-output"><span>Çiftliklerden yiyecek</span><b class="positive">+'+n(foodRate)+'/saat</b></div></div></div></section>';
 html+='<section class="economy-business-grid"><article class="economy-business-card market-card"><span class="business-emoji">🏪</span><div><small>TİCARET</small><b>Pazarlar</b><strong>'+n(marketLevels)+' seviye</strong><p>'+n(marketSites)+' bölgede · +'+n(marketGold)+' altın/saat bina üretimi</p></div></article>'+
  '<article class="economy-business-card"><span class="business-emoji">🏘️</span><div><small>YERLEŞİM</small><b>Halkın</b><strong>'+n(population)+' kişi</strong><p>'+territories.length+' yönetilen bölge · vergi oranı %'+(s.kingdom.tax_rate===undefined?10:s.kingdom.tax_rate)+'</p></div></article></section>'+
  '<div class="economy-actions"><button data-economy-view="cities">Şehirleri yönet</button><button data-economy-view="council">Vergi ayarları</button><button data-economy-view="res">Teknoloji araştır</button></div>';
 panel.innerHTML=html;
 document.getElementById('economyClose').onclick=function(){window.setView('world');};
 panel.querySelectorAll('[data-economy-view]').forEach(function(button){button.onclick=function(){window.setView(button.dataset.economyView);};});
}

const originalTop=renderTop;
renderTop=function(){originalTop();renderEconomyBar();};
window.DOMINION_ECONOMY_RENDER=renderEconomy;
window.DOMINION_ECONOMY_ACTIVE=true;
renderEconomyBar();
})();