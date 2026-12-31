// Single draw call in either millimetres (bench) or metres (flight).
// A brief bright core, cooling grey eddies and a soft expanding edge.
// Driven solely by simulated age. No particle timers or texture requests.
import * as T from "three";
export function plume(parent) {
 const geometry = new T.BufferGeometry();
 const count=32;
 const positions=new Float32Array(3*count);
 for(let i=0;i<count;i++){
   positions[3*i]=i/count;
   positions[3*i+1]=Math.sin(2.4*i);
   positions[3*i+2]=Math.cos(2.4*i);
 }
 geometry.setAttribute("position",new T.BufferAttribute(positions,3));
 const uniforms={age:{value:0},height:{value:1},heat:{value:1},drift:{value:new T.Vector2()}};
 const material=new T.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,
  vertexShader:`
    uniform float age, height, heat;
    uniform vec2 drift;
    varying float fade, glow;
    void main(){
      float t=age-position.x*.57;
      float a=clamp(t,0.,1.);
      vec2 curl=position.yz*(.016+.095*a)+vec2(sin(9.*a+age),cos(13.*a))*.046*a+drift*a*a;
      vec4 view=modelViewMatrix*vec4(height*vec3(curl.x,a*.78,curl.y),1.);
      gl_Position=projectionMatrix*view;
      float scale=length(modelViewMatrix[0].xyz)*projectionMatrix[1][1];
      gl_PointSize=clamp(340.*height*scale*(.075+.29*a)/max(.001,-view.z),1.,96.);
      fade=step(0.,t)*(1.-smoothstep(.12,1.,a))*.47;
      glow=heat*(1.-smoothstep(.0,.24,a));
    }`,
  fragmentShader:`
    varying float fade,glow;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      float alpha=fade*(1.-smoothstep(.05,1.,r));
      vec3 c=mix(vec3(.41,.43,.46),vec3(1.,.19+.66*glow*(1.-r),.018),glow);
      gl_FragColor=vec4(c,alpha);
      #include <colorspace_fragment>
    }`
 });
 const cloud=new T.Points(geometry,material);
 cloud.name="Magic smoke";cloud.frustumCulled=false; cloud.visible=false;
 parent.add(cloud);
 return (point,age,size,hot=1,wind)=>{
    cloud.visible=age>=0&&age<1.57;
    if(!cloud.visible)return;
    cloud.position.copy(point);
    uniforms.age.value=age;uniforms.height.value=size;uniforms.heat.value=hot;
    uniforms.drift.value.set((wind?.x??0)*.1,(wind?.z??0)*.1).clampLength(0,.55);
 };
}
