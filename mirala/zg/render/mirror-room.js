import * as T from './vendor/three.module.js';
import {addBathroomDetails,nicheLayout} from './room-details.js';

// Quiet continuous microcement, only for mirrors. No grout, radial clouds or
// periodic waves: repeating those on a whole wall made a coarse checkerboard.
export function mirrorStoneTexture(floor=false) {
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d'),pixels=ctx.createImageData(512,512);
 const base=floor?[150,149,143]:[139,138,134];let seed=17431;
 for(let i=0;i<pixels.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const grain=((seed>>>24)/255-.5)*3;
  for(let k=0;k<3;k++)pixels.data[i+k]=base[k]+grain;pixels.data[i+3]=255;
 }
 ctx.putImageData(pixels,0,0);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;return tex;
}

// One continuous slab, used only across the opposite wall. Veins are drawn at
// room scale, never tiled over the calm wall surrounding the actual mirror.
function reflectedStoneTexture() {
 const c=document.createElement('canvas');c.width=1536;c.height=1024;const ctx=c.getContext('2d');
 ctx.fillStyle='#989b94';ctx.fillRect(0,0,c.width,c.height);
 const wash=ctx.createLinearGradient(0,0,1536,900);wash.addColorStop(0,'rgba(255,255,255,.19)');wash.addColorStop(.6,'rgba(255,255,255,0)');wash.addColorStop(1,'rgba(83,92,88,.10)');ctx.fillStyle=wash;ctx.fillRect(0,0,1536,1024);
 for(const [x,y,bend] of [[100,80,1],[460,410,-1],[1050,120,1],[1340,660,-1]]) {
  for(const [lineWidth,alpha] of [[22,.035],[7,.065],[1.2,.16]]) {
   ctx.beginPath();ctx.moveTo(x-310,y-270);ctx.bezierCurveTo(x+140,y-100,x-170,y+120,x+90,y+310);ctx.bezierCurveTo(x+190,y+430,x+120+bend*150,y+510,x+350,y+720);
   ctx.strokeStyle=`rgba(86,97,92,${alpha})`;ctx.lineWidth=lineWidth;ctx.stroke();
  }
 }
 const shade=ctx.createLinearGradient(0,0,0,1024);shade.addColorStop(0,'rgba(24,32,29,.10)');shade.addColorStop(.1,'rgba(24,32,29,0)');shade.addColorStop(.85,'rgba(24,32,29,0)');shade.addColorStop(1,'rgba(24,32,29,.16)');ctx.fillStyle=shade;ctx.fillRect(0,0,1536,1024);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function oakTexture() {
 const c=document.createElement('canvas');c.width=128;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#8b7358';ctx.fillRect(0,0,128,512);
 for(let i=0;i<85;i++) {const x=(i*47)%128;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+7,140,x-5,340,x+3,512);ctx.strokeStyle=`rgba(${i%3?'48,31,19':'230,209,165'},${.05+(i%5)*.018})`;ctx.lineWidth=.4+(i%3)*.35;ctx.stroke();}
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function roundedRect(w,h,r,cx=0,cy=0) {
 const s=new T.Shape(),x=cx-w/2,y=cy-h/2;
 s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;
}

// The reflected bathroom is real geometry, not a photo on the face. Reuse
// the shower's recess, fittings, hose, linen and bottles as background only.
export function mirrorRoomDetails(architecture,reflectionBackground,{width,bottom,wallZ,roomHeight,opposite}) {
 const box=(group,w,h,d,x,y,z,material)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;group.add(o);return o;};
 const dark=new T.MeshStandardMaterial({color:0x282e2d,metalness:.72,roughness:.24});
 const detail=new T.Group();detail.name='mirror-room-reflection';detail.position.set(-.24,0,3.6);detail.rotation.y=Math.PI;reflectionBackground.add(detail);
 const niche=nicheLayout(1.5,0),stoneMap=reflectedStoneTexture(),stoneWall=new T.MeshStandardMaterial({map:stoneMap,roughness:.53});
 // A real opening behind the recess makes its sides and bottles read as depth.
 const span=opposite.geometry.parameters.width,wall=new T.Shape();wall.moveTo(-span/2,0);wall.lineTo(span/2,0);wall.lineTo(span/2,roomHeight);wall.lineTo(-span/2,roomHeight);wall.closePath();
 wall.holes.push(roundedRect(niche.w,niche.h,.002,niche.x,niche.y));
 const wallGeo=new T.ShapeGeometry(wall),pos=wallGeo.attributes.position,uv=wallGeo.attributes.uv;
 for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/span+.5,pos.getY(i)/roomHeight);
 const wallMesh=new T.Mesh(wallGeo,stoneWall);wallMesh.name='mirror-reflected-stone';wallMesh.position.z=.15;wallMesh.receiveShadow=true;detail.add(wallMesh);
 const fittings=addBathroomDetails(detail,{width:1.5,centerX:0,wallZ:.15,roomHeight,niche,room:{wallBack:true,wallLeft:false,wallRight:false}});
 const satin=new T.MeshStandardMaterial({color:0x9aa29e,metalness:.82,roughness:.23});
 const replaced=new Set();fittings.traverse(o=>{if(o.isMesh&&o.material.metalness===.45){replaced.add(o.material);o.material=satin;}});replaced.forEach(m=>m.dispose());
 const glass=new T.Mesh(new T.BoxGeometry(1.12,2.12,.008),new T.MeshPhysicalMaterial({color:0xc5dcd4,transparent:true,opacity:.055,roughness:.05,metalness:0,envMapIntensity:.6,depthWrite:false}));
 glass.position.set(.08,1.06,.72);detail.add(glass);
 const glassEdge=new T.MeshStandardMaterial({color:0x728b80,metalness:.15,roughness:.2});
 box(detail,.005,2.12,.009,-.48,1.06,.72,glassEdge).castShadow=false;box(detail,1.12,.004,.009,.08,2.12,.72,glassEdge).castShadow=false;
 for(const y of [.28,1.82])box(detail,.035,.048,.023,.64,y,.72,dark);
 // Quiet door/handle on the opposite wall, as in the reference bathrooms.
 const doorMat=new T.MeshStandardMaterial({color:0xc2c3b9,roughness:.66});
 box(detail,.80,2.22,.025,1.19,1.11,.172,dark);box(detail,.77,2.19,.025,1.19,1.105,.19,doorMat);
 for(const x of [.78,1.60])box(detail,.035,2.25,.022,x,1.125,.21,doorMat);
 box(detail,.86,.035,.022,1.19,2.25,.21,doorMat);
 box(detail,.028,.12,.014,.90,1.03,.22,dark);box(detail,.115,.014,.028,.945,1.06,.242,dark);
 // A narrow oak return, rather than a cabinet dominating the product.
 const oakMap=oakTexture(),wood=new T.MeshStandardMaterial({map:oakMap,color:0xb9afa0,roughness:.66});
 box(detail,.38,roomHeight,.025,-1.17,roomHeight/2,.172,dark);
 for(let i=0;i<12;i++)box(detail,.022,roomHeight,.024,-1.345+i*.032,roomHeight/2,.197,wood);
 detail.traverse(o=>o.layers.set(2));
 // Light the wall facing the mirror. The shower's original lighting stays.
 const key=new T.DirectionalLight(0xf2f5f3,2.3);key.position.set(-1.8,3.1,1.1);key.target.position.set(.2,1.1,3.6);key.layers.set(2);
 key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.layers.set(2);Object.assign(key.shadow.camera,{left:-2.4,right:2.4,top:2.8,bottom:-2.5,near:.1,far:9});key.shadow.bias=-.00015;key.shadow.normalBias=.0015;key.shadow.radius=4;reflectionBackground.add(key,key.target);
 const bounce=new T.PointLight(0xe9f0f3,3,5,2);bounce.position.set(1.6,2.65,2.5);bounce.layers.set(2);reflectionBackground.add(bounce);
 // Keep the full-height product clear; a vessel needs room below the mirror
 // for its rim and spout. Scenery moves, never the measured mirror itself.
 if(bottom>.90) {
  const vanity=new T.Group();vanity.name='mirror-background-vanity';architecture.add(vanity);
  const w=Math.min(1.65,Math.max(.78,width*1.12)),top=Math.min(.88,bottom-.25);
  const oak=new T.MeshStandardMaterial({map:oakMap,roughness:.6}),stone=new T.MeshPhysicalMaterial({color:0xe1e3de,roughness:.22,clearcoat:.45,clearcoatRoughness:.2});
  box(vanity,w,.30,.43,0,top-.18,wallZ+.26,oak);
  for(let i=0;i<Math.floor(w/.025);i++)box(vanity,.014,.29,.018,-w/2+.018+i*.025,top-.18,wallZ+.48,oak);
  box(vanity,w+.03,.035,.50,0,top,wallZ+.27,stone);
  const bw=Math.min(.54,w*.65),depth=.31,z=wallZ+.30,basin=new T.Group();basin.name='mirror-background-basin';basin.position.set(0,top+.018,z);vanity.add(basin);
  const rim=roundedRect(bw,depth,.028);rim.holes.push(roundedRect(bw-.026,depth-.026,.02));
  const sides=new T.Mesh(new T.ExtrudeGeometry(rim,{depth:.065,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2,steps:1}),stone);sides.rotation.x=-Math.PI/2;sides.castShadow=true;sides.receiveShadow=true;basin.add(sides);
  const inner=new T.Mesh(new T.ShapeGeometry(roundedRect(bw-.026,depth-.026,.02)),stone);inner.rotation.x=-Math.PI/2;inner.position.y=.006;inner.receiveShadow=true;basin.add(inner);
  const drain=new T.Mesh(new T.CylinderGeometry(.016,.016,.003,32),satin);drain.position.set(0,.009,0);basin.add(drain);
  const faucetY=Math.min(top+.23,bottom-.05),x=-.08;
  const curve=new T.CatmullRomCurve3([new T.Vector3(x,faucetY,wallZ+.015),new T.Vector3(x,faucetY,wallZ+.17),new T.Vector3(x,faucetY-.012,wallZ+.205),new T.Vector3(x,faucetY-.043,wallZ+.215)]);
  const faucet=new T.Mesh(new T.TubeGeometry(curve,32,.013,16,false),dark);faucet.castShadow=true;vanity.add(faucet);
  for(const [px,r,len] of [[x,.032,.01],[.12,.025,.04]]) {const fitting=new T.Mesh(new T.CylinderGeometry(r,r,len,32),dark);fitting.rotation.x=Math.PI/2;fitting.position.set(px,faucetY,wallZ+len/2+.003);vanity.add(fitting);}
  box(vanity,.007,.045,.009,.12,faucetY+.018,wallZ+.048,dark);
  vanity.traverse(o=>o.layers.set(1));
 }
}
