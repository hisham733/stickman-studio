import {useLayoutEffect, useRef} from "react";
import {AbsoluteFill, cancelRender} from "remotion";
import {createStage, type Frame} from "./stage";

type SceneProps = {
  width:number; height:number; pose:Frame;
  model:Parameters<typeof createStage>[1];
};

// Keep the canvas alive on shot changes. Render synchronously before capture.
export function Cinema({width,height,model,pose}:SceneProps){
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<ReturnType<typeof createStage>|null>(null);
  useLayoutEffect(()=>{
    const element=canvas.current!;
    const controller=createStage(element,model);
    stage.current=controller;
    const lost=()=>{
      controller.dispose();
      cancelRender(new Error("Cinematic WebGL2 context lost; render cancelled"));
    };
    element.addEventListener("webglcontextlost",lost);
    return ()=>{
      element.removeEventListener("webglcontextlost",lost);
      controller.dispose();
      stage.current=null;
    };
  },[model,width,height]);
  useLayoutEffect(()=>{stage.current!.draw(pose);},[model,width,height,pose]);
  return <canvas ref={canvas} width={width} height={height} style={{width:"100%",height:"100%"}}/>;
}

type CardProps = {
  frame:number; duration:number; label:string; heading:string;
  first:string; second:string; language?:string; direction?:"ltr"|"rtl";
};

export function CinemaCard({frame,duration,label,heading,first,second,language="en",direction="ltr"}:CardProps){
  return <AbsoluteFill style={{textAlign:"center",fontFamily:"'Noto Sans Arabic', sans-serif",fontWeight:700,
    color:"white",textShadow:"0 2px 10px #00101f, 0 0 24px #00101f",
    opacity:Math.min(1,frame/10,(duration-1-frame)/10),
    background:"linear-gradient(#030912eb,transparent 29%,transparent 58%,#030912d9 78%,#030912fa)"}}>
    <div dir="ltr" lang="en" style={{marginTop:135,color:"#71ddff",fontSize:39}}>{label}</div>
    <div style={{margin:"24px auto",width:115,height:5,background:"#ffa34a"}}/>
    <div lang={language} dir={direction} style={{fontSize:66}}>{heading}</div>
    <div lang={language} dir={direction} style={{position:"absolute",top:1510,left:"5%",width:"90%",fontSize:47,lineHeight:1.9}}>
      <div>{first}</div><div style={{color:"#92e5ff"}}>{second}</div>
    </div>
  </AbsoluteFill>;
}
