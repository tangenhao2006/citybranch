'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const attendee=require('../dist/future-attendee.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..','dist',file),'utf8');

test('the attendee link carries the planner venue, date, dispersal time, crowd and language',()=>{
  const url=new URL(attendee.link({city:'london',date:'2026-12-12',start:22*60+30,people:61000.4,lang:'zh',
    here:'https://tangenhao2006.github.io/citybranch/dist/?demo=london'}));
  assert.equal(url.origin+url.pathname,'https://tangenhao2006.github.io/citybranch/dist/trip.html');
  assert.deepEqual(Object.fromEntries(url.searchParams),{venue:'london',date:'2026-12-12',end:'22:30',people:'61000',lang:'zh'});
});

test('a dispersal start after midnight becomes a clock time, and the local server keeps its own origin',()=>{
  const url=new URL(attendee.link({city:'tokyo',date:'2026-12-12',start:24*60+15,here:'http://127.0.0.1:8765/'}));
  assert.equal(url.origin+url.pathname,'http://127.0.0.1:8765/trip.html');
  assert.equal(url.searchParams.get('end'),'00:15');
  assert.equal(url.searchParams.get('people'),null);
});

test('the offline single file links to the public attendee page',()=>{
  const url=attendee.link({city:'paris',date:'2026-12-12',start:1320,here:'file:///Users/x/CityBranch.html'});
  assert.ok(url.startsWith(attendee.PUBLIC+'?venue=paris'));
});

test('every planner city is a venue on the attendee page',()=>{
  const ids=[...read('future-venues.js').matchAll(/^    (\w+):\{zone:/gmu)].map(match=>match[1]);
  assert.equal(ids.length,9);
  const trip=['trip.js','trip-venues.js','trip-venues-world.js','trip-venues-china.js'].map(read).join('\n');
  for(const id of ids.filter(id=>id!=='toronto'))assert.match(trip,new RegExp("venue:'"+id+"'"),id);
});

test('the QR code has the three finder patterns of a real code',()=>{
  const grid=attendee.modules(attendee.link({city:'hongkong',date:'2026-12-12',start:1320,people:50000,lang:'en',here:'https://example.org/dist/'}));
  const size=grid.length;
  assert.ok(size>=25&&(size-17)%4===0,'a QR version size');
  for(const [r,c] of [[0,0],[0,size-7],[size-7,0]]){
    for(let i=0;i<7;i++){
      assert.ok(grid[r][c+i]&&grid[r+6][c+i]&&grid[r+i][c]&&grid[r+i][c+6],'finder border');
      if(i>0&&i<6)assert.ok(!grid[r+1][c+i]&&!grid[r+5][c+i],'finder ring');
    }
  }
});

test('the planner loads the QR code and attendee scripts before its panel script',()=>{
  const page=read('index.html');
  const at=file=>page.indexOf('data-src="./'+file);
  assert.ok(at('qrcode.js')>0&&at('qrcode.js')<at('future-attendee.js')&&at('future-attendee.js')<at('future-toronto-ui.js'));
  assert.doesNotMatch(read('qrcode.js'),/<\/script/iu);
  for(const id of ['future-attendee','future-attendee-qr','future-attendee-link','future-attendee-copy','future-attendee-status','future-attendee-venue'])
    assert.match(page,new RegExp('id="'+id+'"'),id);
});

test('the attendee words exist in all six languages',()=>{
  const sandbox={};
  new Function('sandbox',read('future-words.js')+';sandbox.words=CityFutureWords;')(sandbox);
  for(const key of ['attendeeTitle','attendeeNote','attendeeOpen','attendeeCopy','attendeeCopied','attendeeCopyFailed','attendeeLosAngeles']){
    const values=sandbox.words.words[key];
    assert.equal(values?.length,6,key);
    assert.ok(values.every(value=>value.trim()),key);
  }
});
