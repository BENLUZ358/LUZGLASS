import * as T from './vendor/three.module.js';
import {Reflector} from './vendor/Reflector.js';
import {paneShape} from './pane-shape.js';

// A real room reflection, blended by Fresnel. The primary physical glass still transmits the room behind it.
// Layers 1/2 hold architecture/reflection-only scenery; product layer 0 avoids recursive reflections.
export function glassReflection(pane) {
  if(pane.glass.type.startsWith('אסיד')||['גלינה','גלינה קליר','גרניט'].includes(pane.glass.type))return null;
  const shape=paneShape(pane);
  const base=Reflector.ReflectorShader;
  // About 4% reflection at normal incidence for an air/glass boundary (IOR 1.5).
  // A restrained grazing boost preserves the room behind the product. The old
  // 0.9% layer made holes and missing-glass boundaries almost indistinguishable.
  const shader={...base,uniforms:{...T.UniformsUtils.clone(base.uniforms),surfaceReflectance:{value:.04}},
    vertexShader:base.vertexShader.replace('varying vec4 vUv;','varying vec4 vUv; varying vec3 vEye; varying vec3 vSurfaceNormal;')
      .replace('gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );','vec4 eyePosition = modelViewMatrix * vec4(position, 1.0); vEye = -eyePosition.xyz; vSurfaceNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * eyePosition;'),
    fragmentShader:base.fragmentShader.replace('varying vec4 vUv;','uniform float surfaceReflectance; varying vec4 vUv; varying vec3 vEye; varying vec3 vSurfaceNormal;')
      .replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );','float fresnel = pow(1.0 - abs(dot(normalize(vEye), normalize(vSurfaceNormal))), 5.0); gl_FragColor = vec4(base.rgb, surfaceReflectance + fresnel * 0.16);')};
  const reflection=new Reflector(new T.ShapeGeometry(shape),{textureWidth:1024,textureHeight:1024,shader,multisample:2});
  reflection.position.z=pane.thicknessMm/1000+.001;
  reflection.camera.layers.set(1);reflection.camera.layers.enable(2);reflection.material.transparent=true;reflection.material.depthWrite=false;
  reflection.name=`glass-reflection:${pane.id}`;reflection.userData.glassReflection=true;reflection.renderOrder=2;
  return reflection;
}
