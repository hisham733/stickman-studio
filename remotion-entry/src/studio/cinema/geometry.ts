// Parametric indexed surfaces. Coordinates: X right, Y down, Z downstream.
export type V = [number, number, number];
export const tau = 2 * Math.PI;
export const radial = (r:number,a:number,z:number):V => [r*Math.cos(a),r*Math.sin(a),z];
export const sub = (a:V,b:V):V => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const cross = ([x,y,z]:V,[a,b,c]:V):V => [y*c-z*b,z*a-x*c,x*b-y*a];
export function unit(v:V):V {
  const d=Math.hypot(...v)||1;
  return [v[0]/d,v[1]/d,v[2]/d];
}
export function smooth(t:number){
  const u=Math.min(1,Math.max(0,t));
  return u*u*(3-2*u);
}
export const easeBetween = (time:number, start:number, end:number) =>
  smooth((time-start)/(end-start));

export const material = {
  steel:0, navy:1, gold:2, cyan:3, amber:4, rubber:5, titanium:6,
  flame:7, hotCore:8, enamel:9, runway:10, lamp:11, air:12, sky:13, exhaust:14,
} as const;

export function camera(eye:V, target:V, down:V, focal:number){
  if(!(focal>0) || ![...eye,...target,...down,focal].every(Number.isFinite))
    throw Error("Invalid perspective camera");
  const forward=unit(sub(target,eye));
  const right=unit(cross(down,forward));
  if(Math.hypot(...right)<0.99) throw Error("Degenerate camera");
  return {eye,forward,right,down:cross(forward,right),focal};
}
export function cameraPath(time:number, from:number, to:number, a:V, b:V, targetA:V,
  targetB:V, focal:number, down:V=[0,0,1]){
  const q=easeBetween(time,from,to);
  const mix=(x:V,y:V):V=>[x[0]+q*(y[0]-x[0]),x[1]+q*(y[1]-x[1]),x[2]+q*(y[2]-x[2])];
  return camera(mix(a,b),mix(targetA,targetB),down,focal);
}
export class Geometry {
  // A far-depth triangle receives the studio or sunset gradient.
  vertices:number[]=[
    -1,-1,0, 0,0,1, 13,0,
     3,-1,0, 0,0,1, 13,0,
    -1, 3,0, 0,0,1, 13,0,
  ];
  indices:number[]=[0,1,2];
  surface(n:number,m:number,material:number,drive:number,point:(u:number,v:number)=>V){
    const offset=this.vertices.length/8;
    const e=0.0001;
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const u=i/n,v=j/m;
      // Evaluate tangents just inside the patch at poles and closed tips.
      const s=Math.max(e,Math.min(1-e,u)), t=Math.max(e,Math.min(1-e,v));
      const normal=unit(cross(sub(point(s+e,t),point(s-e,t)),sub(point(s,t+e),point(s,t-e))));
      this.vertices.push(...point(u,v),...normal,material,drive);
      if(i&&j){
        const k=offset+i*(m+1)+j;
        this.indices.push(k-m-2,k,k-m-1,k-m-2,k-1,k);
      }
    }
  }
  // A shared phase per ribbon prevents vertices wrapping on different frames.
  tracer(radius:number, angle:number, z:number, length:number, phase:number, hot=false){
    this.surface(1,1,hot?material.exhaust:material.air,phase,
      (u,v)=>radial(radius,angle+u*.008,z+v*length));
  }
  flame(x:number,y:number,z:number,length:number,width:number){
    for(const core of [false,true]){
      this.surface(18,20,core?material.hotCore:material.flame,z,(u,v)=>{
        const r=width*(core?.5:1)*Math.sin(Math.PI*v);
        return [x+r*Math.cos(tau*u),y+r*Math.sin(tau*u),z+v*length*(core?.6:1)];
      });
    }
  }
  shell(z:number,r:number,end:number,r2:number,material:number,half=false){
    this.surface(half?72:144,1,material,0,(u,v)=>
      radial(r+(r2-r)*v,half?Math.PI*(u+.5):tau*u,z+(end-z)*v));
  }
  rotor(count:number,z:number,inner:number,outer:number,chord:number,drive:number,material:number){
    for(let k=0;k<count;k++){
      this.surface(count===18?22:8,14,material,drive,(u,v)=>{
        const f=(1-Math.cos(tau*v))*.5;
        const angle=tau/count*(k+.5+.32*u*u-.17*u+(f-.5)*(.46+.27*u)+.09*Math.sin(Math.PI*f)+.032*Math.sin(tau*v));
        return radial(inner+(outer-inner)*u,angle,z+chord*(f-.5+.14*u*u));
      });
    }
  }
  pack(){
    return {vertices:new Float32Array(this.vertices),indices:new Uint32Array(this.indices)};
  }
}
