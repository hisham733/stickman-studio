import {AbsoluteFill} from "remotion";
import {Cinema,CinemaCard} from "./Cinema";
import {model,state} from "./turbofan";

type Props = {frame:number; start:unknown; heading:unknown; first:unknown; second:unknown; label:unknown};

export function TurbofanStage({frame,start,heading,first,second,label}:Props){
  if(typeof start!=="number"||!Number.isInteger(start)||start%225!==0||frame<0||frame>=225)
    throw Error("Invalid cinematic shot position");
  if(typeof heading!=="string"||typeof label!=="string"||typeof first!=="string"||typeof second!=="string")
    throw Error("Missing cinematic caption");
  return <AbsoluteFill>
    <Cinema width={1080} height={1920} model={model} pose={state(start+frame)}/>
    <CinemaCard {...{frame,label,heading,first,second}} duration={225} language="ar" direction="rtl"/>
  </AbsoluteFill>;
}
