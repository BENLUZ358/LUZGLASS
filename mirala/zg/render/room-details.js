import * as T from './vendor/three.module.js';

// Room styling only: never part of payload hardware or the quoted product.
export function nicheLayout(width,centerX) {
  return {x:centerX-width*.23,y:1.32,w:Math.min(.52,width*.38),h:.30};
}
export function addBathroomDetails(parent,{width,centerX,wallZ,roomHeight,niche,room}) {
  const details=new T.Group();details.name='bathroom-styling';details.userData.backgroundOnly=true;parent.add(details);
  const metal=new T.MeshStandardMaterial({color:0x707773,metalness:.45,roughness:.45});
  const stone=new T.MeshStandardMaterial({color:0xa9a496,roughness:.8});
  const wood=new T.MeshStandardMaterial({color:0x9d7550,roughness:.72});
  // Decorative fittings stay visually quiet: the quoted product casts the main shadows.
  const add=(mesh,x,y,z)=>{mesh.position.set(x,y,z);mesh.castShadow=false;mesh.receiveShadow=true;mesh.layers.set(1);details.add(mesh);return mesh;};
  const box=(w,h,d,mat,x,y,z)=>add(new T.Mesh(new T.BoxGeometry(w,h,d),mat),x,y,z);
  const tube=(a,b,r,mat=metal)=>{const delta=new T.Vector3().subVectors(b,a);const mesh=new T.Mesh(new T.CylinderGeometry(r,r,delta.length(),24),mat);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());return add(mesh,...a.clone().add(b).multiplyScalar(.5).toArray());};
  if(room.wallBack) {
    const {x,y,w,h}=niche,depth=.12;
    box(w,h,.008,stone,x,y,wallZ-depth);
    box(.012,h,depth,stone,x-w/2,y,wallZ-depth/2);box(.012,h,depth,stone,x+w/2,y,wallZ-depth/2);
    box(w,.012,depth,stone,x,y-h/2,wallZ-depth/2);box(w,.012,depth,stone,x,y+h/2,wallZ-depth/2);
    const glowMat=new T.MeshBasicMaterial({color:new T.Color(0xffe0a1).multiplyScalar(2)});
    box(w-.025,.007,.025,glowMat,x,y+h/2-.015,wallZ-.035);
    const lamp=new T.PointLight(0xffdba0,.7,.75,2);lamp.position.set(x,y+h/2-.035,wallZ-.055);lamp.layers.enable(1);details.add(lamp);
    // Unbranded cosmetic bottles provide scale, no text or product logos.
    for(const [offset,bh,color] of [[-.11,.17,0x8d795a],[0,.13,0xe3ded2],[.10,.16,0x6c766c]]) {
      const mat=new T.MeshStandardMaterial({color,roughness:.45});const bx=x+offset*(w/.52),by=y-h/2+.014+bh/2;
      add(new T.Mesh(new T.CylinderGeometry(.022,.025,bh,24),mat),bx,by,wallZ-.06);
      box(.018,.017,.018,metal,bx,by+bh/2+.007,wallZ-.06);
    }
    const sx=centerX+width*.23,headY=roomHeight-.34,headZ=wallZ+.47;
    tube(new T.Vector3(sx,headY+.025,wallZ+.025),new T.Vector3(sx,headY+.025,headZ),.013);
    add(new T.Mesh(new T.CylinderGeometry(.022,.022,.014,32),metal),sx,headY+.025,wallZ+.014).rotation.x=Math.PI/2;
    const radius=Math.min(.135,width*.16);
    add(new T.Mesh(new T.CylinderGeometry(radius,radius,.012,64),metal),sx,headY,headZ);
    const nozzles=new T.MeshStandardMaterial({color:0x777b74,roughness:.9});
    for(let ix=-3;ix<=3;ix++)for(let iz=-3;iz<=3;iz++)if(ix*ix+iz*iz<=10)add(new T.Mesh(new T.CylinderGeometry(.002,.002,.0025,6),nozzles),sx+ix*radius/4,headY-.008,headZ+iz*radius/4);
    box(.075,.21,.013,metal,sx,1.12,wallZ+.014);
    for(const y of [1.065,1.18]){const knob=add(new T.Mesh(new T.CylinderGeometry(.019,.019,.036,32),metal),sx,y,wallZ+.036);knob.rotation.x=Math.PI/2;box(.008,.04,.009,metal,sx,y+.012,wallZ+.057);}
    // Hand shower and flexible hose, part of the neutral room scenery.
    const hx=sx+Math.min(.19,width*.12);
    tube(new T.Vector3(hx,1.16,wallZ+.045),new T.Vector3(hx,1.48,wallZ+.06),.013);
    const hoseCurve=new T.CatmullRomCurve3([new T.Vector3(hx,1.16,wallZ+.045),new T.Vector3(hx+.03,.62,wallZ+.10),new T.Vector3(sx+.03,.65,wallZ+.07),new T.Vector3(sx,1.0,wallZ+.04)]);
    add(new T.Mesh(new T.TubeGeometry(hoseCurve,48,.005,8,false),metal),0,0,0);
    const drainW=Math.min(width*.55,.65);box(drainW,.003,.055,metal,centerX,.004,wallZ+.20);
    const dark=new T.MeshBasicMaterial({color:0x171a19});for(let i=-1;i<=1;i++)box(drainW-.025,.001,.003,dark,centerX,.006,wallZ+.20+i*.012);
  }
  if(room.wallRight) {
    // Narrow oak accent outside the opening; never obscures the supplied glass.
    const x=centerX+width/2+.30;
    const backing=new T.MeshStandardMaterial({color:0x67523e,roughness:.9});box(.42,roomHeight,.018,backing,x,roomHeight/2,-.007);
    for(let i=0;i<12;i++)box(.023,roomHeight,.025,wood,x-.19+i*.034,roomHeight/2,.013);
  }
  if(room.wallLeft) {
    const x=centerX-width/2-.34;
    // Linen towel on a slim rail brings the room into a familiar human scale.
    tube(new T.Vector3(x-.16,1.18,.035),new T.Vector3(x+.16,1.18,.035),.009);
    const linen=new T.MeshStandardMaterial({color:0xece8df,roughness:1});
    const cloth=new T.PlaneGeometry(.25,.53,24,28);const p=cloth.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,.006*Math.sin(p.getX(i)*110)+.004*Math.cos(p.getY(i)*22));cloth.computeVertexNormals();
    add(new T.Mesh(cloth,linen),x,.925,.054);
  }
  return details;
}
