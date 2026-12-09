import * as T from './vendor/three.module.js';
import {validatePayload,validateOptions} from './validate.js';
import {buildScene,disposeScene,environment} from './scene.js';

export async function renderShower(payload,options={}) {
  validatePayload(payload);const opts=validateOptions(options);
  let renderer,built,env;
  try {
    const canvas=document.createElement('canvas');
    try {renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});}
    catch {throw new Error('הדפדפן לא הצליח להפעיל תלת־ממד. נסה דפדפן אחר או הפעל האצת חומרה.');}
    renderer.setSize(opts.width,opts.height,false);renderer.setPixelRatio(1);
    renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    built=buildScene(payload,opts);env=environment(renderer,built);built.scene.environment=env.texture;
    renderer.render(built.scene,built.camera);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('לא ניתן ליצור תמונה מההדמיה.')),'image/png'));
  } finally {
    if(built)disposeScene(built.scene);env?.dispose();renderer?.dispose();renderer?.forceContextLoss();
  }
}
