import * as T from './vendor/three.module.js';

// Illustrative masonry only. Derive the missing bottom corner from the engine's
// polygon, never from a second notch rule or from manual interior openings.
function notchRectangle(pane) {
 const points=pane.polygon,w=pane.widthMm,h=pane.heightMm;
 if(points?.length!==6)return null;
 const xs=[...new Set(points.map(p=>p[0]))].sort((a,b)=>a-b);
 const ys=[...new Set(points.map(p=>p[1]))].sort((a,b)=>a-b);
 if(xs.length!==3||ys.length!==3||xs[0]!==0||xs[2]!==w||ys[0]!==0||ys[2]!==h)return null;
 const has=(x,y)=>points.some(p=>p[0]===x&&p[1]===y);
 if(!has(0,h)||!has(w,h)||has(0,0)===has(w,0))return null;
 const left=!has(0,0),x0=left?0:xs[1],x1=left?xs[1]:w,y=ys[1];
 if(!has(left?0:w,y)||!has(xs[1],y)||!has(xs[1],0))return null;
 return {left,x0,x1,y};
}

export function validateNotchWalls(payload) {
 if(payload.product!=='shower')return;
 payload.panes.forEach((pane,i)=>{
  const rect=notchRectangle(pane);if(!rect)return;
  const mounted=rect.left?i===0&&payload.room.wallLeft:i===payload.panes.length-1&&payload.room.wallRight;
  if(!mounted)throw new Error('הפינוי חייב להיות בצד החיבור לקיר. יש לשנות את צד הפינוי בסקיצה לצד הקיר; לא ניתן להציג בליטת קיר בצד הדלת או באמצע המקלחון.');
 });
}

export function notchWallGeometry(pane,depth) {
 const rect=notchRectangle(pane);if(!rect)return null;
 const {x0,x1,y}=rect;
 const d=Math.max(.02,depth),front=pane.thicknessMm/1000;
 const floorGap=(pane.placement?.bottomMm??0)/1000;
 const geometry=new T.BoxGeometry((x1-x0)/1000,y/1000+floorGap,d+front);
 geometry.translate((x0+x1)/2000,(y/1000-floorGap)/2,(front-d)/2);
 // Same physical tile scale as the room, rather than stretching one tile
 // over a narrow face and a long return by different amounts.
 const pos=geometry.attributes.position,normal=geometry.attributes.normal,uv=geometry.attributes.uv;
 for(let i=0;i<pos.count;i++){
  const u=Math.abs(normal.getX(i))>.5?pos.getZ(i):pos.getX(i);
  const v=Math.abs(normal.getY(i))>.5?pos.getZ(i):pos.getY(i)+floorGap;
  uv.setXY(i,u/1.2,v/.6);
 }
 return geometry;
}
