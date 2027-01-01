import * as T from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
const r=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:false});r.setClearColor(0,0);r.toneMapping=T.NoToneMapping;document.body.append(r.domElement);
const cache=new Map();
async function get(n,alphas){if(cache.has(n))return cache.get(n);
 const g=await new GLTFLoader().loadAsync('/plants/'+n+'/m.gltf');const tl=new T.TextureLoader();
 const A={};for(const a of alphas){const t=await tl.loadAsync('/plants/'+n+'/textures/'+a);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;A[a]=t}
 const mats=new Map();g.scene.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(!mats.has(m)){const base=(m.map?.image?.src&&m.map.name)||m.name;let am=null;
   const al=alphas.filter(a=>!/mask/.test(a));const soft=m.transparent||m.alphaTest>0||Object.keys(g.parser.json.materials).length<2;
   if(soft&&al.length)am=A[al[0]];
   const M=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{map:{value:m.map},am:{value:am},has:{value:am?1:0}},vertexShader:'varying vec2 u;varying vec3 n;void main(){u=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 u;varying vec3 n;uniform sampler2D map,am;uniform float has;void main(){if(has>.5&&texture2D(am,u).g<.45)discard;vec3 N=normalize(n);if(!gl_FrontFacing)N=-N;vec3 c=texture2D(map,u).rgb;c*=.72+.28*max(0.,dot(N,normalize(vec3(-.2,.75,.6))))+.1*abs(N.z);gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`});mats.set(m,M)}o.material=mats.get(m)});
 cache.set(n,g.scene);return g.scene}
// job {plant,alphas,node,w,h,box:[x0,y0,x1,y1] fractions, yaw, clip:[z0,z1] fractions, pitch}
globalThis.bake=async j=>{const s=await get(j.plant,j.alphas);s.rotation.set(j.pitch||0,j.yaw||0,0);const names=[];const meshes=[];s.children.forEach(c=>{names.push(c.name);c.visible=!j.node||j.node.split('|').some(q=>c.name.includes(q));c.position.set(0,0,0);if(c.visible)meshes.push(c)});
 s.updateMatrixWorld(true);const b=new T.Box3();meshes.forEach(m=>b.expandByObject(m,true));const S=b.getSize(new T.Vector3());const q=j.box||[0,0,1,1];const cz=j.clip||[0,1];
 r.setSize(j.w*2,j.h*2,false);const sc=new T.Scene();sc.add(s);
 let x0=b.min.x+S.x*q[0],x1=b.min.x+S.x*q[2],y0=b.min.y+S.y*q[1],y1=b.min.y+S.y*q[3];
 if(j.fit!=='stretch'){const a=j.w/j.h,W=x1-x0,H=y1-y0;if(W/H<a){const c=(x0+x1)/2;x0=c-H*a/2;x1=c+H*a/2}else if(j.fit==='base')y1=y0+W/a;else{const c=(y0+y1)/2;y0=c-W/a/2;y1=c+W/a/2}}
 const zmax=b.min.z+S.z*cz[1],zmin=b.min.z+S.z*cz[0];
 const c=new T.OrthographicCamera(x0,x1,y1,y0,0,zmax-zmin);c.position.set(0,0,zmax);c.updateProjectionMatrix();c.updateMatrixWorld();r.render(sc,c);sc.remove(s);
 return {url:r.domElement.toDataURL('image/png'),size:S.toArray().map(x=>+x.toFixed(2)),names}};
document.title='ok';
