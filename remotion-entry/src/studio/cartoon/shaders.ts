// GLSL ES 3.00 programs for the Cartoon 3D engine.
export const shadowVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
uniform mat4 uModel;
uniform mat4 uLightVP;
out vec3 vWorld;
void main(){
  vec4 w=uModel*vec4(position,1.0);
  vWorld=w.xyz;
  gl_Position=uLightVP*w;
}`;

export const shadowFragment = `#version 300 es
precision highp float;
in vec3 vWorld;
uniform int uClipEnabled;
uniform float uClipable;
uniform vec3 uClipNormal;
uniform float uClipDistance;
out vec4 outColor;
void main(){
  if(uClipEnabled==1 && uClipable>0.5 && dot(vWorld,uClipNormal)-uClipDistance>0.0) discard;
  outColor=vec4(1.0);
}`;

export const mainVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uViewProj;
uniform mat4 uLightVP;
uniform mat3 uNormalMat;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vLightPos;
out float vDepth;
void main(){
  vec4 w=uModel*vec4(position,1.0);
  vWorld=w.xyz;
  vNormal=uNormalMat*normal;
  vLightPos=uLightVP*w;
  vec4 vp=uView*w;
  vDepth=-vp.z;
  gl_Position=uViewProj*w;
}`;

export const mainFragment = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec4 vLightPos;
in float vDepth;
uniform vec3 uMatColor;
uniform float uRoughness;
uniform vec3 uEmission;
uniform float uBands;
uniform float uRimScale;
uniform float uSpecular;
uniform int uUnlit;
uniform int uContactReceiver;
uniform float uId;
uniform int uClipEnabled;
uniform float uClipable;
uniform vec3 uClipNormal;
uniform float uClipDistance;
uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uLightIntensity;
uniform vec3 uAmbientColor;
uniform float uAmbientIntensity;
uniform vec3 uRimColor;
uniform float uRimIntensity;
uniform float uRimPower;
uniform int uShadowEnabled;
uniform sampler2D uShadowMap;
uniform float uShadowTexel;
uniform float uShadowBias;
uniform int uContactCount;
uniform vec4 uContactShadows[8];
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;

float shadowFactor(vec3 N, vec3 L){
  if(uShadowEnabled==0) return 1.0;
  vec3 sc=vLightPos.xyz/vLightPos.w;
  sc=sc*0.5+0.5;
  if(sc.z>1.0 || sc.z<0.0) return 1.0;
  float bias=uShadowBias*(1.0+(1.0-max(dot(N,L),0.0))*2.0);
  float sum=0.0;
  for(int x=-1;x<=1;x++){
    for(int y=-1;y<=1;y++){
      float d=texture(uShadowMap, sc.xy+vec2(float(x),float(y))*uShadowTexel).r;
      sum+=(sc.z-bias<=d)?1.0:0.0;
    }
  }
  return sum/9.0;
}

void main(){
  if(uClipEnabled==1 && uClipable>0.5 && dot(vWorld,uClipNormal)-uClipDistance>0.0) discard;
  vec3 N=normalize(vNormal);
  if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(uCamPos-vWorld);
  vec3 L=normalize(-uLightDir);
  vec3 color=uMatColor;
  vec3 lit;
  if(uUnlit==1){
    lit=color+uEmission;
  }else{
    float ndl=max(dot(N,L),0.0);
    float bands=max(1.0,uBands);
    float scaled=ndl*bands;
    float frac=scaled-floor(scaled);
    float w=max(fwidth(scaled),0.001)*0.75;
    float stepped=(floor(scaled)+smoothstep(0.5-w,0.5+w,frac))/bands;
    float shadow=uShadowEnabled==1?shadowFactor(N,L):1.0;
    float rough=clamp(uRoughness,0.05,1.0);
    vec3 ambient=uAmbientColor*uAmbientIntensity;
    vec3 diffuse=uLightColor*uLightIntensity*stepped*shadow;
    lit=color*(ambient+diffuse);
    vec3 H=normalize(L+V);
    float specRaw=pow(max(dot(N,H),0.0),mix(96.0,8.0,rough));
    float specBand=smoothstep(0.35,0.5,specRaw);
    float specAmount=(1.0-rough)*uSpecular*specBand*shadow*(0.45+0.55*ndl);
    lit+=uLightColor*specAmount*0.55;
    float fres=pow(1.0-max(dot(N,V),0.0),uRimPower);
    float rimBand=smoothstep(0.35,0.55,fres);
    float rimFace=0.35+0.65*max(dot(N,L)*0.5+0.5,0.0);
    lit+=uRimColor*uRimIntensity*rimBand*rimFace*uRimScale;
    if(uContactReceiver==1 && uContactCount>0){
      float occ=0.0;
      for(int i=0;i<8;i++){
        if(i>=uContactCount) break;
        vec4 cs=uContactShadows[i];
        float d=length(vWorld.xz-cs.xy)/max(0.001,cs.z);
        float fall=1.0-smoothstep(0.25,1.0,d);
        occ=max(occ,fall*cs.w);
      }
      lit*=(1.0-occ*0.55);
    }
    lit+=uEmission;
  }
  outColor=vec4(lit,1.0);
  outAux=vec4(normalize(N).xy*0.5+0.5, clamp(uId,0.0,254.0)/255.0, clamp(vDepth/40.0,0.0,1.0));
}`;

export const particleVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec4 color;
layout(location=2) in vec2 uv;
uniform mat4 uView;
uniform mat4 uViewProj;
out vec3 vColor;
out vec2 vUv;
out float vDepth;
void main(){
  vec4 w=vec4(position,1.0);
  vec4 vp=uView*w;
  gl_Position=uViewProj*w;
  vColor=color.rgb;
  vUv=uv;
  vDepth=max(0.1,-vp.z);
}`;

// Camera-facing billboards (instead of GL points) give reliable circular
// sprites under ANGLE MSAA and never inherit polygon outline halos.
export const particleFragment = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUv;
in float vDepth;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;
void main(){
  vec2 d=vUv*2.0-1.0;
  float r=length(d);
  if(r>1.0) discard;
  float shade=1.0-smoothstep(0.35,1.0,r)*0.45;
  // Alpha 0 tags emissive sprites so the composite never inks their edges.
  outColor=vec4(vColor*shade,0.0);
  outAux=vec4(0.5,0.5,254.0/255.0,clamp(vDepth/40.0,0.0,1.0));
}`;

export const fullscreenVertex = `#version 300 es
precision highp float;
out vec2 vUv;
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  vUv=p;
  gl_Position=vec4(p*2.0-1.0,0.0,1.0);
}`;

export const brightFragment = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
out vec4 outColor;
void main(){
  vec3 c=texture(uTex,vUv+uTexel*vec2(-1.0,-1.0)).rgb
        +texture(uTex,vUv+uTexel*vec2(1.0,-1.0)).rgb
        +texture(uTex,vUv+uTexel*vec2(-1.0,1.0)).rgb
        +texture(uTex,vUv+uTexel*vec2(1.0,1.0)).rgb;
  c*=0.25;
  vec3 bright=max(c-uThreshold,0.0)/(1.0-uThreshold+0.0001);
  outColor=vec4(bright,1.0);
}`;

export const blurFragment = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main(){
  vec3 c=texture(uTex,vUv).rgb*0.227027;
  c+=texture(uTex,vUv+uDir*1.384615).rgb*0.316216;
  c+=texture(uTex,vUv-uDir*1.384615).rgb*0.316216;
  c+=texture(uTex,vUv+uDir*3.230769).rgb*0.070270;
  c+=texture(uTex,vUv-uDir*3.230769).rgb*0.070270;
  outColor=vec4(c,1.0);
}`;

export const compositeFragment = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uColorTex;
uniform sampler2D uAuxTex;
uniform sampler2D uBloomTex;
uniform vec2 uTexel;
uniform vec3 uOutlineColor;
uniform float uOutlineStrength;
uniform float uThickness;
uniform float uNormalThreshold;
uniform float uDepthThreshold;
uniform float uBloomStrength;
out vec4 outColor;

vec3 auxNormal(vec4 a){
  vec2 e=a.rg*2.0-1.0;
  float z=sqrt(max(0.0,1.0-dot(e,e)));
  return vec3(e,z);
}

float edgeAt(vec2 uv, vec2 off){
  // Emissive particle billboards write alpha 0; MSAA resolves them to
  // fractional alpha at edges, so skip ink wherever either tap touches one.
  if(texture(uColorTex,uv).a<0.999 || texture(uColorTex,uv+off).a<0.999) return 0.0;
  vec4 a=texture(uAuxTex,uv);
  vec4 b=texture(uAuxTex,uv+off);
  float aId=a.b*255.0;
  float bId=b.b*255.0;
  bool aBg=aId<0.5;
  bool bBg=bId<0.5;
  if(aBg && bBg) return 0.0;
  float dEdge=smoothstep(uDepthThreshold,uDepthThreshold*2.2,abs(a.a-b.a));
  if(aBg || bBg) return dEdge*0.9;
  float idEdge=smoothstep(0.45,0.9,abs(aId-bId));
  float nDot=dot(auxNormal(a),auxNormal(b));
  float nEdge=smoothstep(uNormalThreshold*0.55,uNormalThreshold*1.25,1.0-nDot);
  return max(idEdge,max(nEdge*0.9,dEdge*0.65));
}

void main(){
  vec2 q=(vUv-0.5)*vec2(1.0,1.0);
  vec3 color=texture(uColorTex,vUv).rgb;
  // Soft vignette keeps the portrait frame cinematic without hiding the model.
  color*=1.0-0.22*smoothstep(0.28,0.78,length(q*vec2(1.25,0.92)));
  vec2 stepPx=uTexel*uThickness;
  float e=0.0;
  e=max(e,edgeAt(vUv,vec2(stepPx.x,0.0)));
  e=max(e,edgeAt(vUv,vec2(-stepPx.x,0.0)));
  e=max(e,edgeAt(vUv,vec2(0.0,stepPx.y)));
  e=max(e,edgeAt(vUv,vec2(0.0,-stepPx.y)));
  e=max(e,edgeAt(vUv,stepPx*0.72));
  e=max(e,edgeAt(vUv,-stepPx*0.72));
  e=max(e,edgeAt(vUv,vec2(stepPx.x*0.72,-stepPx.y*0.72)));
  e=max(e,edgeAt(vUv,vec2(-stepPx.x*0.72,stepPx.y*0.72)));
  float ink=smoothstep(0.22,0.58,e)*uOutlineStrength;
  color=mix(color,uOutlineColor,ink);
  vec3 bloom=texture(uBloomTex,vUv).rgb*uBloomStrength;
  color=min(vec3(1.0),color+bloom);
  outColor=vec4(color,1.0);
}`;
