// DOMINION — first-person frontier combat, built with local Three.js.
import * as THREE from '/vendor/three.module.js';

let renderer=null,scene=null,camera=null,frame=0,startedAt=0,activeBattle=null,onComplete=null,finished=false;
let fighters=[],particles=[],resizeHandler=null,pointerDownHandler=null,pointerMoveHandler=null,pointerUpHandler=null,keyHandler=null;
let dragging=false,lastPointerX=0,lastPointerY=0,lookYaw=-Math.PI/2,lookPitch=-0.035,playerSwingAt=-100,terrainType='plains';
const $=id=>document.getElementById(id);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mat=(color,roughness=.78,metalness=.04)=>new THREE.MeshStandardMaterial({color,roughness,metalness,flatShading:false});
function add(parent,geometry,material,x=0,y=0,z=0){
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function groundHeight(x,z){
 const base=Math.sin(x*.075)*.28+Math.cos(z*.12)*.24+Math.sin((x+z)*.055)*.18;
 if(terrainType==='mountain')return base+Math.sin(x*.11)*.45*Math.max(0,1-Math.abs(z)/34);
 if(terrainType==='forest')return base+Math.sin(x*.16+z*.09)*.18;
 if(terrainType==='desert')return base+Math.sin(z*.105+x*.025)*.62;
 if(terrainType==='snow')return base*.7+Math.sin(x*.09)*.28;
 return base*.62;
}
function terrainPalette(type){
 const palettes={
  plains:{sky:0x91a8ae,fog:0x9eaaa5,grass:0x607a42,light:0x8b9662,earth:0x9d8a65},
  forest:{sky:0x718b83,fog:0x718077,grass:0x314d35,light:0x526d42,earth:0x554a38},
  mountain:{sky:0x84949a,fog:0x8c999b,grass:0x555e4d,light:0x777c70,earth:0x77736b},
  desert:{sky:0xc9a77a,fog:0xb99b75,grass:0xb88a4c,light:0xd5b36f,earth:0x987047},
  snow:{sky:0xb9cbd3,fog:0xaebfc6,grass:0x84969a,light:0xcbd7d9,earth:0x68777c}
 };
 return palettes[type]||palettes.plains;
}
function makePine(x,z,scale=1,snowy=false){
 const trunk=mat(snowy?0x554b42:0x4b392b),leaf1=mat(snowy?0x45626a:0x254b36),leaf2=mat(snowy?0x6d8588:0x315d3d);
 add(scene,new THREE.CylinderGeometry(.12*scale,.19*scale,1.25*scale,8),trunk,x,.62*scale+groundHeight(x,z),z);
 for(let i=0;i<4;i++){
  const s=scale*(1-i*.16),height=1.45*scale;
  const crown=add(scene,new THREE.ConeGeometry(1.05*s,height,9),i%2?leaf1:leaf2,x,(1.25+i*.63)*scale+groundHeight(x,z),z);
  crown.rotation.y=(i%2)*.4;
 }
}
function makeRock(x,z,size,color=0x777d78){
 const rock=add(scene,new THREE.DodecahedronGeometry(size,1),mat(color),x,groundHeight(x,z)+size*.46,z);
 rock.scale.set(1.25,.78,1.05);rock.rotation.set(x*.023,z*.02,(x-z)*.018);
}
function makeMountain(x,z,height,radius,color){
 const m=add(scene,new THREE.ConeGeometry(radius,height,9,3),mat(color),x,groundHeight(x,z)+height*.47,z);
 m.rotation.y=(x+z)*.017;
 const cap=add(scene,new THREE.ConeGeometry(radius*.43,height*.34,8,1),mat(0xdce1dd),x,groundHeight(x,z)+height*.78,z);
 cap.position.y=groundHeight(x,z)+height*.78;
}
function buildTerrain(type){
 terrainType=type||'plains';
 const palette=terrainPalette(terrainType);
 scene.background=new THREE.Color(palette.sky);
 scene.fog=new THREE.FogExp2(palette.fog,terrainType==='forest'?.012:terrainType==='mountain'?.009:terrainType==='desert'?.0075:.0085);
 const geo=new THREE.PlaneGeometry(112,82,112,82),pos=geo.attributes.position,colors=[];
 const low=new THREE.Color(palette.grass),high=new THREE.Color(palette.light),earth=new THREE.Color(palette.earth);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=-pos.getY(i),h=groundHeight(x,z);
  pos.setZ(i,h);
  const shade=low.clone().lerp(high,clamp((h+.65)/1.7));
  if(terrainType==='desert')shade.copy(earth.clone().lerp(high,clamp((h+.5)/1.3)));
  if(terrainType==='snow')shade.lerp(new THREE.Color(0xe2e9e9),.48);
  if(terrainType==='mountain'&&h>.45)shade.lerp(new THREE.Color(0x9a9a91),.28);
  colors.push(shade.r,shade.g,shade.b);
 }
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();geo.rotateX(-Math.PI/2);
 const floor=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
 floor.receiveShadow=true;scene.add(floor);

 if(terrainType==='forest'){
  for(let i=0;i<74;i++){
   const side=i%2?1:-1,x=side*(15+(i%7)*3.9),z=((i*13)%66)-33;
   makePine(x,z,.9+(i%4)*.17,false);
  }
  for(let i=0;i<28;i++)makeRock(((i*17)%62)-31,((i*11)%64)-32,.25+(i%4)*.14,0x526052);
 }else if(terrainType==='mountain'){
  for(let i=0;i<17;i++){
   const x=-48+i*6,z=-33-(i%3)*3,h=18+(i%5)*3,r=7+(i%3)*1.5;
   makeMountain(x,z,h,r,i%2?0x747d7b:0x687475);
  }
  for(let i=0;i<20;i++)makeRock(((i*19)%60)-30,((i*13)%64)-32,.5+(i%4)*.2,0x777b79);
 }else if(terrainType==='desert'){
  for(let i=0;i<16;i++){
   const x=-48+i*6.3,z=-32-(i%4)*5;
   const dune=add(scene,new THREE.SphereGeometry(1,24,14),mat(i%2?0xc19a5e:0xd1ad70),x,groundHeight(x,z)-.65,z);
   dune.scale.set(7+(i%3),2.2,3.5+(i%2)*2);
  }
  for(let i=0;i<30;i++)makeRock(((i*17)%70)-35,((i*11)%62)-31,.35+(i%4)*.16,0x9b805d);
 }else if(terrainType==='snow'){
  for(let i=0;i<64;i++){
   const side=i%2?1:-1,x=side*(16+(i%6)*4),z=((i*13)%66)-33;
   makePine(x,z,.8+(i%4)*.16,true);
  }
  for(let i=0;i<20;i++)makeRock(((i*17)%68)-34,((i*11)%62)-31,.35+(i%4)*.16,0xaebbbd);
 }else{
  for(let i=0;i<18;i++){
   const x=((i*17)%78)-39,z=((i*13)%66)-33;
   makeRock(x,z,.18+(i%3)*.12,0x777d6c);
  }
  for(let i=0;i<22;i++){
   const x=-44+i*4,z=-34-(i%4)*2.2;
   const shrub=add(scene,new THREE.IcosahedronGeometry(.48+(i%3)*.12,1),mat(0x526f3b),x,groundHeight(x,z)+.34,z);
   shrub.scale.set(1.5,.65,1);
  }
 }
}
function makeSword(parent,metalColor=0xc6cdd0,scale=1){
 const sword=new THREE.Group();
 const grip=add(sword,new THREE.CylinderGeometry(.045,.052,.28*scale,8),mat(0x493324),0,0,0);
 const guard=add(sword,new THREE.BoxGeometry(.42*scale,.075*scale,.12*scale),mat(0x8d754b,.42,.55),0,.17*scale,0);
 const blade=add(sword,new THREE.CylinderGeometry(.012*scale,.045*scale,.9*scale,8),mat(metalColor,.26,.78),0,.66*scale,0);
 blade.scale.z=.62;
 const tip=add(sword,new THREE.ConeGeometry(.045*scale,.2*scale,8),mat(metalColor,.23,.82),0,1.2*scale,0);
 tip.rotation.z=Math.PI;
 sword.userData={grip,guard,blade,tip};
 parent.add(sword);return sword;
}
function makeShield(parent,color){
 const shield=new THREE.Group();
 const face=add(shield,new THREE.CylinderGeometry(.34,.4,.12,8),mat(color,.56,.12),0,0,0);
 face.rotation.z=Math.PI/2;
 const boss=add(shield,new THREE.SphereGeometry(.105,12,9),mat(0xc4a56b,.42,.62),0,.0,.09);
 shield.add(boss);parent.add(shield);return shield;
}
function makeFighter(team,index,count){
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);
 const blue=team==='attacker',cloth=mat(blue?0x315d84:0x783f36),trim=mat(blue?0xc1d2d7:0xe0c48a,.5,.24);
 const leather=mat(0x60412d),skin=mat(0xb98968),iron=mat(0x8e999d,.36,.62),dark=mat(0x252b2d);
 // Layered torso and armor.
 const tunic=add(body,new THREE.CylinderGeometry(.3,.39,.88,12),cloth,0,.02,0);
 tunic.rotation.z=-.025;
 const chest=add(body,new THREE.BoxGeometry(.66,.52,.18),iron,0,.14,.22);
 const chestTrim=add(body,new THREE.BoxGeometry(.69,.075,.2),trim,0,.38,.235);
 const belt=add(body,new THREE.CylinderGeometry(.36,.36,.09,12),leather,0,-.27,0);
 const buckle=add(body,new THREE.BoxGeometry(.13,.13,.05),trim,0,-.27,.38);
 // Head, face, helmet, nose guard.
 const neck=add(body,new THREE.CylinderGeometry(.12,.14,.2,10),skin,0,.5,0);
 const head=add(body,new THREE.SphereGeometry(.245,16,12),skin,0,.73,.015);head.scale.set(.9,1.05,.88);
 for(const side of [-1,1]){
  add(body,new THREE.SphereGeometry(.035,8,6),dark,side*.09,.77,.218);
  add(body,new THREE.SphereGeometry(.065,10,8),iron,side*.205,.77,0);
 }
 const helmet=add(body,new THREE.SphereGeometry(.29,14,9,0,Math.PI*2,0,Math.PI*.58),iron,0,.91,0);
 const helmetBand=add(body,new THREE.TorusGeometry(.25,.035,8,16),trim,0,.83,0);helmetBand.rotation.x=Math.PI/2;
 const noseGuard=add(body,new THREE.BoxGeometry(.055,.31,.07),iron,0,.69,.24);
 const plume=add(body,new THREE.ConeGeometry(.095,.42,8),mat(blue?0xb34b37:0x315b86),0,1.22,-.025);
 plume.rotation.x=-.18;
 // Articulated arms and weapons.
 const leftArm=new THREE.Group();leftArm.position.set(-.39,.31,0);body.add(leftArm);
 add(leftArm,new THREE.CylinderGeometry(.105,.13,.54,10),cloth,0,-.2,0).rotation.z=-.13;
 const leftHand=add(leftArm,new THREE.SphereGeometry(.105,10,8),skin,0,-.49,.07);
 const shield=makeShield(leftArm,blue?0x315e86:0x854b39);shield.position.set(-.05,-.37,.17);shield.rotation.x=.12;shield.rotation.z=.1;
 const rightArm=new THREE.Group();rightArm.position.set(.39,.31,.02);body.add(rightArm);
 add(rightArm,new THREE.CylinderGeometry(.105,.13,.55,10),cloth,0,-.2,0).rotation.z=.12;
 add(rightArm,new THREE.SphereGeometry(.105,10,8),skin,0,-.49,.08);
 const sword=makeSword(rightArm,0xd0d8db,.9);sword.position.set(.02,-.69,.07);sword.rotation.x=-.16;
 // Legs and boots on their own pivots.
 const legs=[];
 for(const side of [-1,1]){
  const leg=new THREE.Group();leg.position.set(side*.19,-.4,0);body.add(leg);
  add(leg,new THREE.CylinderGeometry(.14,.12,.62,9),blue?cloth:dark,0,-.29,0);
  add(leg,new THREE.BoxGeometry(.24,.2,.38),leather,0,-.62,.1);
  const knee=add(leg,new THREE.SphereGeometry(.13,9,7),iron,0,-.04,.055);
  legs.push(leg);
 }
 // Cloth cape and shoulder plates.
 const cape=add(body,new THREE.BoxGeometry(.52,.78,.09),mat(blue?0x294b68:0x62352f),0,-.02,-.25);
 cape.rotation.x=-.16;
 for(const side of [-1,1]){
  const pad=add(body,new THREE.SphereGeometry(.19,10,8),iron,side*.39,.28,0);
  pad.scale.set(1,.7,1);
 }
 const lane=index-(count-1)/2;
 const startX=blue?-13:13,contactX=blue?-1.55:1.55,z=lane*2.45;
 root.position.set(startX,groundHeight(startX,z),z);
 root.rotation.y=blue?Math.PI/2:-Math.PI/2;
 const entry={root,body,rightArm,leftArm,legs,sword,shield,team,index,lane,startX,contactX,z,fallen:false,fallAt:11+index*.92+(blue?0:.38),seed:index*1.31+(blue?0:9),lastClash:-1};
 fighters.push(entry);scene.add(root);
 return entry;
}
function makeViewSword(){
 const rig=new THREE.Group();
 const sleeve=add(rig,new THREE.CylinderGeometry(.12,.16,.58,10),mat(0x315d84),0,-.24,0);
 sleeve.rotation.z=-.38;
 const glove=add(rig,new THREE.SphereGeometry(.13,12,9),mat(0x413329),.06,-.49,.04);
 const sword=makeSword(rig,0xdce4e7,1.25);sword.position.set(.13,-.5,-.18);sword.rotation.x=-.23;sword.rotation.z=-.2;
 rig.position.set(.46,-.44,-.82);
 rig.rotation.set(-.15,-.08,-.08);
 camera.add(rig);
 return rig;
}
function addClashSpark(x,y,z){
 const colors=[0xffe3a1,0xe8c36d,0xd4dce0];
 for(let i=0;i<5;i++){
  const mesh=add(scene,new THREE.SphereGeometry(.035+(i%2)*.02,7,6),new THREE.MeshBasicMaterial({color:colors[i%colors.length],transparent:true,opacity:.95}),x,y,z);
  particles.push({mesh,life:.42,velocity:new THREE.Vector3((Math.random()-.5)*1.8,.7+Math.random()*1.2,(Math.random()-.5)*1.8)});
 }
}
function addFallDust(x,z){
 for(let i=0;i<8;i++){
  const mesh=add(scene,new THREE.SphereGeometry(.09+(i%3)*.035,7,6),new THREE.MeshBasicMaterial({color:terrainType==='snow'?0xe0e8e8:terrainType==='desert'?0xd7b779:0xb8ae91,transparent:true,opacity:.26}),x,groundHeight(x,z)+.08,z);
  particles.push({mesh,life:.85,velocity:new THREE.Vector3((Math.random()-.5)*1.4,.25+Math.random()*.55,(Math.random()-.5)*1.4)});
 }
}
function resize(){
 if(!renderer||!camera)return;
 const host=$('battle-stage'),w=Math.max(320,host.clientWidth),h=Math.max(260,host.clientHeight);
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
function playerAttack(){
 if(!camera||!activeBattle)return;
 playerSwingAt=performance.now()/1000;
 const el=$('battle-caption');if(el)el.textContent='Kılıcını savuruyorsun…';
}
function installControls(){
 const canvas=$('battle-canvas');
 pointerDownHandler=e=>{dragging=true;lastPointerX=e.clientX;lastPointerY=e.clientY;if(e.button===0)playerAttack();};
 pointerMoveHandler=e=>{
  if(!dragging)return;
  const dx=e.clientX-lastPointerX,dy=e.clientY-lastPointerY;lastPointerX=e.clientX;lastPointerY=e.clientY;
  lookYaw-=dx*.0034;lookPitch=clamp(lookPitch-dy*.0025,-.55,.45);
 };
 pointerUpHandler=()=>{dragging=false;};
 keyHandler=e=>{
  if(!activeBattle||e.code!=='Space'||e.repeat)return;
  if(e.target&&/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName))return;
  e.preventDefault();playerAttack();
 };
 canvas.addEventListener('pointerdown',pointerDownHandler);
 window.addEventListener('pointermove',pointerMoveHandler);
 window.addEventListener('pointerup',pointerUpHandler);
 window.addEventListener('keydown',keyHandler);
}
function removeControls(){
 const canvas=$('battle-canvas');
 if(canvas&&pointerDownHandler)canvas.removeEventListener('pointerdown',pointerDownHandler);
 if(pointerMoveHandler)window.removeEventListener('pointermove',pointerMoveHandler);
 if(pointerUpHandler)window.removeEventListener('pointerup',pointerUpHandler);
 if(keyHandler)window.removeEventListener('keydown',keyHandler);
 pointerDownHandler=pointerMoveHandler=pointerUpHandler=keyHandler=null;dragging=false;
}
function phaseLabel(elapsed){
 if(elapsed<4)return 'Birlikler çatışma hattına ilerliyor';
 if(elapsed<8)return 'İlk saflar karşı karşıya geldi';
 if(elapsed<16)return 'Kılıçlar çarpışıyor · ön saflar mücadelede';
 if(elapsed<23)return 'Muhafızlar ve öncü birlikler son hamlelerini yapıyor';
 return 'Savaş alanı kontrol altına alınıyor';
}
function updateFighter(f,elapsed,delta,winner){
 const approach=smooth(elapsed/5.6);
 const x=mix(f.startX,f.contactX,approach);
 f.root.position.x=x;
 f.root.position.z=f.z+Math.sin(elapsed*1.6+f.seed)*.07*(elapsed<6?1:.18);
 f.root.position.y=groundHeight(f.root.position.x,f.root.position.z);
 if(elapsed<5.8){
  const step=Math.sin(elapsed*8+f.seed);
  f.body.position.y=1+Math.abs(step)*.07;
  f.legs[0].rotation.x=step*.45;f.legs[1].rotation.x=-step*.45;
  f.rightArm.rotation.x=-.25+Math.sin(elapsed*5+f.seed)*.08;
  f.leftArm.rotation.x=.08;
  return;
 }
 const loser=(winner==='attacker'&&f.team==='defender')||(winner==='defender'&&f.team==='attacker');
 if(loser&&elapsed>f.fallAt){
  const fall=smooth((elapsed-f.fallAt)/1.08);
  if(!f.fallen&&fall>.02){f.fallen=true;addFallDust(f.root.position.x,f.root.position.z);}
  f.body.rotation.z=(f.team==='attacker'?-1:1)*fall*1.42;
  f.body.rotation.x=fall*.12;
  f.body.position.y=1-fall*.48;
  f.rightArm.rotation.x=-.35-fall*.35;
  f.leftArm.rotation.x=.15+fall*.25;
  f.legs.forEach((leg,i)=>{leg.rotation.x=(i?1:-1)*fall*.45;});
  return;
 }
 const period=2.55;
 const phaseA=((elapsed-5.8+f.lane*.17+(f.team==='defender'?.88:0))%period+period)%period;
 let swing=0;
 if(phaseA<.22)swing=phaseA/.22;
 else if(phaseA<.48)swing=1-(phaseA-.22)/.26;
 const hitWindow=phaseA>.20&&phaseA<.34;
 f.rightArm.rotation.x=-.22-swing*1.65;
 f.rightArm.rotation.z=.05+swing*(f.team==='attacker'?.72:-.72);
 f.leftArm.rotation.x=-.15-swing*.45;
 f.leftArm.rotation.z=f.team==='attacker'?.08:-.08;
 f.body.rotation.x=-.035-swing*.08;
 const recoil=hitWindow?Math.sin((phaseA-.20)/.14*Math.PI):0;
 f.body.rotation.z=(f.team==='attacker'?1:-1)*recoil*.12;
 const walk=Math.sin(elapsed*2.6+f.seed)*.035;
 f.body.position.y=1+walk;
 f.legs[0].rotation.x=Math.sin(elapsed*3+f.seed)*.08;
 f.legs[1].rotation.x=-Math.sin(elapsed*3+f.seed)*.08;
 if(hitWindow&&Math.floor(elapsed/period)!==f.lastClash){
  f.lastClash=Math.floor(elapsed/period);
  if(f.index%2===0){
   const clashX=f.team==='attacker'?.12:-.12;
   addClashSpark(f.root.position.x+clashX,groundHeight(f.root.position.x,f.z)+1.15,f.z+.05);
  }
 }
}
function animate(){
 if(!renderer||!scene||!activeBattle)return;
 const elapsed=performance.now()/1000-startedAt,delta=Math.min(.05,renderer.info.render.frame?1/60:1/60);
 const duration=29,p=clamp(elapsed/duration);
 $('battle-progress').style.width=(p*100).toFixed(1)+'%';
 $('battle-caption').textContent=phaseLabel(elapsed);
 for(const f of fighters)updateFighter(f,elapsed,delta,activeBattle.winner);
 const playerX=-10.6+Math.sin(elapsed*.8)*.08,playerZ=-2.6+Math.sin(elapsed*1.1)*.08;
 camera.position.set(playerX,groundHeight(playerX,playerZ)+1.68+Math.sin(elapsed*3.2)*.018,playerZ);
 camera.rotation.order='YXZ';camera.rotation.y=lookYaw;camera.rotation.x=lookPitch;
 const viewSword=camera.children.find(x=>x.userData.viewSword);
 if(viewSword){
  const since=performance.now()/1000-playerSwingAt;
  const amount=since>=0&&since<.62?Math.sin(Math.PI*since/.62):0;
  viewSword.rotation.x=-.15-amount*1.35;
  viewSword.rotation.y=-.08+amount*.26;
  viewSword.rotation.z=-.08-amount*.78;
  viewSword.position.y=-.44+amount*.08;
 }
 for(let i=particles.length-1;i>=0;i--){
  const p=particles[i];p.life-=1/60;
  p.mesh.position.addScaledVector(p.velocity,1/60);p.velocity.y-=.018;
  p.mesh.material.opacity=Math.max(0,p.life);
  p.mesh.scale.multiplyScalar(.992);
  if(p.life<=0){scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();particles.splice(i,1);}
 }
 renderer.render(scene,camera);
 if(elapsed>=duration){$('battle-progress').style.width='100%';finish();return;}
 frame=requestAnimationFrame(animate);
}
function finish(){
 if(finished)return;finished=true;
 if(typeof onComplete==='function')onComplete();
}
const api={
 play(battle,done){
  this.dispose();activeBattle=battle;onComplete=done;finished=false;fighters=[];particles=[];startedAt=performance.now()/1000;
  lookYaw=-Math.PI/2;lookPitch=-.035;playerSwingAt=-100;terrainType=battle.target?.terrain||'plains';
  const canvas=$('battle-canvas');
  try{
   renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
   renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
   scene=new THREE.Scene();
   const palette=terrainPalette(terrainType);scene.background=new THREE.Color(palette.sky);
   camera=new THREE.PerspectiveCamera(78,1,.08,180);
   camera.position.set(-10.6,1.68,-2.6);camera.rotation.order='YXZ';camera.rotation.y=lookYaw;camera.rotation.x=lookPitch;
   const hemi=new THREE.HemisphereLight(0xeaf1ee,0x4a4032,2.0);scene.add(hemi);
   const sun=new THREE.DirectionalLight(terrainType==='desert'?0xffe0b2:0xf2e9d6,2.35);
   sun.position.set(-22,32,-18);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);scene.add(sun);
   buildTerrain(terrainType);
   // Opposing infantry lock into lanes. They stop face-to-face instead of passing through.
   const count=8;
   for(let i=0;i<count;i++){makeFighter('attacker',i,count);makeFighter('defender',i,count);}
   const viewSword=makeViewSword();viewSword.userData.viewSword=true;
   camera.add(viewSword);scene.add(camera);
   resize();resizeHandler=resize;window.addEventListener('resize',resizeHandler);installControls();
   $('battle-caption').textContent='Birlikler çatışma hattına ilerliyor';
   frame=requestAnimationFrame(animate);
  }catch(error){
   console.error('DOMINION first-person battle failed:',error);
   $('battle-status').textContent='3D savaş başlatılamadı';
   $('battle-caption').textContent='WebGL başlatılamadı. Tarayıcıda donanım hızlandırmayı etkinleştir.';
   finish();
  }
 },
 skip(){finish();},
 dispose(){
  if(frame)cancelAnimationFrame(frame);frame=0;removeControls();
  if(resizeHandler){window.removeEventListener('resize',resizeHandler);resizeHandler=null;}
  if(scene)scene.traverse(o=>{
   if(o.geometry)o.geometry.dispose();
   if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}
  });
  if(renderer){renderer.dispose();renderer=null;}
  scene=null;camera=null;fighters=[];particles=[];activeBattle=null;onComplete=null;finished=false;
 }
};
window.DominionBattle=api;
