export const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 surface;
uniform vec3 eye,forward,rightDir,downDir;
uniform float focal,spin,time,ignition,flight;
uniform vec2 halfSize;
out vec3 N,P;
flat out int material;
void main(){
  material=int(surface.x);
  if(material==13){
    P=position; N=normal; gl_Position=vec4(position.xy,.99999,1.); return;
  }
  float a=material==7 || material==8 || material==11 || material==12 || material==14 ? 0. : surface.y*spin;
  mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
  P=vec3(turn*position.xy,position.z);
  N=vec3(turn*normal.xy,normal.z);
  if(material==7 || material==8){
    P.z=surface.y+(P.z-surface.y)*ignition*(1.+.06*sin(time*11.+P.x*.23+P.z*.1));
    P.xy+=2.*sin(P.z*.14+time*8.)*ignition;
  }
  if(flight>=0. && material!=10 && material!=11){
    float b=.175*smoothstep(1.1,4.5,flight);
    mat2 lift=mat2(cos(b),-sin(b),sin(b),cos(b));
    P.yz=lift*P.yz;
    N.yz=lift*N.yz;
    P.y-=3.1*b+11.*pow(max(0.,(flight-2.5)/5.),1.7);
  }
  if(material==11) P.z+=mod(surface.y+26.*flight,336.)-168.;
  if(material==12 || material==14){
    P.z+=mod((material==14?220.:160.)*time+surface.y,660.)-100.;
  }
  vec3 q=P-eye;
  float z=dot(q,forward);
  gl_Position=vec4(vec2(dot(q,rightDir),-dot(q,downDir))*focal/halfSize,1.0002*z-.6,z);
}`;
export const fragment = `#version 300 es
precision highp float;
in vec3 N,P;
flat in int material;
uniform vec3 eye;
uniform float time,flight,ignition,heatCenter;
out vec4 color;
void main(){
  if(material==13){
    vec2 uv=.5+.5*P.xy;
    vec2 d=uv-vec2(.21,.63);
    vec3 sky=vec3(.012,.03,.063)+vec3(.065,.145,.24)*exp(-dot(d,d)*6.);
    if(flight>=0.){
      float horizon=.53-.14*smoothstep(2.5,7.5,flight);
      vec2 haze=(uv-vec2(.72,horizon))*vec2(2.,5.);
      sky=mix(vec3(.91,.65,.47),vec3(.055,.16,.34),smoothstep(horizon-.12,1.,uv.y));
      sky+=vec3(.21,.13,.08)*exp(-dot(haze,haze));
      if(uv.y<horizon-.06)sky=vec3(.04,.06,.09);
    }
    color=vec4(sky,1.);return;
  }
  vec3 n=normalize(N),v=normalize(eye-P);
  if(dot(v,n)<0.) n=-n;
  vec3 r=reflect(-v,n);
  float h=r.y+.42*r.x-.18*r.z,l=r.x-.22*r.z+.34;
  float highlight=160.*exp(-32.*h*h)+95.*exp(-950.*h*h)+80.*exp(-90.*l*l);
  float f=1.-abs(dot(v,n));
  float light=highlight+22.+40.*abs(n.y)-16.*n.z+58.*f*f;
  vec3 base=vec3(.65,.81,1.)*light
      +vec3(8.,38.,85.)*exp(-25.*(r.x+.82)*(r.x+.82))
      +vec3(165.,71.,21.)*exp(-40.*(r.x-.83)*(r.x-.83));
  if(material==1)base=base*.23+vec3(2.,10.,18.);
  if(material==2)base=vec3(1.,.48,.1)*(95.+light);
  if(material==3 || material==12)base=vec3(64.,222.,255.);
  if(material==4 || material==11 || material==14)base=vec3(255.,166.,51.);
  if(material==5)base*=.085;
  if(material==6)base=base*.52+vec3(3.,12.,22.);
  if(material==7)base=vec3(255.,92.,13.)*(.83+.17*sin(P.z*.19-time*10.+P.y*.1));
  if(material==8)base=vec3(255.,217.,85.);
  if(material==9)base=base*.38+vec3(146.,168.,185.)*(.87-.45*n.y);
  if(material==10)base=vec3(24.,31.,40.);
  if(flight<0. && material<7)
    base+=vec3(153.,39.,2.)*ignition*exp(-.000115*(P.z-heatCenter)*(P.z-heatCenter));
  color=vec4(base/255.,1.);
}`;
