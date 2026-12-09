import * as T from './vendor/three.module.js';

const EPS=1e-7;
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const point=(p,w,h)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=w&&p[1]>=0&&p[1]<=h;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const distance=(p,a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  const t=len?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len)):0;
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
};
const on=(p,a,b)=>distance(p,a,b)<=EPS;
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const intersects=(a,b,c,d)=>{
  if(on(a,c,d)||on(b,c,d)||on(c,a,b)||on(d,a,b))return true;
  return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
};
const boundary=(p,poly)=>edges(poly).some(([a,b])=>on(p,a,b));
const inside=(p,poly)=>{
  if(boundary(p,poly))return false;
  let result=false;
  for(const [a,b] of edges(poly))if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
  return result;
};
const overlap=(a,b)=>edges(a).some(([p,q])=>edges(b).some(([r,s])=>intersects(p,q,r,s)))||inside(a[0],b)||inside(b[0],a);
function validatePolygon(poly,w,h,label) {
  check(Array.isArray(poly)&&poly.length>=3&&poly.length<=100,`${label}: צורה חסרה או גדולה מדי`);
  poly.forEach(p=>check(point(p,w,h),`${label}: נקודה מחוץ למידות הזכוכית`));
  const es=edges(poly);
  for(let i=0;i<es.length;i++) {
    const [a,b]=es[i];check(Math.hypot(a[0]-b[0],a[1]-b[1])>EPS,`${label}: נקודות כפולות`);
    const c=poly[(i+2)%poly.length];
    check(!(Math.abs(cross(a,b,c))<=EPS&&((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))<0),`${label}: פאה חוזרת על עצמה`);
    for(let j=i+1;j<es.length;j++)if(j!==i+1&&!(i===0&&j===es.length-1))
      check(!intersects(a,b,...es[j]),`${label}: צורה חוצה או נוגעת בעצמה`);
  }
  check(Math.abs(es.reduce((sum,[a,b])=>sum+a[0]*b[1]-b[0]*a[1],0))>1,`${label}: צורה ללא שטח`);
}
// Every interval of an explicit seal path must lie on the actual outer outline.
function boundarySegment(a,b,poly) {
  const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  const ts=[0,1,...poly.filter(p=>on(p,a,b)).map(p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len)].sort((x,y)=>x-y);
  return boundary(a,poly)&&boundary(b,poly)&&ts.slice(1).every((t,i)=>boundary([a[0]+dx*(t+ts[i])/2,a[1]+dy*(t+ts[i])/2],poly));
}
export function validatePaneShape(pane) {
  const {polygon:poly,widthMm:w,heightMm:h,holes,cutouts}=pane;
  validatePolygon(poly,w,h,'זכוכית');
  check(Array.isArray(holes)&&holes.length<=100,'קדחים: רשימה חסרה או גדולה מדי');
  check(Array.isArray(cutouts)&&cutouts.length<=100,'פינוי: רשימה חסרה או גדולה מדי');
  const cuts=cutouts.map(c=>{check(c&&typeof c==='object','פינוי חסר');validatePolygon(c.polygon,w,h,'פינוי');return c.polygon;});
  for(let i=0;i<cuts.length;i++) {
    const cut=cuts[i];
    // Touching the boundary cannot safely be represented as an interior Shape hole.
    check(cut.every(p=>inside(p,poly))&&!edges(cut).some(([a,b])=>edges(poly).some(([c,d])=>intersects(a,b,c,d))), 'פינוי חוצה או נוגע בשפת הזכוכית; יש לספק אותו במתאר');
    for(let j=0;j<i;j++)check(!overlap(cut,cuts[j]),'פינויים חופפים או נוגעים');
  }
  for(let i=0;i<holes.length;i++) {
    const hole=holes[i];check(hole&&point([hole.xMm,hole.yMm],w,h)&&Number.isFinite(hole.diaMm)&&hole.diaMm>0&&hole.diaMm<=Math.min(w,h),'קדחים: מידה לא תקינה');
    const p=[hole.xMm,hole.yMm],r=hole.diaMm/2;
    check(inside(p,poly)&&edges(poly).every(([a,b])=>distance(p,a,b)>r+EPS),'קדחים: קדח מחוץ לזכוכית או נוגע בשפה');
    for(const cut of cuts)check(!inside(p,cut)&&edges(cut).every(([a,b])=>distance(p,a,b)>r+EPS),'קדחים: קדח חופף לפינוי');
    for(let j=0;j<i;j++)check(Math.hypot(p[0]-holes[j].xMm,p[1]-holes[j].yMm)>r+holes[j].diaMm/2+EPS,'קדחים חופפים או נוגעים');
  }
  if(pane.edges!=null) {
    check(typeof pane.edges==='object'&&!Array.isArray(pane.edges),'פאות זכוכית לא תקינות');
    for(const [edge,path] of Object.entries(pane.edges)) {
      check(['left','right','top','bottom'].includes(edge)&&Array.isArray(path)&&path.length>=2&&path.length<=100,'נתיב פאה לא תקין');
      path.forEach(p=>check(point(p,w,h),'נקודת פאה מחוץ לזכוכית'));
      for(let i=1;i<path.length;i++)check(Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1])>EPS&&boundarySegment(path[i-1],path[i],poly),'נתיב פאה אינו על מתאר הזכוכית');
    }
  }
  return pane;
}

// Both extrusion and planar reflection use exactly the same outline/openings.
export function paneShape(pane) {
  validatePaneShape(pane);
  const shape=new T.Shape(pane.polygon.map(([x,y])=>new T.Vector2(x/1000,y/1000)));
  for(const hole of pane.holes) {
    const path=new T.Path();path.absarc(hole.xMm/1000,hole.yMm/1000,hole.diaMm/2000,0,Math.PI*2,true);shape.holes.push(path);
  }
  for(const cut of pane.cutouts)shape.holes.push(new T.Path(cut.polygon.map(([x,y])=>new T.Vector2(x/1000,y/1000))));
  return shape;
}
