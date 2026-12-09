import * as T from './vendor/three.module.js';
import {Reflector} from './vendor/Reflector.js';
import {mirrorOutline} from '../domain/mirror-outline.js';
export function mirrorShape(m) {
  const points=mirrorOutline(m),s=new T.Shape();
  s.moveTo(points[0].x/1000,points[0].y/1000);
  for(const p of points.slice(1))s.lineTo(p.x/1000,p.y/1000);
  s.closePath();return s;
}
// Uniform physical scale: a wide model must not stretch the halo's radius.
export function mirrorWallTexture(m,{light=true}={}) {
  const pad=110,px=Math.min(2,1536/Math.max(m.widthMm+pad*2,m.heightMm+pad*2));
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil((m.widthMm+pad*2)*px);canvas.height=Math.ceil((m.heightMm+pad*2)*px);
  const ctx=canvas.getContext('2d'),points=mirrorOutline(m);
  ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo']((p.x+pad)*px,(m.heightMm-p.y+pad)*px));ctx.closePath();
  const colors={warm:'255,218,158',neutral:'255,255,255',cool:'228,240,255'};
  ctx.fillStyle=light?`rgb(${colors[m.ledColor]})`:'#24211e';
  for(const [radius,alpha] of (light?[[9,1],[30,1],[70,.65]]:[[18,.30],[35,.15]])){
    ctx.shadowColor=light?`rgba(${colors[m.ledColor]},${alpha})`:`rgba(27,24,20,${alpha})`;
    ctx.shadowBlur=radius*px;ctx.shadowOffsetY=light?0:5*px;ctx.fill();
  }
  ctx.globalCompositeOperation='destination-out';ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.fill();
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.userData={padMm:pad,pxPerMm:px,outline:points};
  return {texture,width:(m.widthMm+pad*2)/1000,height:(m.heightMm+pad*2)/1000};
}
export function addMirror(scene,m,wallZ) {
  const group=new T.Group();group.name='mirror-product';group.position.set(-m.widthMm/2000,m.mountHeightMm/1000,wallZ+(m.standoffMm??25)/1000);  // MIRALA: standoffMm (מודבקת 3, צפה 25)
  const shape=mirrorShape(m),material=new T.MeshStandardMaterial({color:({'מראה':0xdce7e4,'מראה אפורה':0x7e8989,'מראה ברונזה':0xb49b78})[m.type],metalness:1,roughness:.08,envMapIntensity:1});
  const face=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:m.thicknessMm/1000,bevelEnabled:false}),material);
  face.name='mirror-edge';face.castShadow=true;group.add(face);
  // Overlay's neutral midpoint is 0.5 in LINEAR space, not sRGB #808080.
  const tint=({'מראה':[.47,.47,.47],'מראה אפורה':[.32,.32,.33],'מראה ברונזה':[.49,.39,.29]})[m.type];
  const reflection=new Reflector(new T.ShapeGeometry(shape),{textureWidth:1024,textureHeight:1024,color:new T.Color(...tint),clipBias:.0003});
  reflection.name='mirror-reflector';reflection.camera.layers.set(1);reflection.camera.layers.enable(2);reflection.position.z=m.thicknessMm/1000+.0005;group.add(reflection);scene.add(group);
  // A restrained polished glint follows the true perimeter, including private
  // outlines. No frame or bevel is added to the source dimensions.
  const perimeter=mirrorOutline(m).map(p=>new T.Vector3(p.x/1000,p.y/1000,m.thicknessMm/1000+.0006));
  const glint=new T.LineLoop(new T.BufferGeometry().setFromPoints(perimeter),new T.LineBasicMaterial({color:({'מראה':0xd5e0df,'מראה אפורה':0xa6b8b7,'מראה ברונזה':0xcbbd9e})[m.type],transparent:true,opacity:.28}));glint.name='mirror-polished-edge';group.add(glint);
  for(const light of [false,...(m.led?[true]:[])]) {
    const {texture,width,height}=mirrorWallTexture(m,{light});
    const wall=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false,
      color:light?new T.Color(1.35,1.35,1.35):0xffffff,blending:light?T.AdditiveBlending:T.NormalBlending,opacity:light?.95:1}));
    wall.name=light?'mirror-wall-halo':'mirror-contact-shadow';
    wall.position.set(0,m.mountHeightMm/1000+m.heightMm/2000,wallZ+(light?.003:.002));
    wall.layers.set(1);scene.add(wall);
  }
  return group;
}
