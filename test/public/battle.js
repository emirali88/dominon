// DOMINION — original, stylised 3D frontier battle scene.
// The scene uses procedural low-poly horses, riders, banners and mountain terrain.
// No third-party character or weapon meshes are bundled.
const THREE_URL='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
let THREE=null,renderer=null,scene=null,camera=null,actors=[],dust=[],frame=0,startedAt=0,finishAt=0,activeBattle=null,onComplete=null,finished=false,resizeHandler=null,fallbackTimer=null;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const $=id=>document.getElementById(id);
const threePromise=import(THREE_URL).then(mod=>(THREE=mod)).catch(()=>null);
function mat(color,roughness=.82,metalness=.02){return new THREE.MeshStandardMaterial({color,roughness,metalness,flatShading:true});}
function addMesh(parent,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function makeBanner(parent,color,x,y,z,scale=1){
  const pole=addMesh(parent,new THREE.CylinderGeometry(.035,.045,2.15,6),mat(0x4c3524),x,y,z);
  pole.position.y=y;
  const cloth=addMesh(parent,new THREE.PlaneGeometry(.9*scale,.58*scale,7,4),new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:.95}),x+.46*scale,y+.48*scale,z);
  cloth.rotation.y=Math.PI*.12;
  cloth.userData.wave=true;
  return cloth;
}
function makeHorse(color,team,index){
  const root=new THREE.Group();
  const coat=mat(color),dark=mat(0x392b25),mane=mat(0x211d1b),leather=mat(0x6d4930),metal=mat(0xb8b8ad,.42,.45);
  const body=addMesh(root,new THREE.SphereGeometry(1,10,8),coat,0,1.13,0);body.scale.set(.66,.52,1.12);
  const chest=addMesh(root,new THREE.SphereGeometry(1,9,7),coat,0,1.12,.72);chest.scale.set(.52,.62,.52);
  const neck=addMesh(root,new THREE.CylinderGeometry(.25,.38,.98,8),coat,0,1.65,.78);neck.rotation.x=-.48;
  const head=addMesh(root,new THREE.SphereGeometry(.33,9,7),coat,0,2.08,1.16);head.scale.set(.72,.78,1.12);
  const muzzle=addMesh(root,new THREE.SphereGeometry(.2,8,6),dark,0,1.98,1.43);muzzle.scale.set(.88,.64,.72);
  const maneMesh=addMesh(root,new THREE.ConeGeometry(.19,.83,7),mane,0,2.12,.69);maneMesh.rotation.x=-.38;
  const earL=addMesh(root,new THREE.ConeGeometry(.085,.34,5),dark,-.16,2.37,1.11);earL.rotation.z=-.22;
  const earR=addMesh(root,new THREE.ConeGeometry(.085,.34,5),dark,.16,2.37,1.11);earR.rotation.z=.22;
  const tail=addMesh(root,new THREE.ConeGeometry(.17,.74,7),mane,0,1.26,-1.05);tail.rotation.x=-.38;
  const saddle=addMesh(root,new THREE.BoxGeometry(.62,.16,.74),leather,0,1.58,-.02);
  const legs=[];
  for(const sx of [-.37,.37])for(const sz of [-.72,.72]){
    const pivot=new THREE.Group();pivot.position.set(sx,.86,sz);root.add(pivot);
    const upper=addMesh(pivot,new THREE.CylinderGeometry(.12,.095,.49,7),coat,0,-.22,0);
    upper.rotation.z=sx*.18;
    const lower=addMesh(pivot,new THREE.CylinderGeometry(.075,.065,.42,7),dark,0,-.64,.03);
    const hoof=addMesh(pivot,new THREE.BoxGeometry(.18,.12,.2),mat(0x211d1a),0,-.88,.08);
    legs.push(pivot);
  }
  // A rider carries a coloured standard so the two formations are easy to read.
  const rider=new THREE.Group();rider.position.set(0,1.58,-.04);root.add(rider);
  const tunic=mat(team==='a'?0x293f59:0x5a3430),cape=mat(team==='a'?0x4d78a1:0x9a5b47),skin=mat(0xb98b66),helm=mat(0x777f86,.38,.5);
  const torso=addMesh(rider,new THREE.CylinderGeometry(.25,.34,.73,8),tunic,0,.31,0);torso.rotation.z=-.05;
  const capeMesh=addMesh(rider,new THREE.BoxGeometry(.48,.67,.13),cape,0,.25,-.31);capeMesh.rotation.x=-.18;
  addMesh(rider,new THREE.SphereGeometry(.22,8,7),skin,0,.87,.03);
  addMesh(rider,new THREE.SphereGeometry(.25,8,7),helm,0,1.02,.015);
  addMesh(rider,new THREE.ConeGeometry(.24,.24,7),helm,0,1.2,.015);
  for(const side of [-1,1]){
    const arm=addMesh(rider,new THREE.CylinderGeometry(.085,.11,.5,7),tunic,side*.29,.38,.08);arm.rotation.z=side*-.48;
    addMesh(rider,new THREE.SphereGeometry(.1,7,6),skin,side*.43,.17,.22);
    addMesh(rider,new THREE.SphereGeometry(.1,7,6),metal,side*.22,.55,-.01);
  }
  makeBanner(rider,team==='a'?0xe0bd70:0xc7d2d7,.42,.65,-.08,.72);
  root.rotation.y=team==='a'?Math.PI/2:-Math.PI/2;
  root.scale.setScalar(index%2?.88:1);
  root.userData={team,index,legs,tail,homeX:team==='a'?-19:19,homeZ:(index-1.5)*4.5,seed:index*1.7+(team==='a'?0:4),banner:null};
  root.position.set(root.userData.homeX,.04,root.userData.homeZ);
  actors.push(root);scene.add(root);
}
function makeFootGuard(team,index){
  const root=new THREE.Group(),blue=team==='a',cloth=mat(blue?0x3c6485:0x7b493d),trim=mat(blue?0x9bb7c5:0xd0b27d),skin=mat(0xb98b66),helm=mat(0x858d91,.42,.42);
  addMesh(root,new THREE.CylinderGeometry(.25,.34,.82,8),cloth,0,.75,0);
  addMesh(root,new THREE.BoxGeometry(.48,.75,.12),mat(blue?0x273f56:0x56332c),0,.67,-.22);
  addMesh(root,new THREE.SphereGeometry(.22,8,7),skin,0,1.32,0);
  addMesh(root,new THREE.SphereGeometry(.25,8,7),helm,0,1.48,0);
  addMesh(root,new THREE.ConeGeometry(.19,.18,7),trim,0,1.7,0);
  for(const side of [-1,1]){
    const arm=addMesh(root,new THREE.CylinderGeometry(.08,.11,.52,7),cloth,side*.3,.82,.02);arm.rotation.z=side*-.42;
    addMesh(root,new THREE.CylinderGeometry(.07,.08,.53,6),mat(0x51402f),side*.42,1.04,-.03);
    const leg=addMesh(root,new THREE.CylinderGeometry(.09,.1,.55,7),mat(0x34383c),side*.13,.22,0);
    leg.rotation.z=side*.05;
  }
  makeBanner(root,blue?0xe0bd70:0xc7d2d7,.33,1.75,-.03,.65);
  root.userData={team,index,homeX:blue?-17:17,homeZ:(index-1)*6-3,seed:index*2.4+(blue?1:5)};
  root.position.set(root.userData.homeX,0,root.userData.homeZ);
  root.rotation.y=blue?Math.PI/2:-Math.PI/2;
  actors.push(root);scene.add(root);
}
function addTree(x,z,s=1){
  const trunk=addMesh(scene,new THREE.CylinderGeometry(.13*s,.2*s,1.3*s,6),mat(0x59402b),x,.65*s,z);
  for(let i=0;i<3;i++){const cone=addMesh(scene,new THREE.ConeGeometry((1.05-i*.2)*s,1.75*s,7),mat(i===0?0x244333:0x31533c),x,(1.25+i*.72)*s,z);cone.position.y=(1.25+i*.72)*s;}
}
function addMountain(x,z,h,r,color){
  const body=addMesh(scene,new THREE.ConeGeometry(r,h,7,3),mat(color),x,h*.47,z);
  body.rotation.y=(x+z)*.013;
  const cap=addMesh(scene,new THREE.ConeGeometry(r*.43,h*.36,7,1),mat(0xd8ddd9),x,h*.78,z);
  cap.position.y=h*.78;
}
function addRock(x,z,s,color=0x66716e){
  const rock=addMesh(scene,new THREE.DodecahedronGeometry(s,0),mat(color),x,s*.55,z);
  rock.rotation.set(x*.03,z*.04,(x+z)*.025);rock.scale.set(1.3,.7,1);
}
function buildWorld(battle){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x9eafb2);scene.fog=new THREE.FogExp2(0x9eafb2,.0105);
  camera=new THREE.PerspectiveCamera(43,1,.1,260);camera.position.set(0,29,51);camera.lookAt(0,1,0);
  const hemi=new THREE.HemisphereLight(0xe9f2f0,0x514936,2.0);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xffe0ae,2.7);sun.position.set(-18,33,18);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);scene.add(sun);
  const geo=new THREE.PlaneGeometry(110,82,90,70),pos=geo.attributes.position,colors=[];
  const grass=new THREE.Color(0x52684a),high=new THREE.Color(0x7a7868),snow=new THREE.Color(0xd8dedb);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=-pos.getY(i);
    const h=Math.sin(x*.10)*1.6+Math.cos(z*.14)*1.2+Math.sin((x+z)*.07)*.9;
    pos.setZ(i,h);
    const color=grass.clone().lerp(high,clamp((h+1.2)/5));
    if(h>2.25)color.lerp(snow,clamp((h-2.25)/2.2)*.65);
    colors.push(color.r,color.g,color.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();geo.rotateX(-Math.PI/2);
  const ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));ground.receiveShadow=true;scene.add(ground);
  const path=addMesh(scene,new THREE.PlaneGeometry(78,9),new THREE.MeshStandardMaterial({color:0x9d8660,roughness:1,transparent:true,opacity:.72}),0,.08,1);
  path.rotation.x=-Math.PI/2;
  for(let i=0;i<16;i++){
    const x=(i-7.5)*8.5,z=-30-(i%3)*5,h=18+(i%4)*4,r=6+(i%3)*2;
    addMountain(x,z,h,r,i%3===0?0x6c7778:0x7b827b);
  }
  for(let i=0;i<26;i++){
    const side=i%2?1:-1,x=side*(24+(i%5)*5),z=-18+(i%9)*4;
    addTree(x,z,.8+(i%3)*.23);
  }
  for(let i=0;i<34;i++){
    const x=((i*17)%68)-34,z=((i*11)%54)-27;
    if(Math.abs(x)<13&&Math.abs(z)<11)continue;
    addRock(x,z,.35+(i%4)*.18,i%2?0x68756b:0x7b827b);
  }
  for(let i=0;i<4;i++){makeHorse(i%2?0x80543a:0x4f3c32,'a',i);makeHorse(i%2?0x5b4540:0x8c8b83,'b',i);}
  for(let i=0;i<3;i++){makeFootGuard('a',i);makeFootGuard('b',i);}
  // Dust is made from soft spheres, not impact or injury effects.
  const dustMat=new THREE.MeshBasicMaterial({color:0xd7c7a4,transparent:true,opacity:.23});
  for(let i=0;i<28;i++){
    const p=addMesh(scene,new THREE.SphereGeometry(.10+(i%3)*.04,5,4),dustMat,(i-14)*1.9,.2+(i%4)*.18,(i%7-3)*2.8);
    dust.push({mesh:p,seed:i*1.83});
  }
}
function resize(){
  if(!renderer||!camera)return;
  const host=$('battle-stage'),w=Math.max(320,host.clientWidth),h=Math.max(260,host.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
function phaseLabel(t){
  if(t<.15)return 'Birlikler dağ geçidine ulaşıyor';
  if(t<.38)return 'Atlı birlikler ilerliyor';
  if(t<.64)return 'Geçit mücadelesi sürüyor';
  if(t<.88)return 'Saflar yeniden düzenleniyor';
  return 'Sonuç belirleniyor';
}
function actorTarget(actor,p,battle){
  const data=actor.userData,a= data.team==='a',home=a?-19:19,sign=a?1:-1;
  if(p<.16)return home+Math.sin(p*38+data.seed)*.2;
  if(p<.48){const t=smooth((p-.16)/.32);return mix(home,sign*2.3,t);}
  const attackerWon=battle.winner==='attacker';
  const teamWon=a?attackerWon:!attackerWon;
  const target=teamWon?sign*1.8:sign*22;
  const t=smooth((p-.48)/.42);
  return mix(sign*2.3,target,t);
}
function finish(){
  if(finished)return;finished=true;
  if(fallbackTimer){clearTimeout(fallbackTimer);fallbackTimer=null;}
  if(typeof onComplete==='function')onComplete();
}
function animate(){
  if(!renderer||!scene||!activeBattle)return;
  const now=performance.now(),elapsed=(now-startedAt)/1000,duration=27,p=clamp(elapsed/duration);
  $('battle-progress').style.width=(p*100).toFixed(1)+'%';
  $('battle-caption').textContent=phaseLabel(p);
  for(const actor of actors){
    const data=actor.userData,horse=data.legs;
    actor.position.x=actorTarget(actor,p,activeBattle);
    actor.position.z=data.homeZ+Math.sin(elapsed*1.5+data.seed)*.32;
    actor.position.y=Math.abs(Math.sin(elapsed*7+data.seed))*.075;
    actor.rotation.z=Math.sin(elapsed*3+data.seed)*.018;
    if(horse)horse.forEach((leg,i)=>{leg.rotation.x=Math.sin(elapsed*10+data.seed+i*Math.PI*.5)*(.18+p*.42);});
    if(data.tail)data.tail.rotation.x=-.38+Math.sin(elapsed*4+data.seed)*.12;
  }
  dust.forEach(d=>{d.mesh.position.x+=Math.sin(elapsed*.6+d.seed)*.006;d.mesh.position.y=.35+Math.abs(Math.sin(elapsed*1.3+d.seed))*.75;});
  if(p>.86)camera.position.x=mix(camera.position.x,activeBattle.winner==='attacker'?-5:5,.012);
  camera.lookAt(0,1,0);renderer.render(scene,camera);
  if(elapsed>=duration){$('battle-progress').style.width='100%';finish();return;}
  frame=requestAnimationFrame(animate);
}
function drawFallback(){
  const canvas=$('battle-canvas'),ctx=canvas.getContext('2d');
  const w=canvas.clientWidth||900,h=canvas.clientHeight||520,dpr=Math.min(window.devicePixelRatio||1,1.5);
  canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
  ctx.fillStyle='#9bafb3';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#68776f';ctx.beginPath();ctx.moveTo(0,h*.68);for(let x=0;x<=w;x+=35)ctx.lineTo(x,h*(.42+Math.sin(x*.018)*.1));ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();
  for(let i=0;i<9;i++){const x=i*w/8;ctx.fillStyle=i%2?'#77817b':'#616d6b';ctx.beginPath();ctx.moveTo(x-70,h*.52);ctx.lineTo(x,h*.15+(i%3)*14);ctx.lineTo(x+75,h*.52);ctx.closePath();ctx.fill();}
  ctx.fillStyle='#586b49';ctx.fillRect(0,h*.68,w,h*.32);
  ctx.font='bold 16px Georgia';ctx.fillStyle='#f0e2c5';ctx.textAlign='center';
  ctx.fillText('3B sahne bu tarayıcıda açılamadı · Sefer sonucu sunucuda güvenle hesaplandı',w/2,h-26);
}
const api={
  play(battle,done){
    this.dispose();activeBattle=battle;onComplete=done;finished=false;actors=[];dust=[];startedAt=performance.now();
    threePromise.then(mod=>{
      if(finished||!activeBattle)return;
      if(!mod){drawFallback();$('battle-caption').textContent='3B motor kullanılamıyor; sonuç hazır.';fallbackTimer=setTimeout(finish,5200);return;}
      try{
        const canvas=$('battle-canvas');
        renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
        renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
        renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
        renderer.outputColorSpace=THREE.SRGBColorSpace;
        buildWorld(battle);resize();
        resizeHandler=resize;window.addEventListener('resize',resizeHandler);
        frame=requestAnimationFrame(animate);
      }catch(error){
        console.warn('Battle 3D fallback:',error);drawFallback();$('battle-caption').textContent='3B sahne bu cihazda açılamadı; sonuç korunuyor.';fallbackTimer=setTimeout(finish,5200);
      }
    });
  },
  skip(){finish();},
  dispose(){
    if(frame)cancelAnimationFrame(frame);frame=0;
    if(fallbackTimer){clearTimeout(fallbackTimer);fallbackTimer=null;}
    if(resizeHandler){window.removeEventListener('resize',resizeHandler);resizeHandler=null;}
    if(scene)scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});
    if(renderer){renderer.dispose();renderer=null;}
    scene=null;camera=null;actors=[];dust=[];activeBattle=null;onComplete=null;finished=false;
    const canvas=$('battle-canvas');if(canvas){const ctx=canvas.getContext('2d');if(ctx)ctx.clearRect(0,0,canvas.width,canvas.height);}
  }
};
window.DominionBattle=api;
