// Presentation only: keep the exact glass proportions while giving a tall
// mirror more of the phone's width. No dimensions or price data are changed.
export function mirrorFrame(m) {
 const ratio=m.heightMm/m.widthMm;
 return ratio>=2.2?{width:720,height:1200}:ratio>1.2?{width:900,height:1200}:{width:1200,height:900};
}
