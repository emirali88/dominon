import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/three-examples/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from '/three-examples/utils/SkeletonUtils.js';

const loader=new GLTFLoader();
let assetPromise=null,renderer=null,scene=null,camera=null,root=null,raf=0,observer=null,activeCanvas=null;
function loadKing(){
 if(!assetPromise)assetPromise=new Promise((resolve,reject)=>loader.load('/assets/characters/rival_team_owner_augusto.glb',resolve,undefined,reject));
 return assetPromise;
}
function dispose(){
 if(raf)cancelAnimationFrame(raf);raf=0;
 if(observer)observer.disconnect();observer=null;
 if(scene)scene.traverse(o=>{
  if(o.geometry)o.geometry.dispose();
  if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}
 });
 if(renderer)renderer.dispose();
 renderer=null;scene=null;camera=null;root=null;activeCanvas=null;
}
async function mount(canvas,options={}){
 dispose();activeCanvas=canvas;
 try{
  const gltf=await loadKing();
  if(activeCanvas!==canvas||!canvas.isConnected)return;
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x17151a);
  camera=new THREE.PerspectiveCamera(34,1,.1,30);camera.position.set(0,1.0,4.2);
  scene.add(new THREE.HemisphereLight(0xf3e8d3,0x2a2020,2.0));
  const key=new THREE.DirectionalLight(0xffe0a3,2.5);key.position.set(-3,5,4);scene.add(key);
  const rim=new THREE.DirectionalLight(0x8da9c2,1.15);rim.position.set(3,2,-3);scene.add(rim);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.3,.12,48),new THREE.MeshStandardMaterial({color:0x3b3028,metalness:.35,roughness:.68}));
  base.position.y=-.07;scene.add(base);
  root=new THREE.Group();scene.add(root);
  const human=cloneSkeleton(gltf.scene);
  human.traverse(o=>{
   if(!o.isMesh)return;
   if(o.geometry)o.geometry=o.geometry.clone();
   if(Array.isArray(o.material))o.material=o.material.map(m=>m.clone());else if(o.material)o.material=o.material.clone();
   o.castShadow=true;o.receiveShadow=true;
  });
  const bounds=new THREE.Box3().setFromObject(human),height=bounds.max.y-bounds.min.y;
  human.position.y=-bounds.min.y;root.add(human);
  const capeMaterial=new THREE.MeshStandardMaterial({color:0x651f31,roughness:.86,side:THREE.DoubleSide});
  const shape=new THREE.Shape();shape.moveTo(-.25,height*.83);shape.lineTo(.25,height*.83);shape.lineTo(.39,height*.25);shape.lineTo(-.39,height*.25);shape.closePath();
  const cape=new THREE.Mesh(new THREE.ShapeGeometry(shape),capeMaterial);cape.position.z=-.14;root.add(cape);
  const gold=new THREE.MeshStandardMaterial({color:0xd6ad58,metalness:.72,roughness:.32});
  const crown=new THREE.Group();
  const band=new THREE.Mesh(new THREE.CylinderGeometry(.19,.23,.09,9),gold);band.position.y=height+.045;crown.add(band);
  for(let i=0;i<7;i++){const a=Math.PI*2*i/7;const spike=new THREE.Mesh(new THREE.ConeGeometry(.045,.22,5),gold);spike.position.set(Math.cos(a)*.19,height+.17,Math.sin(a)*.19);crown.add(spike);}
  const jewel=new THREE.Mesh(new THREE.SphereGeometry(.055,12,8),new THREE.MeshStandardMaterial({color:0x8e3341,metalness:.25,roughness:.45}));
  jewel.position.set(0,height+.06,.22);crown.add(jewel);root.add(crown);
  const crest=new THREE.Mesh(new THREE.TorusGeometry(.82,.018,6,56),new THREE.MeshStandardMaterial({color:new THREE.Color(options.color1||'#96754a'),metalness:.55,roughness:.5}));
  crest.rotation.x=Math.PI/2;crest.position.y=.015;scene.add(crest);
  const resize=()=>{
   if(!renderer||!canvas.isConnected)return;
   const w=Math.max(240,canvas.clientWidth||320),h=Math.max(180,canvas.clientHeight||210);
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();camera.lookAt(0,height*.52,0);
  };
  resize();observer=new ResizeObserver(resize);observer.observe(canvas);
  const render=t=>{if(!renderer||activeCanvas!==canvas)return;root.rotation.y=Math.sin(t*.00022)*.45;renderer.render(scene,camera);raf=requestAnimationFrame(render);};
  raf=requestAnimationFrame(render);
 }catch(error){
  console.warn('DOMINION king model could not be loaded:',error);
  if(canvas.isConnected){const ctx=canvas.getContext('2d');if(ctx){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#d8c39a';ctx.font='14px sans-serif';ctx.textAlign='center';ctx.fillText('3D hükümdar modeli yüklenemedi',canvas.width/2,canvas.height/2);}}
 }
}
window.DominionKingPreview={mount,dispose};
window.dispatchEvent(new Event('dominion-models-ready'));
