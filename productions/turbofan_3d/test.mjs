// node 24+, from any directory. Strip only TS syntax. Keep bundler imports unmodified on disk.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const read=name=>readFileSync(new URL(name,import.meta.url),"utf8");
const url=name=>"data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(
  read("../../remotion-entry/src/studio/cinema/"+name+".ts"))).toString("base64");
const scene=stripTypeScriptTypes(read("../../remotion-entry/src/studio/cinema/turbofan.ts"))
  .replace('"./geometry"',JSON.stringify(url("geometry")));
const {model,state}=await import("data:text/javascript;base64,"+Buffer.from(scene).toString("base64"));
const production=JSON.parse(read("./studio_production.json"));
assert.equal(production.renderer,"hybrid");
assert.equal(production.shots.length,16);
const cache=new Set(), timeline=[];
for(let i=0;i<3600;i++){
  const shot=production.shots[Math.floor(i/225)];
  assert.equal(shot.params.start+i%225,i);
  assert.equal(shot.params.variant,"cinematic-3d");
  assert.equal(shot.durationInFrames,225);
  const s=state(i);
  for(const axis of [s.down,s.right,s.forward])assert.ok(Math.abs(Math.hypot(...axis)-1)<1e-8);
  assert.ok([...s.eye,s.focal,s.spin,s.time].every(Number.isFinite));
  timeline.push(s);
  if(cache.has(s.id))continue;
  cache.add(s.id);
  const {vertices,indices}=model(s.id);
  assert.ok(vertices.length>0 && vertices.length%8===0 && vertices.every(Number.isFinite));
  assert.ok(indices.length>0 && indices.length%3===0 && indices.every(x=>x<vertices.length/8));
  if(process.env.DUMP){
    writeFileSync(process.env.DUMP+"/"+s.id+".v",vertices);
    writeFileSync(process.env.DUMP+"/"+s.id+".i",indices);
  }
}
assert.equal(cache.size,8);
for(let j=0;j<3600;j++){const i=j*197%3600;assert.deepEqual(state(i),timeline[i]);}
for(const i of [-1,3600,0.5])assert.throws(()=>state(i));
if(process.env.DUMP){
  writeFileSync(process.env.DUMP+"/poses.json",JSON.stringify(timeline));
  const shaders=await import(url("lighting"));
  for(const name of ["vertex","fragment"])writeFileSync(process.env.DUMP+"/"+name,shaders[name]);
}
console.log("Passed 3600 frames, shuffled seeks and 8 mesh sets");

// Exercise resource lifecycle and seek caching without pretending this is hardware validation.
const stageSource=stripTypeScriptTypes(read("../../remotion-entry/src/studio/cinema/stage.ts"))
  .replace('"./lighting"',JSON.stringify(url("lighting")));
const {createStage}=await import("data:text/javascript;base64,"+Buffer.from(stageSource).toString("base64"));
const calls=[];
const gl=new Proxy({
  getContextAttributes:()=>({depth:true}),getExtension:()=>({UNMASKED_RENDERER_WEBGL:1}),
  getParameter:()=>"SwiftShader",getShaderParameter:()=>true,getProgramParameter:()=>true,
  isContextLost:()=>false,getError:()=>0,NO_ERROR:0
},{get:(target,k)=>target[k]??((...args)=>{calls.push(k);return {};})});
const canvas={getContext:()=>gl,width:1080,height:1920};
assert.throws(()=>createStage(canvas,model),/hardware/);
gl.getParameter=()=>"ANGLE (SwiftShader)";
assert.throws(()=>createStage(canvas,model),/ANGLE/);
gl.getParameter=()=>"ANGLE (NVIDIA, Mock GPU)";
const ctx=createStage(canvas,model);
for(const f of [0,890,40,1234,1500,1])ctx.draw(state(f));
gl.isContextLost=()=>true;
assert.throws(()=>ctx.draw(state(1)), /context lost/);
ctx.dispose();
ctx.dispose();
assert.throws(()=>ctx.draw(state(1)), /disposed/);
for(const [method,count] of [["bufferData",8],["drawElements",6],["deleteBuffer",2],["deleteProgram",1]]){
  assert.equal(calls.filter(k=>k===method).length,count);
}
console.log("Hardware refusal, upload caching and disposal passed with mocked GL");
