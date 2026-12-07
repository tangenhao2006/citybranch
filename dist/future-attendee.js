'use strict';

// Future events → the attendee page (trip.html) for the same venue, date and dispersal time,
// as a link and a QR code an organiser can put on signs, tickets or the printed report.
// The QR code comes from qrcode.js (Kazuhiko Arase, MIT), loaded just before this file.
const CityFutureAttendee=(()=>{
  // The offline single file has no trip.html beside it, so it points at the public copy.
  const PUBLIC='https://tangenhao2006.github.io/citybranch/dist/trip.html';

  function pageURL(here){
    try{
      const url=new URL('trip.html',here);
      if(url.protocol==='https:'||url.protocol==='http:')return url.origin+url.pathname;
    }catch{}
    return PUBLIC;
  }

  const clock=minute=>{
    const day=((Math.round(minute)%1440)+1440)%1440;
    return String(Math.floor(day/60)).padStart(2,'0')+':'+String(day%60).padStart(2,'0');
  };

  // city: the planner's city id, which is also the attendee page's venue id.
  // start: dispersal start in minutes after local midnight, the attendee page's event end.
  function link({city,date,start,people,lang,here}){
    const params=new URLSearchParams({venue:city});
    if(/^\d{4}-\d{2}-\d{2}$/.test(date||''))params.set('date',date);
    if(Number.isFinite(start))params.set('end',clock(start));
    if(Number.isFinite(people)&&people>0)params.set('people',String(Math.round(people)));
    if(lang)params.set('lang',lang);
    return pageURL(here)+'?'+params;
  }

  // Dark modules of the QR code for text, as rows of booleans (quiet zone not included).
  function modules(text){
    const code=(typeof qrcode==='undefined'?require('./qrcode.js'):qrcode)(0,'M');
    code.addData(text);
    code.make();
    const size=code.getModuleCount();
    return Array.from({length:size},(_,row)=>Array.from({length:size},(_,col)=>code.isDark(row,col)));
  }

  // A PNG data URL (the printed report only accepts PNG or JPEG), drawn on a canvas.
  function png(text,cell=6){
    const grid=modules(text),margin=4,size=(grid.length+margin*2)*cell;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const context=canvas.getContext('2d');
    context.fillStyle='#fff';
    context.fillRect(0,0,size,size);
    context.fillStyle='#000';
    grid.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)context.fillRect((x+margin)*cell,(y+margin)*cell,cell,cell);}));
    return canvas.toDataURL('image/png');
  }

  return {link,modules,png,PUBLIC};
})();

if(typeof module!=='undefined')module.exports=CityFutureAttendee;
