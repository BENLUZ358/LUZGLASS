import * as T from './vendor/three.module.js';
import {roundedShape} from './glass.js';
const box=(w,h,d,material)=>new T.Mesh(new T.BoxGeometry(w,h,d),material);
const plate=(w,h,d,r,material)=>{
  const mesh=new T.Mesh(new T.ExtrudeGeometry(roundedShape(w,h,r),{depth:d,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.001,bevelThickness:.001}),material);
  mesh.position.set(-w/2,-h/2,0);return mesh;
};
const gasketMaterial=()=>new T.MeshStandardMaterial({color:0x222624,roughness:.85});
// the two plates that hold the glass. `r` is the corner: a hinge's plates are near square-cornered, a bracket's round (Ben,
// 4.11, from the catalogue photos: "זה חייב להיות מובן בהדמיה שזה זווית וזה ציר")
function clamp(w,height,thick,material,r=.007) {
  const group=new T.Group();
  const gasket=gasketMaterial();
  for(const z of [-.0015,thick+.0002]){const pad=plate(w-.004,height-.004,.001,Math.min(r,.006),gasket);pad.position.z=z;group.add(pad);}
  for(const z of [-.009,thick+.001]){const p=plate(w,height,.008,r,material);p.position.z=z;group.add(p);}
  for(const x of [-w*.28,w*.28]) {
    const screw=new T.Mesh(new T.CylinderGeometry(.0028,.0028,.0015,20),material);
    screw.rotation.x=Math.PI/2;screw.position.set(x,0,thick+.011);group.add(screw);
    const slot=box(.003,.00045,.0003,gasket);slot.position.set(x,0,thick+.012);group.add(slot);
  }
  return group;
}
// a hinge's knuckle: a round barrel along the hinge line, standing proud of the plates on both faces, with caps — the one
// thing a bracket never has. Centred on the hinge line (x 0), through the glass's middle.
function knuckle(height,thick,material) {
  const group=new T.Group();group.name='hinge-knuckle';
  const reach=thick/2+.009+.006;                       // past the outer face of the plates
  for(const side of [-1,1]) {
    const rod=new T.Mesh(new T.CylinderGeometry(.008,.008,height+.012,32),material);
    rod.position.z=thick/2+side*reach;group.add(rod);
    for(const end of [-1,1]) {
      const cap=new T.Mesh(new T.CylinderGeometry(.0084,.0084,.002,32),material);
      cap.position.set(0,end*(height/2+.007),thick/2+side*reach);group.add(cap);
    }
  }
  const gap=box(.0016,height,thick+.024,gasketMaterial());gap.name='hinge-gap';gap.position.z=thick/2;group.add(gap);
  return group;
}
// what is screwed to the wall: a flat plate on the wall's face (across the glass's plane), its screws showing
function wallPlate(w,height,thick,material,screws,hole=.0032) {
  const group=new T.Group();
  const p=box(.004,height,w,material);p.position.z=thick/2;group.add(p);
  const dark=gasketMaterial();
  for(const y of screws) {
    const mark=new T.Mesh(new T.CylinderGeometry(hole,hole,.0012,24),dark);
    mark.rotation.z=Math.PI/2;mark.position.set(.0026,y,thick/2+w*.26);group.add(mark);
  }
  return group;
}
function cylinderBetween(a,b,r,material) {
  const delta=new T.Vector3().subVectors(b,a);
  const mesh=new T.Mesh(new T.CylinderGeometry(r,r,delta.length(),24),material);
  mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return mesh;
}
function wallInset(h,pane) {
  const path=pane.edges?.[h.edge];
  if(!path)return (h.edge==='right'?pane.widthMm-h.xMm:h.xMm)/1000;
  const contacts=[];
  for(let i=1;i<path.length;i++) {
    const [a,b]=[path[i-1],path[i]];
    if(h.yMm<Math.min(a[1],b[1])||h.yMm>Math.max(a[1],b[1]))continue;
    const x=a[1]===b[1]?Math.max(Math.min(a[0],b[0]),Math.min(Math.max(a[0],b[0]),h.xMm)):
      a[0]+(b[0]-a[0])*(h.yMm-a[1])/(b[1]-a[1]);
    const distance=h.edge==='right'?x-h.xMm:h.xMm-x;
    if(distance>=-1e-7)contacts.push(Math.max(0,distance));
  }
  if(!contacts.length)throw new Error('לפרזול קיר חסר מפגש עם פאת הזכוכית בגובה העוגן');
  return Math.min(...contacts)/1000;
}
// A call draws only its supplied pane/edge. Scene assembly owns multi-pane seals.
export function hardwareMesh(h,pane,material,seals) {
  const g=new T.Group();g.name=`hardware:${h.type}:${h.variant}`;g.userData.renderHardware=true;
  const thick=pane.thicknessMm/1000, inward=h.edge==='right'?-1:1;
  if(h.type==='hinge'||h.type==='bracket') {
    const hinge=h.type==='hinge',prima=h.variant==='prima',floor=h.variant==='floor';
    // a hinge: big plates and a knuckle; a bracket: a smaller square, no knuckle — to the wall an L with one hole
    // (Ben, 4.11, the catalogue photos of "זווית לקיר 90" and the hinges)
    const w=hinge?(h.variant==='harmonica'?.045:.06):.045;
    const height=hinge?(h.variant==='harmonica'?.055:.07):.045;
    const r=prima?.009:.003;
    const body=clamp(w,height,thick,material,r);body.name='glass-body';
    if(prima)body.position.y=(h.edge==='top'?-1:1)*(height/2+.001);
    else if(!floor)body.position.x=inward*(w/2+.001);
    g.add(body);
    if(prima) {
      const pin=new T.Mesh(new T.CylinderGeometry(.006,.006,.03,24),material);
      pin.name='prima-pin';pin.position.set(0,(h.edge==='top'?1:-1)*.015,thick/2);g.add(pin);
    } else if(floor) {
      const distance=h.yMm/1000;
      const foot=box(.05,.006,.04,material);foot.name='floor-foot';foot.position.set(0,-distance-.003,thick/2);g.add(foot);
      if(distance>0) {
        const stem=box(.012,distance,.012,material);stem.name='floor-stem';
        stem.position.set(0,-distance/2,thick/2);g.add(stem);
      }
    } else {
      if(hinge)g.add(knuckle(height,thick,material));
      if(h.variant==='wall') {
        // Reach the pane edge from an explicit inset anchor, without relocating it.
        const distance=wallInset(h,pane);
        // the half on the wall, one group about the hinge's own line, so an opening door leaves it on the wall
        const half=new T.Group();half.name='hinge-half';half.userData.halfBase=0;g.add(half);
        // a hinge reaches the wall with a full-height leaf; a bracket's two plates run on, hugging the glass, to its leg
        // on the wall — one L, as the catalogue's "זווית לקיר"
        const reach=distance+.025;
        let wing;
        if(hinge){wing=box(reach,height,.012,material);wing.position.set(-inward*reach/2,0,thick/2);}
        else {
          wing=new T.Group();
          for(const z of [-.005,thick+.005]){const p=box(reach,height,.008,material);p.position.set(-inward*reach/2,0,z);wing.add(p);}
        }
        wing.name='wall-wing';half.add(wing);
        const foot=wallPlate(hinge?.05:.05,height,thick,material,hinge?[-height*.28,height*.28]:[0],hinge?.0032:.007);
        foot.name='wall-plate';foot.scale.x=inward;foot.position.x=-inward*(distance+.023);half.add(foot);
      } else {
        const wing=new T.Group();wing.name='hinged-wing';
        const other=clamp(w,height,thick,material,r);other.position.x=-inward*(w/2+.001);wing.add(other);
        if(h.variant==='gg-90'||h.variant==='harmonica')wing.rotation.y=(h.angleDeg??(h.variant==='gg-90'?90:0))*Math.PI/180;
        wing.userData.halfBase=wing.rotation.y;   // the half on the other glass: an opening door turns it back by this much
        g.add(wing);
      }
    }
  } else if(h.type==='handle') {
    if(h.variant==='knob') {
      for(const z of [-.022,thick+.022]) {
        const knob=new T.Mesh(new T.CylinderGeometry(.016,.015,.022,48),material);knob.rotation.x=Math.PI/2;knob.position.z=z;g.add(knob);
        const neck=new T.Mesh(new T.CylinderGeometry(.007,.007,.013,24),material);neck.rotation.x=Math.PI/2;neck.position.z=z<0?-.005:thick+.005;g.add(neck);
      }
    } else {
      const anchors=h.anchors.map(a=>new T.Vector3((a.xMm-h.xMm)/1000,(a.yMm-h.yMm)/1000,0));
      for(const side of [-1,1]) {
        const face=side<0?0:thick,z=face+side*.025;
        for(const a of anchors) {
          const post=cylinderBetween(new T.Vector3(a.x,a.y,face),new T.Vector3(a.x,a.y,z),.006,material);
          post.name='handle-post';g.add(post);
        }
        const [a,b]=anchors.map(p=>new T.Vector3(p.x,p.y,z));
        let bar;
        if(h.variant==='flat'&&anchors.length===1) {
          bar=box(.06,.03,.01,material);bar.position.copy(a);
        } else if(h.variant==='flat') {
          bar=box(.03,a.distanceTo(b),.01,material);bar.position.copy(a).add(b).multiplyScalar(.5);
          bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3().subVectors(b,a).normalize());
        } else bar=cylinderBetween(a,b,.008,material);
        bar.name='handle-bar';g.add(bar);
      }
    }
  } else if(h.type==='seal') {
    const mat=new T.MeshStandardMaterial({color:seals==='shahor'?0x222222:0xd7e1df,transparent:true,opacity:seals==='shahor'?1:.36,roughness:.18});
    const width=pane.widthMm/1000,height=pane.heightMm/1000,horizontal=h.edge==='bottom';
    const path=pane.edges?.[h.edge];
    if(path) {
      for(let i=1;i<path.length;i++) {
        const a=new T.Vector3(path[i-1][0]/1000,path[i-1][1]/1000,thick/2);
        const b=new T.Vector3(path[i][0]/1000,path[i][1]/1000,thick/2);
        const bar=box(.011,a.distanceTo(b),.012,mat);
        bar.position.copy(a).add(b).multiplyScalar(.5);
        bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3().subVectors(b,a).normalize());g.add(bar);
      }
    } else {
      const bar=box(horizontal?width:.011,horizontal?.016:height,.012,mat);g.add(bar);
      g.position.set(horizontal?width/2:(h.edge==='left'?.003:width-.003),horizontal?.008:height/2,thick/2);
    }
  } else throw new Error('פריט פרזול אינו נתמך');
  if(h.type!=='seal')g.position.set(h.xMm/1000,h.yMm/1000,0);
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}
