(function(){
'use strict';
const root=document.getElementById('presentation'),slot=document.getElementById('presentationSlide'),count=document.getElementById('presentationCount');
if(!root||!slot)return;
let index=0,active=false;
const safe=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function slides(){
 const s=state||{},k=s.kingdom||{},w=s.worldStatus||{},q=s.quests||[],a=s.achievements||[],cast=window.DOMINION_WORLD_CAST?window.DOMINION_WORLD_CAST():[];
 const pop=(s.territories||[]).reduce((n,id)=>n+(cells[id]?cells[id].pop:0),0),unlocked=a.filter(x=>x.unlocked).length,done=q.filter(x=>x.progress>=x.goal).length;
 const metrics=(items)=>'<div class="presentation-metrics">'+items.map(x=>'<div class="presentation-metric"><b>'+x[0]+'</b><small>'+x[1]+'</small></div>').join('')+'</div>';
 return [
 '<div class="eyebrow">OKUL FUARI · STRATEJİ VE DÜNYA SİMÜLASYONU</div><h1>DOMINION</h1><h2>Krallığını kur. Dünyanın geleceğini şekillendir.</h2><p>Ekonomi, diplomasi, teknoloji, şehir yönetimi ve değişen dünya koşullarını bir araya getiren çevrim içi strateji projesi.</p>'+metrics([['1','Oyuncu krallığı'],['4','Yapay zekâ hükümdarı'],['4','Mevsim'],['∞','Stratejik olasılık']]),
 '<div class="eyebrow">CANLI DÜNYA</div><h2>Dünya her an değişiyor.</h2><p>'+(w.season?safe(w.season.name)+' mevsimindeyiz. ':'')+(w.weather?safe(w.weather.name)+' yaşanıyor. ':'')+(w.event?safe(w.event.description):'Dünya olayları her krallığı etkiler.')+'</p>'+metrics([[w.season?safe(w.season.icon)+' '+safe(w.season.name):'—','Mevsim'],[w.weather?safe(w.weather.icon)+' '+safe(w.weather.name):'—','Hava'],[w.event?safe(w.event.icon)+' '+safe(w.event.name):'—','Dünya olayı']]),
 '<div class="eyebrow">KRALLIK YÖNETİMİ</div><h2>'+safe(k.name||'Yeni bir krallık kur')+'</h2><p>'+safe(k.motto||'Her krallığın hikâyesi bir kararla başlar.')+'</p>'+metrics([[(s.territories||[]).length,'Kontrol edilen bölge'],[pop.toLocaleString('tr-TR'),'Nüfus'],[(s.buildings||[]).length,'Bina kaydı'],[safe(({1:'Orta Çağ',2:'İmparatorluk',3:'Sanayi',4:'Modern'}[k.era||1])),'Teknoloji çağı']]),
 '<div class="eyebrow">YAPAY ZEKÂ HÜKÜMDARLAR</div><h2>Dünyada yalnız değilsin.</h2><p>Farklı kişilikteki krallıklar büyür ve diplomatik ilişkiler geliştirir.</p><div class="presentation-cast">'+cast.map(x=>'<article>'+(window.DOMINION_RULER_PORTRAIT?window.DOMINION_RULER_PORTRAIT(x):'')+'<div><b>'+safe(x.name)+'</b><small>'+safe(x.ruler_name||'Hükümdar')+' · '+safe(x.personality||'')+'</small></div></article>').join('')+'</div>',
 '<div class="eyebrow">GELİŞİM VE ÖĞRENME</div><h2>Her karar geleceği değiştirir.</h2><div class="presentation-list"><article><b>Şehirler</b><p>Yerleşimler nüfus ve binalarla gelişir.</p></article><article><b>Ekonomi</b><p>Kaynak üretimi, depolama ve vergiler.</p></article><article><b>Teknoloji</b><p>Araştırmalar yeni çağlara geçişi açar.</p></article><article><b>Diplomasi</b><p>İttifak, ticaret ve ilişkiler.</p></article><article><b>Görevler</b><p>Hedefler, ödüller ve başarımlar.</p></article><article><b>Kronoloji</b><p>Krallığın önemli kararları kaydedilir.</p></article></div>',
 '<div class="eyebrow">TEŞEKKÜRLER</div><h2>Bir dünya, binlerce olasılık.</h2><p>'+safe(k.name||'DOMINION dünyası')+' için '+done+' günlük görev hedefe ulaşmış ve '+unlocked+' başarım açılmış durumda. Şimdi haritayı inceleyebilir ve canlı dünyayı deneyebilirsin.</p>'+metrics([[done+'/'+q.length,'Görev hedefi'],[unlocked+'/'+a.length,'Açılan başarım'],[(s.chronicle||[]).length,'Kronoloji kaydı']])
 ];
}
function draw(){const all=slides();index=Math.max(0,Math.min(all.length-1,index));slot.innerHTML=all[index];count.textContent=(index+1)+' / '+all.length;document.getElementById('presentationPrev').disabled=index===0;document.getElementById('presentationNext').disabled=index===all.length-1;}
function open(){if(!state)return;active=true;index=0;root.classList.remove('hidden');root.setAttribute('aria-hidden','false');draw();if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});}
function close(){active=false;root.classList.add('hidden');root.setAttribute('aria-hidden','true');if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});}
document.getElementById('presentationBtn').addEventListener('click',open);
document.getElementById('presentationExit').addEventListener('click',close);
document.getElementById('presentationPrev').addEventListener('click',()=>{index--;draw();});
document.getElementById('presentationNext').addEventListener('click',()=>{index++;draw();});
document.addEventListener('keydown',e=>{if(!active)return;if(e.key==='Escape'){close();return;}if(e.key==='ArrowRight'){index++;draw();}if(e.key==='ArrowLeft'){index--;draw();}});
window.DOMINION_PRESENTATION={open,close,refresh:draw};
})();