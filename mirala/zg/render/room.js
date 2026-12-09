import * as T from './vendor/three.module.js';
import {nicheLayout,addBathroomDetails} from './room-details.js';
import {notchWallGeometry} from './notch-wall.js';
import {mirrorRoomDetails,mirrorStoneTexture} from './mirror-room.js';

// Neutral room architecture/styling only. Never added to the quoted shower hardware.
// All procedural textures are deterministic and local; tile dimensions are in metres.
function stoneTexture(floor) {
  const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d');
  ctx.fillStyle=floor?'#b7b3a9':'#d4d0c6';ctx.fillRect(0,0,c.width,c.height);
  const wash=ctx.createLinearGradient(0,0,1024,512);wash.addColorStop(0,'rgba(255,255,255,.14)');wash.addColorStop(.5,'rgba(156,148,131,.04)');wash.addColorStop(1,'rgba(255,255,255,.07)');
  ctx.fillStyle=wash;ctx.fillRect(0,0,1024,512);
  const cloud=(x,y,r,a)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(104,91,69,${a})`);g.addColorStop(1,'rgba(104,91,69,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);};
  for(let i=0;i<26;i++)cloud((i*173)%1024,(i*97)%512,70+(i*31)%160,.018+(i%4)*.011);
  // Fine pores and soft mineral veins, without repeating high-contrast marble stripes.
  for(let y=0;y<512;y+=3)for(let x=0;x<1024;x+=3){const a=.009+.02*(.5+.5*Math.sin(x*12.3+y*7.13));ctx.fillStyle=`rgba(78,68,53,${a})`;ctx.fillRect(x,y,1.2,1.2);}
  for(let i=0;i<14;i++){
    ctx.beginPath();const y=35+i*62;
    ctx.moveTo(0,y);ctx.bezierCurveTo(210,y+48*Math.sin(i*2),680,y-70*Math.cos(i),1024,y+18);
    ctx.strokeStyle=`rgba(121,112,94,${i%3===0?.12:.055})`;ctx.lineWidth=i%3===0?1.3:3;ctx.stroke();
  }
  ctx.fillStyle='rgba(98,93,84,.20)';ctx.fillRect(0,0,2,512);ctx.fillRect(0,0,1024,2);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;
  return texture;
}
export function buildBathroom(scene,{product,background='bathroom',width,centerX,top,bottom=0,wallZ,room,ceilingHeight,panes=[]}) {
  // Focused (the live view of a shower by its space): the same floor and stone walls, only the walls the glass meets.
  // The camera sees no niche, fittings, ceiling, light strip or window, so the eye stays on the shower.
  const focused=product==='shower'&&background==='focused';
  const architecture=new T.Group();architecture.name=focused?'focused-room':'bathroom-background';scene.add(architecture);
  const roomHeight=ceilingHeight??(product==='mirror'?Math.max(3,top+.55):Math.max(2.6,top+.24)),span=Math.max(6,width+3),floorLength=7;
  const wallTexture=product==='mirror'?mirrorStoneTexture():stoneTexture(false),floorTexture=product==='mirror'?mirrorStoneTexture(true):stoneTexture(true);
  const niche=nicheLayout(width,centerX);
  let surfaces=0;
  const surface=(w,h,x,y,z,rx=0,ry=0,floor=false)=>{
    const tex=(floor?floorTexture:wallTexture).clone();tex.repeat.set(w/1.2,h/.6);
    tex.offset.set((x-w/2)/1.2,((floor?z:y)-h/2)/.6);
    const mat=new T.MeshStandardMaterial({map:tex,...(product==='mirror'?{}:{bumpMap:tex,bumpScale:.0012}),roughness:floor?.38:.7,metalness:0});
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0);mesh.receiveShadow=true;
    mesh.layers.set(1);architecture.add(mesh);surfaces++;return mesh;
  };
  surface(span,floorLength,centerX,0,.9,-Math.PI/2,0,true);
  if(product==='mirror')surface(span,roomHeight,centerX,roomHeight/2,wallZ);
  else if(focused&&room.wallBack)surface(span,roomHeight,centerX,roomHeight/2,wallZ).material.color.set(0xe3e1dc);
  else if(room.wallBack) {
    // Four wall panels leave an actual opening for the recessed niche.
    const {x,y,w,h}=niche,left=centerX-span/2,right=centerX+span/2;
    const wall=(pw,ph,px,py)=>{const m=surface(pw,ph,px,py,wallZ);m.material.color.set(0xe3e1dc);};
    wall(x-w/2-left,roomHeight,(left+x-w/2)/2,roomHeight/2);
    wall(right-x-w/2,roomHeight,(right+x+w/2)/2,roomHeight/2);
    wall(w,y-h/2,x,(y-h/2)/2);
    wall(w,roomHeight-y-h/2,x,(roomHeight+y+h/2)/2);
  }
  if(product==='shower'&&room.wallBack) {
    // Background contact shading: diffuse ambient light falls off at wall returns and floor.
    const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');
    const shade=(x0,y0,x1,y1,rect)=>{const g=ctx.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,'rgba(47,39,26,.26)');g.addColorStop(1,'rgba(47,39,26,0)');ctx.fillStyle=g;ctx.fillRect(...rect);};
    if(room.wallLeft)shade(0,0,100,0,[0,0,100,512]);
    if(room.wallRight)shade(512,0,412,0,[412,0,100,512]);
    shade(0,512,0,452,[0,452,512,60]);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const contact=new T.Mesh(new T.PlaneGeometry(width,roomHeight),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    contact.position.set(centerX,roomHeight/2,wallZ+.002);contact.layers.set(1);architecture.add(contact);
  }
  // Focused: the ceiling, light strip and opposite wall/window stay for reflections and the environment only (layer 2,
  // never seen by the camera), so glass and metal reflect the same room as the quote's picture.
  const ceiling=new T.Mesh(new T.PlaneGeometry(span,7),new T.MeshStandardMaterial({color:product==='mirror'?0xd5d2ca:0xf4f1e9,roughness:1}));
  ceiling.position.set(centerX,roomHeight,.8);ceiling.rotation.x=Math.PI/2;ceiling.layers.set(focused?2:1);architecture.add(ceiling);surfaces++;
  if(product==='shower') {
    // Continue the existing tiled wall into each real glass notch. A pane-local
    // body follows corner rotations; it is background, never priced hardware.
    for(const p of panes){
      const geometry=notchWallGeometry(p,Math.abs(wallZ));if(!geometry)continue;
      const tex=wallTexture.clone();tex.repeat.set(1,1);
      const material=new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.0012,color:0xe3e1dc,roughness:.7});
      const block=new T.Mesh(geometry,material);block.name=`notch-wall:${p.id}`;
      block.position.set(p.placement.x/1000,p.placement.bottomMm/1000,p.placement.z/1000);
      block.rotation.y=p.placement.rotationDeg*Math.PI/180;
      block.castShadow=true;block.receiveShadow=true;block.layers.set(1);architecture.add(block);surfaces++;
    }
    const left=centerX-width/2-.006,right=centerX+width/2+.006;
    if(room.wallLeft){surface(-wallZ+.02,roomHeight,left,roomHeight/2,wallZ/2,0,Math.PI/2);surface((span-width)/2,roomHeight,left-(span-width)/4,roomHeight/2,-.016);}
    if(room.wallRight){surface(-wallZ+.02,roomHeight,right,roomHeight/2,wallZ/2,0,-Math.PI/2);surface((span-width)/2,roomHeight,right+(span-width)/4,roomHeight/2,-.016);}
    // Subtle floor/wall junction shadows are background architecture, not added hardware.
    if(room.wallBack){const join=new T.Mesh(new T.BoxGeometry(width,.007,.008),new T.MeshBasicMaterial({color:0x8f887c}));join.position.set(centerX,.004,wallZ+.003);join.layers.set(1);architecture.add(join);}
  }
  // Opposite wall and large soft window, reflected by glass/mirror. Back faces are invisible to the outside camera.
  const opposite=surface(span,roomHeight,centerX,roomHeight/2,3.6,0,Math.PI);
  // The camera can sit outside this wall. Its two-sided window frame must be
  // available to reflections/environment only, never become a foreground post.
  const reflectionBackground=new T.Group();reflectionBackground.name='reflection-background';architecture.add(reflectionBackground);
  opposite.layers.set(2);reflectionBackground.add(opposite);
  // The wall behind the camera has diffuse room illumination; avoid a black reflection
  // caused by the main window light falling on its rear side.
  if(product==='mirror')opposite.material.color.set(0xbdbbb8);
  else {
  const old=opposite.material;opposite.material=new T.MeshBasicMaterial({map:old.map,color:0xcac4b9});old.dispose();
  const windowWidth=1.6,windowHeight=1.85,windowX=centerX-.9,windowY=1.55;
  const windowGroup=new T.Group();windowGroup.position.set(windowX,windowY,3.565);windowGroup.rotation.y=Math.PI;
  const frameMat=new T.MeshStandardMaterial({color:0x454744,roughness:.5});
  const daylight=document.createElement('canvas');daylight.width=256;daylight.height=384;const sky=daylight.getContext('2d');
  const skyWash=sky.createLinearGradient(0,0,0,384);skyWash.addColorStop(0,'#b6cad5');skyWash.addColorStop(.62,'#eef1ed');skyWash.addColorStop(1,'#c9d0c3');sky.fillStyle=skyWash;sky.fillRect(0,0,256,384);
  const soft=sky.createRadialGradient(95,100,0,95,100,230);soft.addColorStop(0,'rgba(255,255,255,.45)');soft.addColorStop(1,'rgba(255,255,255,0)');sky.fillStyle=soft;sky.fillRect(0,0,256,384);
  const daylightMap=new T.CanvasTexture(daylight);daylightMap.colorSpace=T.SRGBColorSpace;
  const windowPane=new T.Mesh(new T.PlaneGeometry(windowWidth,windowHeight),new T.MeshBasicMaterial({map:daylightMap,color:new T.Color(1.8,1.8,1.8)}));windowGroup.add(windowPane);
  for(const [x,y,w,h] of [[-windowWidth/2,0,.04,windowHeight],[windowWidth/2,0,.04,windowHeight],[0,-windowHeight/2,windowWidth,.04],[0,windowHeight/2,windowWidth,.04],[0,0,.025,windowHeight]]){
    const frame=new T.Mesh(new T.BoxGeometry(w,h,.025),frameMat);frame.position.set(x,y,.015);windowGroup.add(frame);
  }
  windowGroup.traverse(o=>o.layers.set(2));reflectionBackground.add(windowGroup);
  }
  // Thin ceiling light: gives metal a clean longitudinal highlight, rather than a flat colour.
  const lightStrip=new T.Mesh(new T.PlaneGeometry(Math.min(width*.85,1.5),.035),new T.MeshBasicMaterial({color:new T.Color(0xfff4de).multiplyScalar(3)}));
  lightStrip.position.set(centerX,roomHeight-.014,wallZ/2);lightStrip.rotation.x=Math.PI/2;lightStrip.layers.set(focused?2:1);architecture.add(lightStrip);
  if(product==='shower'&&!focused)addBathroomDetails(architecture,{width,centerX,wallZ,roomHeight,niche,room});
  else if(product==='mirror')mirrorRoomDetails(architecture,reflectionBackground,{width,bottom,wallZ,roomHeight,opposite});
  scene.userData.roomSurfaceCount=surfaces;
  return architecture;
}
