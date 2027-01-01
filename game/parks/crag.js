// Scanned cliff relief in world metres, shared by every park.
// RG is a tangent normal with Y up the wall. B holds cracks and grain, mean .5.
// Two sizes of the same scan share no common period, so the blocks never line up.
export const cragGLSL = `
uniform sampler2D cragMap;
vec3 cragSlope;
float cragRelief(vec3 p,vec3 w,float metres){
 vec3 q=p/metres;
 // Turned and mirrored per plane, so opposite walls of a canyon differ.
 vec3 a=texture2D(cragMap,vec2(q.z+.37,q.y)).rgb;
 vec3 b=texture2D(cragMap,vec2(.71-q.x,q.y+.43)).rgb;
 vec3 c=texture2D(cragMap,q.xz+vec2(.19,.58)).rgb;
 a.rg-=.5;b.rg-=.5;c.rg-=.5;
 cragSlope+=vec3(0.,a.g,a.r)*w.x+vec3(-b.r,b.g,0.)*w.z+vec3(c.r,0.,c.g)*w.y;
 return a.b*w.x+b.b*w.z+c.b*w.y;
}
`;
