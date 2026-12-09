import * as T from './vendor/three.module.js';
import {paneShape} from './pane-shape.js';

export const metalMaterial = finish => new T.MeshPhysicalMaterial({color:({nickel:0xd6d8d9,shahor:0x161819,zahavM:0xccab6b,
  brushed:0xbfc1c0,grafit:0x48494a,rose:0xca9782,bronze:0x876445})[finish], metalness:finish==='shahor'?.35:1,
  roughness:finish==='nickel'?.075:finish==='shahor'?.38:.24,clearcoat:finish==='nickel'?.7:.15,clearcoatRoughness:.12,envMapIntensity:1.1});
export function glassMaterial(type,thickness,anchors=[]) {
  const frosted=type.startsWith('אסיד'),ribbed=type==='גלינה'||type==='גלינה קליר',granite=type==='גרניט';
  const material=new T.MeshPhysicalMaterial({color:({שקוף:0xffffff,קליר:0xffffff,אפור:0xb3b8ba,ברונזה:0xccb498,'אסיד':0xf0f1ed,'אסיד קליר':0xfafafa,'גלינה':0xe3ece4,'גלינה קליר':0xf5faf7,'גרניט':0xf1f5f1})[type],
    metalness:0,roughness:granite?.46:frosted?.33:ribbed?.065:.009,transmission:granite?.86:frosted?.72:1,thickness:thickness/1000,
    ior:1.5,specularIntensity:granite?.65:ribbed?.9:frosted?.5:.35,envMapIntensity:granite?.2:ribbed?.6:.055,attenuationColor:new T.Color(type==='שקוף'||type==='גלינה'?0xb2d4bf:0xffffff),attenuationDistance:3,
    clearcoat:frosted?0:.03,clearcoatRoughness:.04,side:T.FrontSide});
  if(granite) {
    // Fine non-directional rolled-glass relief, fixed in pane metres. No opaque
    // image overlay: normal variation and roughness scatter transmitted light.
    material.onBeforeCompile=shader=>{
      const varyings='varying vec2 vGranitePosition; varying vec3 vGraniteX; varying vec3 vGraniteY; varying float vGraniteFace;\n';
      shader.vertexShader=varyings+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvGranitePosition=position.xy; vGraniteX=normalize(normalMatrix*vec3(1.0,0.0,0.0)); vGraniteY=normalize(normalMatrix*vec3(0.0,1.0,0.0)); vGraniteFace=abs(normal.z);');
      shader.fragmentShader=varyings+`
float graniteHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float graniteNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(graniteHash(i),graniteHash(i+vec2(1.0,0.0)),f.x),mix(graniteHash(i+vec2(0.0,1.0)),graniteHash(i+vec2(1.0,1.0)),f.x),f.y);}
`+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nvec2 grainAt=vGranitePosition*650.0;\nfloat grainAA=1.0-smoothstep(0.0015,0.006,max(fwidth(vGranitePosition.x),fwidth(vGranitePosition.y)));\nfloat grain=graniteNoise(grainAt);\nroughnessFactor=clamp(roughnessFactor+(grain-0.5)*0.16*grainAA,0.05,1.0);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nvec2 grainNormal=vec2(grain,graniteNoise(grainAt+vec2(41.7,19.3)))-0.5;\nnormal=normalize(normal+(vGraniteX*grainNormal.x+vGraniteY*grainNormal.y)*0.65*grainAA*vGraniteFace);');
    };
    material.customProgramCacheKey=()=> 'zgagi-granite-grain-v1';
  } else if(ribbed) {
    const mounts=anchors.map(a=>new T.Vector2(a.xMm/1000,a.yMm/1000));
    // Millimetre-scaled vertical flutes. Only optical normals change; the engine
    // cut outline, thickness and all holes remain the manufacturing geometry.
    material.onBeforeCompile=shader=>{
      shader.uniforms.ribMounts={value:mounts.length?mounts:[new T.Vector2()]};
      shader.vertexShader='varying vec2 vRibPosition; varying float vRibX; varying vec3 vRibTangent; varying vec3 vRibFace;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvRibPosition = position.xy; vRibX = position.x; vRibTangent = normalize(normalMatrix * vec3(1.0,0.0,0.0)); vRibFace = normal;');
      shader.fragmentShader=`uniform vec2 ribMounts[${Math.max(1,mounts.length)}];\nvarying vec2 vRibPosition; varying float vRibX; varying vec3 vRibTangent; varying vec3 vRibFace;\n`+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nfloat flute = sin(vRibX * 523.5987756);\nfloat ribAA = 1.0 - smoothstep(0.012, 0.036, fwidth(vRibX));\nnormal = normalize(normal + vRibTangent * flute * 0.95 * ribAA * abs(vRibFace.z));');
      // Three's parallel-sided slab only displaces a ray across its 8 mm
      // thickness. A fluted exit face also redirects the distant background.
      // Approximate that lens spread in the existing screen-space transmission,
      // without inflating thickness, adding an opaque decal, or moving vertices.
      shader.fragmentShader=shader.fragmentShader.replace('#include <transmission_fragment>',
        T.ShaderChunk.transmission_fragment.replace('vec3 pos = vWorldPosition;',
          `float mountMask = 1.0;\n${mounts.length?`for(int i=0;i<${mounts.length};i++){ mountMask *= smoothstep(0.05,0.11,distance(vRibPosition,ribMounts[i])); }`:''}\nvec3 pos = vWorldPosition + inverseTransformDirection(normalize(vRibTangent), viewMatrix) * flute * 0.035 * ribAA * abs(vRibFace.z) * mountMask;`));
    };
    material.customProgramCacheKey=()=> `zgagi-galina-vertical-12mm-v1-${mounts.length}`;
  } else if(!frosted) {
    // Three's general-purpose roughness floor blurs transmitted bathroom details.
    // Optical clear glass keeps a lower floor; frosted glass retains the standard shader.
    material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',
      T.ShaderChunk.lights_physical_fragment.replace('material.roughness = max( roughnessFactor, 0.0525 );','material.roughness = max( roughnessFactor, 0.009 );'));};
    material.customProgramCacheKey=()=> 'zgagi-optical-clear-v1';
  }
  return material;
}
export function roundedShape(w,h,r=0) {
  r=Math.min(r,w/2,h/2);const s=new T.Shape();
  s.moveTo(r,0);s.lineTo(w-r,0);s.quadraticCurveTo(w,0,w,r);s.lineTo(w,h-r);
  s.quadraticCurveTo(w,h,w-r,h);s.lineTo(r,h);s.quadraticCurveTo(0,h,0,h-r);s.lineTo(0,r);s.quadraticCurveTo(0,0,r,0);
  return s;
}
export function paneGeometry(pane) {
  const shape=paneShape(pane);
  return new T.ExtrudeGeometry(shape,{depth:pane.thicknessMm/1000,bevelEnabled:false,steps:1});
}
