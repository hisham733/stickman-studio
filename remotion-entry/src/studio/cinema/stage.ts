import {vertex,fragment} from "./lighting";
import type {Geometry, camera} from "./geometry";

export type Frame = ReturnType<typeof camera> & {
  time:number; spin:number; id:string; ignition?:number; heatCenter?:number; flight?:number;
};
type Mesh = ReturnType<Geometry["pack"]>;

// Own one context per mounted stage. Upload only on model changes, never on seek within a shot.
export function createStage(canvas:HTMLCanvasElement, model:(id:string)=>Mesh){
  const gl=canvas.getContext("webgl2",{depth:true,alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(!gl||!gl.getContextAttributes()?.depth) throw Error("Cinematic scenes require WebGL2 depth");
  const ext=gl.getExtension("WEBGL_debug_renderer_info");
  const device=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):"";
  if(!/ANGLE/i.test(device)||/swiftshader|llvmpipe|softpipe|software|warp\b/i.test(device))
    throw Error(`Verified hardware ANGLE WebGL2 required for cinematic scenes: ${device}`);
  const program=gl.createProgram();
  if(!program)throw Error("Cannot allocate cinematic program");
  function compile(ctx:WebGL2RenderingContext,p:WebGLProgram,type:number,code:string){
    const shader=ctx.createShader(type);
    if(!shader)throw Error("Shader allocation failed");
    try{
      ctx.shaderSource(shader,code);
      ctx.compileShader(shader);
      if(!ctx.getShaderParameter(shader,ctx.COMPILE_STATUS))throw Error(String(ctx.getShaderInfoLog(shader)));
      ctx.attachShader(p,shader);
    }finally{ctx.deleteShader(shader);}
  }
  const vb=gl.createBuffer(),ib=gl.createBuffer();
  let disposed=false;
  const dispose=()=>{
    if(disposed)return;
    disposed=true;
    gl.useProgram(null);gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteProgram(program);
  };
  try{
    if(!vb||!ib)throw Error("Mesh allocation failed");
    compile(gl,program,gl.VERTEX_SHADER,vertex);
    compile(gl,program,gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(String(gl.getProgramInfoLog(program)));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    for(const i of [0,1,2]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,32,i*12);
    }
  }catch(e){dispose();throw e;}
  const loc=(name:string)=>gl.getUniformLocation(program,name);
  const u={eye:loc("eye"),forward:loc("forward"),right:loc("rightDir"),down:loc("downDir"),
    focal:loc("focal"),time:loc("time"),spin:loc("spin"),halfSize:loc("halfSize"),
    ignition:loc("ignition"),heatCenter:loc("heatCenter"),flight:loc("flight")};
  let active="",count=0;
  return {dispose,device,draw(s:Frame){
    if(disposed)throw Error("Cinematic stage disposed");
    if(gl.isContextLost())throw Error("Cinematic context lost");
    if(s.id!==active){
      const mesh=model(s.id);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
      count=mesh.indices.length;
      active=s.id;
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    if(s.flight!==undefined)gl.clearColor(.76,.55,.42,1);
    else gl.clearColor(.028,.075,.14,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(u.eye,s.eye);gl.uniform3fv(u.forward,s.forward);
    gl.uniform3fv(u.right,s.right);gl.uniform3fv(u.down,s.down);
    gl.uniform1f(u.spin,s.spin);gl.uniform1f(u.time,s.time);gl.uniform1f(u.focal,s.focal);
    gl.uniform2f(u.halfSize,canvas.width/2,canvas.height/2);
    gl.uniform1f(u.ignition,s.ignition??0);gl.uniform1f(u.heatCenter,s.heatCenter??0);
    gl.uniform1f(u.flight,s.flight??-1);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
    const error=gl.getError();
    if(gl.isContextLost())throw Error("Cinematic context lost during drawing");
    if(error!==gl.NO_ERROR)throw Error("Cinematic WebGL error "+error);
  }};
}
