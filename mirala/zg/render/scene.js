import * as T from './vendor/three.module.js';
import {glassMaterial,metalMaterial,paneGeometry} from './glass.js';
import {hardwareMesh} from './hardware.js';
import {addMirror} from './mirror.js';
import {buildBathroom} from './room.js';
import {glassReflection} from './reflections.js';
import {validateNotchWalls} from './notch-wall.js';
import {doorPoses,hingeHalfTurn} from '../domain/door-motion.js';

export function buildScene(payload,options) {
  validateNotchWalls(payload);
  const scene=new T.Scene();scene.background=new T.Color(0xe6e2da);
  const target=new T.Group();scene.add(target);
  let width,height,centerX,bottom,top,wallZ;
  if(payload.product==='shower') {
    const lo=Math.min(...payload.panes.map(p=>p.placement.x))/1000;
    const hi=Math.max(...payload.panes.map(p=>p.placement.x+p.widthMm))/1000;
    width=hi-lo;centerX=(hi+lo)/2;bottom=0;top=Math.max(...payload.panes.map(p=>p.heightMm+p.placement.bottomMm))/1000;height=top;wallZ=-1.1;
    const metal=metalMaterial(payload.finish),groups=new Map();
    for(const p of payload.panes) {
      const group=new T.Group();group.position.set(p.placement.x/1000,p.placement.bottomMm/1000,p.placement.z/1000);group.rotation.y=p.placement.rotationDeg*Math.PI/180;
      // Shared hinges straddle two panes, even though the catalogue unit has
      // one owner. Project nearby mounts into each pane's optical coordinates
      // so screen-space lens spread cannot duplicate a foreground fitting.
      const anchors=payload.hardware.flatMap(h=>{
        const owner=payload.panes.find(a=>a.id===h.paneId);if(!owner)return [];
        return (h.anchors??[h]).filter(a=>Number.isFinite(a.xMm)&&Number.isFinite(a.yMm)).map(a=>{
          const at=new T.Vector3(a.xMm/1000,a.yMm/1000,0).applyAxisAngle(new T.Vector3(0,1,0),owner.placement.rotationDeg*Math.PI/180);
          at.add(new T.Vector3(owner.placement.x/1000,owner.placement.bottomMm/1000,owner.placement.z/1000));
          at.sub(group.position).applyAxisAngle(new T.Vector3(0,1,0),-group.rotation.y);
          return {xMm:at.x*1000,yMm:at.y*1000,z:at.z};
        }).filter(a=>Math.abs(a.z)<.11&&a.xMm> -110&&a.xMm<p.widthMm+110);
      });
      const glass=new T.Mesh(paneGeometry(p),glassMaterial(p.glass.type,p.thicknessMm,anchors));glass.name=`pane:${p.id}`;group.add(glass);
      // Real extrusion edges include every hole and notch. A polished edge has
      // more contrast than the face; keep its true coordinates and thickness.
      const edge=new T.LineSegments(new T.EdgesGeometry(glass.geometry),new T.LineBasicMaterial({color:p.glass.type==='קליר'?0x587b76:0x416557,transparent:true,opacity:.72}));group.add(edge);
      const reflection=glassReflection(p);if(reflection)group.add(reflection);
      target.add(group);groups.set(p.id,{p,group});
    }
    // what an opening door moves (poseDoors): each pane's group, a shared seal's piece on it, a hinge's other half
    const doors={payload,panes:[...groups.values()].map(({p,group})=>({id:p.id,objects:[group]})),halves:[]};
    const carried=id=>doors.panes.find(x=>x.id===id).objects;
    for(const h of payload.hardware){
      if(h.segments){
        const unit=new T.Group();unit.name=`hardware:${h.type}:${h.variant}`;unit.userData.renderHardware=true;
        for(const segment of h.segments){const {p,group}=groups.get(segment.paneId),part=hardwareMesh({...h,...segment,segments:undefined},p,metal,payload.seals);part.userData.renderHardware=false;
          const placement=new T.Group();placement.position.copy(group.position);placement.rotation.copy(group.rotation);placement.add(part);unit.add(placement);carried(segment.paneId).push(placement);}
        target.add(unit);
      } else {
        const {p,group}=groups.get(h.paneId),mesh=hardwareMesh(h,p,metal,payload.seals);group.add(mesh);
        const half=mesh.getObjectByName('hinged-wing')??mesh.getObjectByName('hinge-half');if(half&&h.type==='hinge')doors.halves.push({h,half});
      }
    }
    scene.userData.hardwareCount=payload.hardware.length;
    scene.userData.doors=doors;
  } else {
    const m=payload.mirror;width=m.widthMm/1000;height=m.heightMm/1000;centerX=0;bottom=m.mountHeightMm/1000;top=bottom+height;wallZ=-.12;
    target.add(addMirror(scene,m,wallZ));scene.userData.hardwareCount=0;
  }
  let centerZ=0,depth=0;const corner=payload.product==='shower'&&(payload.corners?.length??0)>0;
  if(corner){target.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(target);width=bounds.max.x-bounds.min.x;centerX=(bounds.min.x+bounds.max.x)/2;centerZ=(bounds.min.z+bounds.max.z)/2;depth=bounds.max.z-bounds.min.z;wallZ=bounds.min.z-(payload.room.wallRight?.012:.30);}
  // Prima pins mount to the ceiling: adapt the illustrative room, never move the source glass.
  const ceilingHeight=payload.hardware?.some(h=>h.variant==='prima')?top+.025:undefined;
  buildBathroom(scene,{product:payload.product,background:options.background,width,centerX,top,bottom,wallZ,ceilingHeight,panes:payload.panes,room:corner?{...payload.room,wallRight:false}:payload.room});
  const hemi=new T.HemisphereLight(0xf4f7ff,0x958670,.65);hemi.layers.enable(1);hemi.layers.enable(2);scene.add(hemi);
  const sun=new T.DirectionalLight(0xfff5e6,1.7);sun.position.set(centerX-2.5,4,3);sun.target.position.set(centerX,1,-.6);sun.layers.enable(1);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.layers.enable(1);
  sun.shadow.camera.left=-3;sun.shadow.camera.right=3;sun.shadow.camera.top=4;sun.shadow.camera.bottom=-3;sun.shadow.bias=-.0001;sun.shadow.normalBias=.002;sun.shadow.radius=5;scene.add(sun,sun.target);
  const fill=new T.DirectionalLight(0xe7efff,.30);fill.position.set(centerX+2,2,.5);fill.layers.enable(1);fill.layers.enable(2);scene.add(fill);
  const camera=new T.PerspectiveCamera(35,options.width/options.height,.05,50);camera.layers.enable(1);
  // The live view turns the camera (azimuthDeg); the quote's PNG keeps today's angle. Framing is the same for both.
  const framing={product:payload.product,width,height,depth,centerX,centerZ,cy:(bottom+top)/2};
  const angleDeg=options.azimuthDeg??(options.view==='angle'?(payload.product==='mirror'?10:corner?35:16):corner?35:0);
  placeCamera(camera,framing,angleDeg);
  return {scene,camera,target,centerX,framing,angleDeg};
}
// The same framing for any angle and aspect, so a drag or a resize moves only the camera, never rebuilds the scene.
export function placeCamera(camera,f,angleDeg) {
  const verticalFov=35*Math.PI/180,horizontalFov=2*Math.atan(Math.tan(verticalFov/2)*camera.aspect);
  const framingHeight=f.product==='shower'?f.height*1.05:f.height;
  const angle=angleDeg*Math.PI/180;
  const projectedWidth=f.width*Math.cos(angle)+f.depth*Math.abs(Math.sin(angle));
  const distance=Math.max(framingHeight/(2*Math.tan(verticalFov/2)),projectedWidth/(2*Math.tan(horizontalFov/2)))*(f.product==='shower'?1.12:1.20)+f.depth*.35;
  camera.position.set(f.centerX+Math.sin(angle)*distance,f.cy+.10,f.centerZ+Math.cos(angle)*distance);
  camera.lookAt(f.centerX,f.cy,f.centerZ);
}
export function environment(renderer,built,shared) {
  // Capture the same bathroom seen through the glass. Product layer is excluded.
  // The live view passes its own PMREMGenerator (shared) so a switch does not recompile its shaders.
  const cube=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType});
  const camera=new T.CubeCamera(.05,30,cube);camera.position.set(built.centerX,1.4,.3);
  camera.children.forEach(c=>{c.layers.set(1);c.layers.enable(2);});
  const gen=shared??new T.PMREMGenerator(renderer);
  try {camera.update(renderer,built.scene);return gen.fromCubemap(cube.texture);}
  finally {cube.dispose();if(!shared)gen.dispose();}
}
export function disposeScene(scene) {
  const geometries=new Set(),materials=new Set(),textures=new Set();
  scene.traverse(o=>{if(o.isLight)o.shadow?.dispose();if(o.isReflector)o.getRenderTarget().dispose();if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]) {
    materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);
  }});
  textures.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());geometries.forEach(x=>x.dispose());scene.clear();
}
// Opening the doors (app/domain/door-motion.js): every pane — with what is mounted on it — set to its pose at `t` of the
// motion; a hinge's other half turned back so it stays on the glass or the wall it is fixed to. Moves objects only:
// nothing is rebuilt, and 'closed' puts every one back exactly where buildScene placed it.
export function poseDoors(scene,mode,t) {
  const doors=scene.userData.doors;if(!doors)return;
  const {poses,turned}=doorPoses(doors.payload,mode,t);
  for(const {id,objects} of doors.panes){const pose=poses.get(id);
    for(const o of objects){o.position.x=pose.x/1000;o.position.z=pose.z/1000;o.rotation.y=pose.rotationDeg*Math.PI/180;}}
  for(const {h,half} of doors.halves)half.rotation.y=half.userData.halfBase+hingeHalfTurn(doors.payload,h,turned)*Math.PI/180;
}
