import {Geometry, camera, cameraPath, easeBetween, radial, smooth, tau} from "./geometry";
import type {V} from "./geometry";

export function state(frame:number){
  if(!Number.isInteger(frame)||frame<0||frame>=3600)throw Error("Frame outside film");
  const t=frame<900?frame/90:frame/30-20;
  const ease=(a:number,b:number)=>easeBetween(t,a,b);
  const view=(eye:V,target:V,focal:number,down:V=[0,0,1])=>camera(eye,target,down,focal);
  const spin=t<10?1.88495559*(t-7.65-3.55*Math.tanh((t-7.65)/3.55))+.09*(t-7.65)+.018:
    t<25?.58*(t-10):.58*15+(t-25)*.72;
  const shot=(id:string,cam:ReturnType<typeof camera>)=>({
    id,time:t,spin,...cam,ignition:ease(25,29),heatCenter:617,
    flight:id==="flight"?t-92.5:undefined,
  });
  if(t<10){
    const x=-640*(1-ease(-1,5.7))**1.2+85*ease(3.2,7.4);
    const z=-860+104*Math.min(t,7.8)+72*ease(0,4)+79*Math.tanh(Math.max(0,t-7.8)/.76);
    const b=.18*Math.cos(.64*t);
    return shot("intake",view([x,-170*(1-ease(-1,5.6)),z],[85*ease(2.5,7.1),0,z+Math.max(117,-z+45)],970,[Math.sin(b),Math.cos(b),0]));
  }
  if(t<25){
    return shot("compressor",cameraPath(t,9,25,[510,-160,15],[250,100,387],[0,0,264],[0,0,402],1120));
  }
  if(t<40){
    return shot("heat",cameraPath(t,25,40,[375,-163,375],[247,87,615],[33,0,578],[33,0,610],990));
  }
  if(t<55){
    return shot("heat",cameraPath(t,40,55,[390,127,588],[318,-126,903],[12,0,756],[12,0,812],990));
  }
  if(t<70){
    const q=ease(55,70);
    return shot("shafts",view([850-225*Math.sin(Math.PI*q),-170+320*q,930-945*q],[0,0,480-104*q],904));
  }
  if(t<85){
    const q=ease(70,85);
    return shot(t<77.5?"exit":"bypass",view([440+205*q,130-200*q,887+410*q],[0,0,1014-58*q],990));
  }
  if(t<92.5){
    const q=ease(85,93);
    return shot("assembly",view([1080-150*q,180-380*q,164-355*q],[0,0,474],1110));
  }
  const q=ease(92.5,100);
  return shot("flight",view([60-36*q,-2-3*q,-74-4*q],[0,-.78*(.5425*ease(93.6,97)+11*(Math.max(0,t-95)/5)**1.7),0],2030,[0,1,0]));
}

function plane(g:Geometry){
  const radius=(z:number)=>1.93*Math.sqrt(Math.max(.00001,1-(Math.max(0,-z-13)/6)**2))*(1-.98*smooth((z-9)/11));
  g.surface(88,108,9,0,(u,v)=>{
    const z=-19+39*v;
    const p=radial(radius(z),tau*u,z);
    p[1]+=.48*(1-smooth(v*6))-.93*smooth((z-8)/11);
    return p;
  });
  g.surface(20,16,6,0,(u,v)=>[.29*Math.sin(tau*v),-1-6*u,14.5+4*u+Math.cos(tau*v)*(3-2*u)]);
  g.surface(1,1,10,0,(u,v)=>[(u-.5)*24,4.02,(v-.5)*400]);
  for(const k of [-1,1]){
    for(let j=0;j<48;j++)g.surface(1,1,11,7*j,(u,v)=>[11.8*k+.15*u,4,v]);
    for(let i=0;i<32;i++)g.surface(3,2,1,0,(u,v)=>radial(1.949,k>0?-.3+u*.145:Math.PI+.3-u*.145,i*.72-12.6+v*.195));
    g.surface(10,8,1,0,(u,v)=>{
      const z=-17.9+v*1.96+.62*u;
      const p=radial(radius(z)+.04,-Math.PI/2+k*(.035+v*1.27+.18*u),z);
      p[1]+=.48*(1-smooth((z+19)/6.5));
      return p;
    });
    for(const tail of [false,true])g.surface(30,16,9,0,(u,v)=>[
      k*(1+u*(tail?6.5:18)),(tail?-1.2:.95)-u*(tail?.8:2)-u**22*1.3+Math.sin(tau*v)*(.43-.33*u),
      (tail?14:0)+u*(tail?3:9)+Math.cos(tau*v)*(tail?1.85:4)*(1-.79*u)]);
    for(const disk of [false,true])g.surface(40,10,disk?5:6,0,(u,v)=>{
      const [x,y,z]=radial(disk?1.43*v:1.46-.3*v*v,tau*u,disk?-6.01:-6+5*v);
      return [x+k*6,y+2,z];
    });
    for(const nose of [false,true]){
      const x=k*(nose?.22:2.65),z=nose?-12:2.8;
      g.surface(12,1,0,0,(u,v)=>[x+.08*Math.sin(tau*u),1.25+v*2.15,z+.08*Math.cos(tau*u)]);
      g.surface(20,12,5,0,(u,v)=>[x+.21*Math.sin(tau*v),3.46+Math.cos(tau*u)*(.41+.13*Math.cos(tau*v)),z+Math.sin(tau*u)*(.41+.13*Math.cos(tau*v))]);
    }
  }
}

export function model(id:string){
  const g=new Geometry();
  if(id==="flight"){plane(g);return g.pack();}
  if(id==="shafts"){
    g.shell(0,13,868,13,3);
    g.shell(324,25,763,25,2,true);
    for(const z of [24,350,765,857]){
      const high=z===350||z===765;
      g.shell(z-9,high?25:13,z,55,high?2:6);
      g.rotor(z===24?18:24,z,54,z===24?190:113,z===24?58:30,high?2.5:1,high?2:0);
    }
    return g.pack();
  }
  const cut=id!=="intake";
  if(!cut||id==="assembly"){
    for(const [z,r,z2,r2,mat] of [[-118,198,-114,194,0],[-114,194,-96,193,6],[-96,193,-94,193,3],
      [-94,193,45,193,1],[-118,198,-118,207,0],[-118,207,-115,215,0],[-115,215,-105,223,0],
      [-105,223,-70,232,6],[-70,232,-65,233,2],[-65,233,395,213,1],[45,193,410,173,6]])
      g.shell(z,r,z2,r2,mat,cut);
    g.rotor(18,0,54,190,58,1,0);
    g.surface(96,24,1,0,(u,v)=>radial(56*Math.sin(v*Math.PI/2),tau*u,-105*Math.cos(v*Math.PI/2)));
    g.surface(100,1,0,1,(u,v)=>{
      const h=.01+u*.78;
      return radial(56.5*Math.sin(h),u*8+(v-.5)*(.69-.55*u),-105.6*Math.cos(h));
    });
    g.shell(0,56,70,53,6);
    if(!cut)g.rotor(32,100,120,193,40,0,6);
    for(let j=0;j<40;j++)g.tracer(j%5===0?94:142+j%5*8,j*2.4,-390,53,j*173);
  }
  if(!cut||id==="assembly"||id==="compressor"){
    g.shell(59,117,65,123,0,cut);
    g.shell(65,123,500,115,1,cut);
    g.shell(59,117,65,111,2,cut);
    g.shell(65,111,510,103,6,cut);
    g.shell(65,52,520,89,1);
    for(let i=0;i<(cut?8:3);i++){
      const z=188+i*40,r=62+i*3.25;
      g.shell(z-9,r+3,z+9,r+3,6);
      g.rotor(24+i*2,z,r,108-.72*i,16,i<3?1:2.5,i<3?0:2);
      g.rotor(26+i*2,z+20,r+4,109-.72*i,-14,0,6);
    }
  }
  if(id==="heat"||id==="assembly"){
    g.shell(490,90,545,67,6);g.shell(545,67,680,69,1);g.shell(680,69,710,77,2);
    g.shell(490,105,538,133,6,true);g.shell(538,133,655,129,1,true);g.shell(655,129,712,111,6,true);
    for(let i=0;i<16;i++){
      const [x,y]=radial(97,tau*i/16,0);
      g.surface(18,1,0,0,(u,v)=>[x+(9-3*v)*Math.cos(tau*u),y+(9-3*v)*Math.sin(tau*u),530+14*v]);
      g.flame(x,y,544,130,12);
    }
  }
  if(["exit","bypass","heat","assembly"].indexOf(id)>=0){
    g.shell(710,77,884,48,1);g.shell(710,111,890,128,6,true);
    for(let i=0;i<5;i++){
      const z=726+i*35,r=76-i*5.7;
      g.rotor(21+i,z-12,r+3,111+3*i,11,0,6);
      g.rotor(20+i,z,r-2,110+3*i,-18,i<2?2.5:1,i<2?2:0);
    }
    g.shell(883,49,1050,.3,6);
    g.shell(879,128,931,139,1,true);g.shell(931,139,1058,111,0,true);
    g.shell(1058,111,1063,111,2,true);
    if(id==="bypass")g.shell(625,187,962,156,6,true);
    if(id==="exit"||id==="bypass")for(let j=0;j<34;j++)
      g.tracer(id==="bypass"&&j%2?153:83,j*2.4,990,48,j*173,id==="exit"||j%2===0);
  }
  return g.pack();
}
