'use strict';
// Keeps map labels inside the map and off each other.
// Each box is anchored at its bottom centre (CSS translate(-50%,-100%)).
const CityPinLayout=(()=>{
  const EDGE=4, GAP=3;
  function clampX(x,w,width){
    const half=w/2;
    if(width<=w+EDGE*2) return width/2;
    return Math.min(Math.max(x,half+EDGE),width-half-EDGE);
  }
  function overlaps(a,b){
    return Math.abs(a.x-b.x)<(a.w+b.w)/2+GAP && a.y-a.h<b.y+GAP && b.y-b.h<a.y+GAP;
  }
  // boxes: [{x,y,w,h}] or null for hidden ones. Earlier boxes keep priority.
  // obstacles: fixed boxes drawn on the canvas (same anchoring) that labels should not cover.
  function layout(boxes,width,height,obstacles=[]){
    const placed=obstacles.filter(Boolean).map(box=>({...box}));
    return boxes.map(box=>{
      if(!box) return null;
      const minY=Math.min(box.h+EDGE,height), maxY=Math.max(minY,height-EDGE);
      const start={...box,x:clampX(box.x,box.w,width),y:Math.min(Math.max(box.y,minY),maxY)};
      let best=start;
      if(placed.some(p=>overlaps(start,p))){
        const options=[];
        for(const p of placed){
          options.push(p.y-p.h-GAP, p.y+start.h+GAP);
        }
        const free=options
          .filter(y=>y>=minY&&y<=maxY)
          .map(y=>({...start,y}))
          .filter(candidate=>!placed.some(p=>overlaps(candidate,p)))
          .sort((a,b)=>Math.abs(a.y-start.y)-Math.abs(b.y-start.y));
        if(free.length) best=free[0];
      }
      placed.push(best);
      return {x:best.x,y:best.y};
    });
  }
  // Positions DOM labels from anchors [[x,y]|null] inside a container of the given size.
  function apply(elements,anchors,width,height,obstacles=[]){
    const boxes=elements.map((element,i)=>{
      const at=anchors[i];
      if(!at||element.hidden) return null;
      return {x:at[0],y:at[1],w:element.offsetWidth,h:element.offsetHeight};
    });
    layout(boxes,width,height,obstacles).forEach((point,i)=>{
      if(!point) return;
      const element=elements[i];
      const x=Math.round(point.x)+'px', y=Math.round(point.y)+'px';
      if(element.classList.contains('map-pin')) element.style.setProperty('--pin-x',x);
      else element.style.left=x;
      element.style.top=y;
    });
  }
  return {layout,apply};
})();
if(typeof module!=='undefined') module.exports=CityPinLayout;
