'use strict';

class CityMap {
  static stage = [-1.9,-.4];
  static stops = [[.2,2.45],[5.9,-.6],[-1.15,-3.75],[3.4,-3.65]];
  static busRoutes = [
    [[.2,2.45],[4.5,2.45],[6.6,2.45],[6.6,4.05],[-6.6,4.05],[-6.6,2.45],[.2,2.45]],
    [[5.9,-.6],[6.6,-.6],[6.6,-3.75],[3.15,-3.75],[3.15,-.6],[5.9,-.6]],
    [[-1.15,-3.75],[3.15,-3.75],[3.15,-5.15],[-6.6,-5.15],[-6.6,-3.75],[-1.15,-3.75]]
  ];
  static colors = ['#fce38f','#82d7fc','#c0a8fc','#87e8be'];
  constructor(canvas, pins) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.pins=pins;
    this.background=document.createElement('canvas');
  }
  project(x,y,z=0) {
    return [this.width*.5+(x-y*.73)*this.scale,this.height*.53+(x*.325+y*.54-z)*this.scale];
  }
  ready() {
    const {width,height}=this.canvas.getBoundingClientRect();
    if (!width || !height) return false;
    const ratio=Math.min(window.devicePixelRatio || 1,2);
    if (width===this.width && height===this.height && ratio===this.ratio) return true;
    this.width=width; this.height=height; this.ratio=ratio;
    this.scale=Math.min(width/24.2,height/11.5);
    this.canvas.width=this.background.width=Math.ceil(width*ratio);
    this.canvas.height=this.background.height=Math.ceil(height*ratio);
    this.ctx.setTransform(ratio,0,0,ratio,0,0);
    this.bg=this.background.getContext('2d');
    this.bg.setTransform(ratio,0,0,ratio,0,0);
    this.drawLandscape();
    this.pins.forEach((pin,i)=>{
      const [x,y]=this.project(...CityMap.stops[i],.16);
      pin.style.left=x+'px'; pin.style.top=y+'px';
    });
    return true;
  }
  polygon(ctx,points,fill,stroke) {
    ctx.beginPath();
    points.forEach(([x,y,z],i)=>ctx[i?'lineTo':'moveTo'](...this.project(x,y,z)));
    ctx.closePath();
    if (fill) {ctx.fillStyle=fill;ctx.fill();}
    if (stroke) {ctx.strokeStyle=stroke;ctx.stroke();}
  }
  ground(ctx,x,y,w,d,color,stroke) {
    this.polygon(ctx,[[x,y],[x+w,y],[x+w,y+d],[x,y+d]],color,stroke);
  }
  block(ctx,x,y,w,d,h,colors) {
    this.polygon(ctx,[[x,y+d,0],[x+w,y+d,0],[x+w,y+d,h],[x,y+d,h]],colors[0]);
    this.polygon(ctx,[[x+w,y,0],[x+w,y+d,0],[x+w,y+d,h],[x+w,y,h]],colors[1]);
    this.polygon(ctx,[[x,y,h],[x+w,y,h],[x+w,y+d,h],[x,y+d,h]],colors[2],colors[3]);
  }
  line(ctx,points,color,width) {
    ctx.beginPath();
    points.forEach(([x,y,z],i)=>ctx[i?'lineTo':'moveTo'](...this.project(x,y,z)));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  glow(ctx,x,y,z,r,color) {
    const [sx,sy]=this.project(x,y,z);
    const gradient=ctx.createRadialGradient(sx,sy,0,sx,sy,r);
    gradient.addColorStop(0,color);gradient.addColorStop(1,'transparent');
    ctx.fillStyle=gradient;ctx.fillRect(sx-r,sy-r,2*r,2*r);
  }
  drawLandscape() {
    const ctx=this.bg;
    const shade=ctx.createRadialGradient(this.width*.5,this.height*.53,0,this.width*.5,this.height*.52,this.width*.58);
    shade.addColorStop(0,'#142538');shade.addColorStop(.6,'#0b1525');shade.addColorStop(1,'#070d17');
    ctx.fillStyle=shade;ctx.fillRect(0,0,this.width,this.height);
    ctx.lineWidth=1;
    for(let n=-15;n<=15;n++){
      this.line(ctx,[[n,-14],[n,14]],'#33476128',.7);
      this.line(ctx,[[-14,n],[14,n]],'#33476128',.7);
    }
    this.block(ctx,-8.4,-5.85,16.8,11.7,-.36,['#12233a','#182a41','#0e1a2b']);
    this.ground(ctx,-8.4,-5.85,16.8,11.7,'#152234','#40536b');
    for(const x of [-6.6,-3.75,3.15,6.6]){
      this.ground(ctx,x-.34,-5.55,.68,10.95,'#213247','#2e4259');
      this.line(ctx,[[x,-5.45],[x,5.39]],'#6f819352',1);
    }
    for(const y of [-5.15,-3.75,-.6,2.45,4.05]){
      this.ground(ctx,-8.1,y-.31,16.2,.62,'#213247','#2e4259');
      this.line(ctx,[[-8.05,y],[8.05,y]],'#6f819352',1);
    }
    CityMap.busRoutes.forEach((path,i)=>{
      ctx.setLineDash([4,6]);
      this.line(ctx,path,CityMap.colors[i]+'68',1);
      ctx.setLineDash([]);
    });
    this.ground(ctx,-3.37,-3.33,6.15,2.3,'#193244','#46627a');
    this.ground(ctx,-3.37,-.22,6.15,2.26,'#1d3643','#47626e');
    this.ground(ctx,-2.65,-1.15,2.25,1.25,'#32505d','#7290a3');
    const buildings=[];
    const addStrip=(x1,x2,y1,y2)=>{
      for(let x=x1;x<x2-.30;x+=.85) for(let y=y1;y<y2-.30;y+=.92) {
        const seed=Math.abs(Math.sin(x*28.67+y*43.37)*8387)%1;
        if(seed>.16) buildings.push({x,y,w:.52+seed*.18,d:.55,h:.22+seed**2*1.66,seed});
      }
    };
    for(const ys of [[-4.76,-4.02],[-3.27,-.96],[-.15,2.08],[2.85,3.77],[4.41,5.45]]) {
      addStrip(-8.03,-6.99,...ys);addStrip(-6.13,-4.12,...ys);
      addStrip(3.65,6.29,...ys);addStrip(7.04,8.13,...ys);
    }
    addStrip(-3.25,2.75,-4.76,-4.05);
    addStrip(-3.3,2.7,4.42,5.49);
    const trees=[];
    for(let x=-3.1;x<2.8;x+=.52) trees.push([x,-3.05],[x,1.92]);
    for(let x=-6.04;x<-4;x+=.5) trees.push([x,2.98]);
    const objects=[
      ...buildings.map(b=>({depth:b.x*.325+b.y*.54,draw:()=>this.building(ctx,b)})),
      ...trees.map(([x,y])=>({depth:x*.325+y*.54,draw:()=>this.tree(ctx,x,y)})),
      {depth:-.92,draw:()=>this.stage(ctx)},
      ...CityMap.stops.map(([x,y],i)=>({depth:x*.325+y*.54,draw:()=>this.shelter(ctx,x,y,i)}))
    ];
    objects.sort((a,b)=>a.depth-b.depth).forEach(o=>o.draw());
    for(const [x,y] of [[-6.6,2.45],[-3.75,-.6],[3.15,2.45],[6.6,2.45],[3.15,-3.75],[-3.75,-3.75],[-6.6,-3.75],[6.6,-3.75],[-3.75,4.05]]){
      this.line(ctx,[[x+.21,y+.19],[x+.21,y+.19,.43]],'#a39b77',1);
      this.glow(ctx,x+.21,y+.19,.43,11,'#ffd78981');
      const [sx,sy]=this.project(x+.21,y+.19,.43);
      ctx.fillStyle='#ffe8a7';ctx.fillRect(sx-1,sy-1,2,2);
    }
  }
  building(ctx,{x,y,w,d,h,seed}) {
    this.ground(ctx,x-.09,y-.08,w+.24,d+.24,'#1d2c42');
    const palette=seed>.63 ? ['#3c465d','#26344d','#506278','#658098'] : ['#293c56','#1e3048','#3d536b','#4d6881'];
    ctx.lineWidth=.65;this.block(ctx,x,y,w,d,h,palette);
    if(h>.55) this.block(ctx,x+.13,y+.11,w*.43,d*.44,h+.04,['#435975','#324a62','#536c86']);
    for(let z=.19;z<h-.07;z+=.23) {
      for(let j=0;j<2;j++){
        const start=x+.10+j*w*.43;
        const color=(Math.floor(z*53+seed*91+j*5)%5<2) ? '#c7aa73' : '#6089a1';
        this.line(ctx,[[start,y+d+.01,z],[start+w*.21,y+d+.01,z]],color,1.3);
      }
    }
  }
  tree(ctx,x,y){
    this.block(ctx,x,y,.09,.09,.14,['#524959','#344456','#4b565f']);
    this.block(ctx,x-.1,y-.09,.29,.28,.33,['#235053','#1b4049','#3b6861']);
    this.block(ctx,x-.047,y-.04,.18,.17,.43,['#305d5c','#265252','#4d786b']);
  }
  stage(ctx){
    const [x,y]=CityMap.stage;
    this.glow(ctx,x,y,.1,70,'#805ffa68');
    this.block(ctx,x-.82,y-.44,1.35,.76,.34,['#49396a','#2f3356','#7768a4','#a58ff1']);
    this.block(ctx,x-.82,y-.44,.13,.76,.92,['#6856a4','#7254ad','#a486ff']);
    this.block(ctx,x+.46,y-.44,.13,.76,.92,['#6856a4','#7254ad','#a486ff']);
    this.line(ctx,[[x-.75,y-.36,.92],[x+.52,y-.36,.92]],'#b5a6ff',1.8);
    this.line(ctx,[[x-.58,y-.34,.58],[x+.37,y-.34,.58]],'#b28efa',2);
  }
  shelter(ctx,x,y,i){
    const color=CityMap.colors[i];
    this.glow(ctx,x,y,0,25,color+'5a');
    this.ground(ctx,x-.28,y-.15,.55,.32,'#304760',color+'a0');
    this.block(ctx,x-.22,y-.13,.44,.20,.16,['#426080','#31465f',color]);
  }
  routePosition(path,progress) {
    let left=Math.max(0,Math.min(.999999,progress))*path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-path[i][0],p[1]-path[i][1]),0);
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1], [dx,dy]=[path[i][0]-x,path[i][1]-y];
      const length=Math.hypot(dx,dy);
      if(left<=length) return [x+dx*left/length,y+dy*left/length,dx,dy];
      left-=length;
    }
    return [...path.at(-1),1,0];
  }
  draw(run,time,metroClosed) {
    if (!this.ready()) return;
    const ctx=this.ctx;
    ctx.drawImage(this.background,0,0,this.width,this.height);
    if(!run.config.metro){
      const [x,y]=this.project(...CityMap.stops[3],.04);
      ctx.fillStyle='#f59a97'; ctx.font='12px system-ui';ctx.textAlign='center';ctx.direction=document.documentElement.dir;ctx.fillText('× '+metroClosed,x,y-7);
    }
    const queues=[0,0,0,0];
    const sample=Math.max(1,Math.ceil(run.agents.length/760));
    for(const p of run.agents){
      if(p.id%sample || p.start>time || (p.boarded!==null && p.boarded<=time)) continue;
      const end=CityMap.stops[p.stop], start=CityMap.stage;
      let x,y;
      if(time>=p.arrival){
        const row=queues[p.stop]++;
        x=end[0]-.20-(row%12)*.079; y=end[1]+.19+Math.floor(row/12)*.083;
      } else {
        const progress=(time-p.start)/(p.arrival-p.start);
        const lane=p.stop===0 ? 1.57 : p.stop===2 ? -2.67 : -.57;
        const path=[start,[-.75,lane],[end[0]-.21,lane],[end[0],end[1]]];
        [x,y]=this.routePosition(path,progress);
        x+=((p.id%13)-6)*.025;y+=((p.jitter%11)-5)*.043;
      }
      const [sx,sy]=this.project(x,y,.045);
      ctx.fillStyle=CityMap.colors[p.stop];ctx.globalAlpha=.87;
      ctx.beginPath();ctx.arc(sx,sy,Math.max(1.1,this.scale*.041),0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    run.buses.forEach(bus=>{
      const f=((time-bus.first)%bus.loop+bus.loop)%bus.loop/bus.loop;
      const [x,y,dx,dy]=this.routePosition(CityMap.busRoutes[bus.stop],f);
      const [sx,sy]=this.project(x,y,.075),[tx,ty]=this.project(x+dx,y+dy,.075);
      ctx.save();ctx.translate(sx,sy);ctx.rotate(Math.atan2(ty-sy,tx-sx));
      const width=Math.max(11,this.scale*.40);
      ctx.fillStyle='#68eccb';ctx.shadowColor='#50eac9';ctx.shadowBlur=8;
      ctx.fillRect(-width*.5,-3,width,6);
      ctx.shadowBlur=0;ctx.fillStyle='#24475b';ctx.fillRect(width*.09,-2,width*.20,4);
      ctx.fillStyle='#ecfff3';ctx.fillRect(width*.42,-2,2,4);ctx.restore();
    });
    if(run.config.rain){
      ctx.strokeStyle='#88bafd29';ctx.lineWidth=.8;ctx.beginPath();
      for(let i=0;i<74;i++){
        const x=(i*73.117+time*1.43)%this.width,y=(i*34.443+time*4.8)%this.height;
        ctx.moveTo(x,y);ctx.lineTo(x-4,y+9);
      }
      ctx.stroke();
    }
  }
}
