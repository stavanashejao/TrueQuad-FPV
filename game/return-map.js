// One corridor scan per request. Everything here is in local game metres.
// Obstacles describe the map, never a claim about real GPS capability.
export function scan(start, home, ground, boxes=[], trees=[]) {
  const x=home.x-start.x,z=home.z-start.z;
  const length=Math.hypot(x,z);
  if(!Number.isFinite(length)||length>Math.SQRT2*2*(ground.half??1500)+1) return {blocked:true};
  const n=Math.max(1,Math.ceil(length));
  const terrain=new Float64Array(n+1);
  const nx=z/(length||1),nz=-x/(length||1);
  for(let i=0;i<=n;i++){
    const u=start.x+x*i/n, v=start.z+z*i/n;
    const y=Math.max(ground(u,v),ground(u+nx*2,v+nz*2),ground(u-nx*2,v-nz*2));
    if(!Number.isFinite(y))return {blocked:true};
    terrain[i]=y+Math.min(12,Math.max(0,(n-i)*.8));
  }
  let ceiling=Infinity;
  function obstacle(cx,cz,r,bottom,top,margin){
    const dx=cx-start.x,dz=cz-start.z;
    const t=Math.max(0,Math.min(1,(dx*x+dz*z)/(length*length||1)));
    if(Math.hypot(dx-t*x,dz-t*z)>r+3)return;
    const mid=Math.round(t*n),size=Math.ceil(r+3);
    for(let i=Math.max(0,mid-size);i<=Math.min(n,mid+size);i++)
      terrain[i]=Math.max(terrain[i],top+margin);
  }
  for(const [cx,y,cz,w,h,d] of boxes){
    if(Math.abs(cx-start.x)<w+.5&&Math.abs(cz-start.z)<d+.5&&y-h>start.y)
      ceiling=Math.min(ceiling,y-h);
    obstacle(cx,cz,Math.hypot(w,d),y-h,y+h,5);
  }
  for(const tree of trees){
    const [cx,y,cz,h]=tree;
    if(!(h>0))continue;
    obstacle(cx,cz,(tree.width??.2)*h,y,y+h,5);
  }
  // Suffix maxima permit descent only after the last high obstacle.
  for(let i=n-1;i>=0;i--)terrain[i]=Math.max(terrain[i],terrain[i+1]);
  const top=terrain[0];
  return {top,ceiling,blocked:top>=ceiling-.5||top>(ground.ceiling??980)-10,
    remaining:distance=>terrain[Math.max(0,Math.min(n,n-Math.ceil(distance)))]};
}
