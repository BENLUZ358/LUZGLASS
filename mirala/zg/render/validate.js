import {validatePaneShape} from './pane-shape.js';
import {validateNotchWalls} from './notch-wall.js';
import {mirrorOutline} from '../domain/mirror-outline.js';
export const FINISHES = Object.freeze({ nickel:'ניקל', shahor:'שחור', zahavM:'זהב מוברש', brushed:'מוברש', grafit:'גרפיט', rose:'רוז גולד', bronze:'ברונזה' });
export const GLASSES = Object.freeze(['שקוף','קליר','אסיד','אסיד קליר','אפור','ברונזה','גלינה','גלינה קליר','גרניט']);
const MIRRORS = ['מראה','מראה אפורה','מראה ברונזה'];
const VARIANTS = {hinge:['wall','gg-180','gg-90','harmonica','prima'], bracket:['wall','gg-180','gg-90','floor'], handle:['knob','flat','vertical','towel'], seal:['balloon','wiper','magnet-straight','magnet-corner','chair']};
const require = (ok,message) => { if (!ok) throw new Error(message); };
const finite = (v,lo,hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const num = (v,name,lo=0,hi=10000) => require(finite(v,lo,hi), `מידה לא תקינה: ${name}`);

export function validatePayload(p) {
  require(p && p.renderV===1,'גרסת נתוני ההדמיה אינה נתמכת');
  require(['shower','mirror'].includes(p.product),'סוג מוצר אינו נתמך');
  if(p.product==='mirror') {
    const m=p.mirror; require(m,'נתוני המראה חסרים');
    num(m.widthMm,'רוחב מראה',1,10000); num(m.heightMm,'גובה מראה',1,10000);
    num(m.thicknessMm,'עובי מראה',1,40); num(m.mountHeightMm,'גובה תלייה',0,2200);
    require(['rect','round','oval','contour'].includes(m.shape),'צורה זו אינה נתמכת');
    mirrorOutline(m);
    require(MIRRORS.includes(m.type),'סוג מראה אינו מוכר');
    require(m.shape!=='round'||m.widthMm===m.heightMm,'מראה עגולה צריכה רוחב וגובה זהים');
    num(m.cornerRadiusMm ?? 0,'רדיוס פינה',0,Math.min(m.widthMm,m.heightMm)/2);
    require(typeof m.led==='boolean' && ['warm','neutral','cool'].includes(m.ledColor),'בחירת לד אינה תקינה');
    num(m.standoffMm ?? 25,'מרחק מהקיר',0,60);  // MIRALA
    return p;
  }
  require(p.finish in FINISHES && Object.hasOwn(FINISHES,p.finish),'גימור פרזול אינו מוכר');
  require(['clear','shahor'].includes(p.seals),'צבע גומיות אינו מוכר');
  require(p.room && ['wallLeft','wallRight','wallBack'].every(k=>typeof p.room[k]==='boolean'),'הגדרת החדר חסרה');
  require(Array.isArray(p.panes) && p.panes.length>0 && p.panes.length<=12,'רשימת זכוכיות אינה תקינה');
  const panes=new Map();
  for(const s of p.panes) {
    require(typeof s.id==='string' && s.id && !panes.has(s.id),'מזהה זכוכית חסר או כפול'); panes.set(s.id,s);
    require(['fixed','door'].includes(s.kind),'סוג זכוכית אינו נתמך');
    num(s.widthMm,'רוחב',50,4000); num(s.heightMm,'גובה',200,3500); num(s.thicknessMm,'עובי',4,20);
    validatePaneShape(s);
    require(s.glass && GLASSES.includes(s.glass.type) && s.glass.work==null,'סוג או עיבוד זכוכית אינו נתמך בדוגמה');
    require(s.placement,'מיקום זכוכית חסר');
    num(s.placement.x,'מיקום אופקי',-10000,10000); num(s.placement.z,'מיקום בחדר',-10000,10000);
    num(s.placement.bottomMm,'גובה מהרצפה',0,3000);
    num(s.placement.rotationDeg,'סיבוב זכוכית',-Infinity,Infinity);
  }
  validateNotchWalls(p);
  require(Array.isArray(p.hardware)&&p.hardware.length<=100,'רשימת פרזול חסרה או גדולה מדי');
  for(const h of p.hardware) {
    require(h && typeof h==='object','פריט פרזול חסר');
    require(Object.hasOwn(VARIANTS,h.type)&&VARIANTS[h.type].includes(h.variant),'פריט פרזול אינו נתמך בדוגמה');
    if(h.type==='seal') {
      const multi=['magnet-straight','magnet-corner','chair'].includes(h.variant);
      const segments=h.segments??[{paneId:h.paneId,edge:h.edge}];
      require((h.segments==null||multi)&&Array.isArray(segments)&&segments.length>0&&segments.length<=24,'מקטעי גומייה אינם תקינים');
      for(const segment of segments) {
        require(segment&&panes.has(segment.paneId),'גומייה מפנה לזכוכית חסרה');
        const pane=panes.get(segment.paneId);
        require(h.variant==='wiper'?segment.edge==='bottom':(['left','right'].includes(segment.edge)||(['top','bottom'].includes(segment.edge)&&pane.edges?.[segment.edge])),'מיקום גומייה אינו נתמך');
        if(!pane.edges?.[segment.edge]) {
          const rect=[[0,0],[pane.widthMm,0],[pane.widthMm,pane.heightMm],[0,pane.heightMm]];
          require(pane.polygon.length===4&&rect.every(([x,y])=>pane.polygon.some(q=>q[0]===x&&q[1]===y)),'גומייה על זכוכית שאינה מלבנית דורשת נתיב פאה מפורש');
        }
      }
      continue;
    }
    const s=panes.get(h.paneId); require(s,'פריט פרזול מפנה לזכוכית חסרה');
    num(h.xMm,'מיקום פרזול',0,s.widthMm); num(h.yMm,'גובה פרזול',0,s.heightMm);
    if(h.type==='hinge'||h.type==='bracket') {
      const end=h.variant==='prima'||h.variant==='floor';
      require(end?(h.variant==='floor'?h.edge==='bottom':['top','bottom'].includes(h.edge)):['left','right'].includes(h.edge),'צד פרזול אינו נתמך');
      if(h.variant==='prima')require(h.yMm===(h.edge==='top'?s.heightMm:0),'פרזול קצה חייב להיות על פאת הזכוכית');
      if(h.angleDeg!=null)num(h.angleDeg,'זווית פרזול',-180,180);
    }
    if(h.type==='handle'&&h.variant!=='knob') {
      require(Array.isArray(h.anchors)&&(h.anchors.length===2||(h.variant==='flat'&&h.anchors.length===1)),'עוגני ידית חסרים או לא תקינים');
      for(const a of h.anchors){require(a&&typeof a==='object','עוגן ידית חסר');num(a.xMm,'עוגן ידית',0,s.widthMm);num(a.yMm,'עוגן ידית',0,s.heightMm);}
      if(h.anchors.length===2)require(h.anchors[0].xMm!==h.anchors[1].xMm||h.anchors[0].yMm!==h.anchors[1].yMm,'עוגני ידית חייבים להיות שונים');
    }
  }
  return p;
}
export function validateOptions(options={}) {
  const o={width:1600,height:1200,view:'angle',background:'bathroom',...options};
  require(Number.isInteger(o.width)&&finite(o.width,256,2400)&&Number.isInteger(o.height)&&finite(o.height,256,2400),'גודל תמונה אינו תקין');
  require(['front','angle'].includes(o.view)&&['bathroom','focused'].includes(o.background),'זווית או רקע אינם נתמכים');
  // The live view's dragged angle; the quote's PNG never sets it.
  require(o.azimuthDeg===undefined||(typeof o.azimuthDeg==='number'&&finite(o.azimuthDeg,-70,70)),'זווית הסיבוב אינה תקינה');
  return o;
}
