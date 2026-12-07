'use strict';

// Draws the Future events district map on its canvas: streets, the route out of the district,
// reported road closures and the venue, rail and pickup markers. future-toronto-ui.js passes the labels.
const CityFutureDistrictMap={
  draw(canvas,{site,route,roads,torontoRoads,labels,stations=[]}){
    const ctx=canvas.getContext('2d');
    const project=site.project;
    const unit=Math.max(1,840/(canvas.clientWidth||840));
    function trace(path){
      for(const [i,point] of path.entries()){
        const [x,y]=project(point);
        if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      }
    }
    function line(path,color,width){
      if(!path?.length)return;
      ctx.beginPath();trace(path);
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    const boxes=[];
    function text(x,y,label,colour,font,size){
      ctx.font=font+' '+size*unit+'px system-ui';
      ctx.textAlign='left';ctx.textBaseline='middle';ctx.direction='ltr';
      const width=ctx.measureText(label).width;
      const left=Math.max(8,Math.min(832-width,x));
      const top=Math.max(size*unit,Math.min(510-size*unit,y));
      const bounds=[left-4,top-size*unit*.6,left+width+4,top+size*unit*.6];
      if(boxes.some(([a,b,c,d])=>bounds[0]<c&&bounds[1]<d&&bounds[2]>a&&bounds[3]>b))return false;
      boxes.push(bounds);
      ctx.strokeStyle='#0e1925';ctx.lineWidth=3*unit;ctx.strokeText(label,left,top);
      ctx.fillStyle=colour;ctx.fillText(label,left,top);
      return true;
    }
    ctx.fillStyle='#0e1925';ctx.fillRect(0,0,840,510);
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const [,,kind,,path] of torontoRoads?CityTorontoStreets.roads:[]){
      const style={
        'Major Arterial':['#476078',3],'Minor Arterial':['#395368',2.6],
        'Major Railway':['#617198',1.5],'Major Shoreline':['#3a7895',2.25]
      }[kind]||['#253a4c',1.3];
      line(path,...style);
    }
    if(site.streets){
      const {layers}=site.streets;
      for(const [kind,fill,border] of [
        ['green','#12272e','#1a343d'],['water','#173945','#2c5568'],
        ['building','#182733','#20313f'],['stadium','#223a43','#46626f']
      ]){
        ctx.beginPath();
        for(const path of layers[kind]||[]){trace(path);ctx.closePath();}
        ctx.fillStyle=fill;ctx.fill();
        ctx.strokeStyle=border;ctx.lineWidth=1;ctx.stroke();
      }
      for(const [kind,colour,width] of [
        ['path','#273d4a',1.15],['road','#354e62',1.8],['major','#526c82',3],
        ['rail','#6979a3',1.8],['tunnel','#5b6c91',1.6]
      ]){
        ctx.setLineDash(kind==='tunnel'?[5,5]:[]);
        for(const path of layers[kind]||[])line(path,colour,width);
      }
      ctx.setLineDash([]);
      line(route.outgoing,'#0e1925',7);
    }
    line(route.outgoing,'#71e1c5',4);
    for(const item of roads)line(item.points,item.closed?'#ff998c':'#f1b760',4);
    const markers=[
      [project(site.field),labels.venue,'#f2fb94',-11],
      [project(site.railPoint),labels.rail,'#a9bcff',-9],
      [project(site.pickup),labels.pickup,'#71e1c5',18],
      // The other nearby stations (future-stations.js), in map metres already.
      ...stations.map(([point,label])=>[project(point),label,'#c9b8ff',-9])
    ];
    for(const [[left,top],,colour] of markers){
      ctx.beginPath();ctx.arc(left,top,4.5*unit,0,Math.PI*2);
      ctx.strokeStyle='#0e1925';ctx.lineWidth=2.5*unit;ctx.stroke();
      ctx.fillStyle=colour;ctx.fill();
      boxes.push([left-5*unit,top-5*unit,left+5*unit,top+5*unit]);
    }
    for(const [[left,top],label,colour,offset] of markers){
      ctx.font='bold '+14*unit+'px system-ui';
      const right=left+12*unit;
      const leftOfMarker=left-12*unit-ctx.measureText(label).width;
      const placements=[[right,offset],[right,-offset],[leftOfMarker,offset],[leftOfMarker,-offset]];
      placements.some(([x,y])=>text(x,top+y*unit,label,colour,'bold',14));
    }
    if(site.streets){
      const scale=250*840/site.streets.width;
      const x=16*unit,y=510-17*unit;
      ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x,y);ctx.lineTo(x+scale,y);ctx.lineTo(x+scale,y-4);
      ctx.strokeStyle='#a6b7c8';ctx.lineWidth=1.4*unit;ctx.stroke();
      text(x,y-13*unit,'250 m','#a6b7c8','500',11);
      text(840-31*unit,17*unit,'↑ N','#a6b7c8','600',11);
      let shown=0;
      for(const [label,point] of site.streets.labels){
        const [left,top]=project(point);
        if(text(left+4,top-8,label,'#a6b7c8','500',11))shown++;
        if(shown>=(unit>1.8?3:7))break;
      }
    }
  }
};
