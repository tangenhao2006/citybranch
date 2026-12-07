'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compare,limitingModes}=require('../dist/future-toronto.js');
const S=require('../dist/future-stations.js');
const {local,layout}=require('../dist/future-venues.js');

const base={people:1000,release:10,gates:[100,0,0],railShare:0,eastbound:100,ttcShare:100,ttc:true,
  weather:'dry',goSeats:0,shuttleSeats:50,start:22*60,horizon:120};

test('every planner city but Toronto has other nearby stations from the attendee page',()=>{
  assert.deepEqual(S.lines('toronto'),[]);
  for(const id of Object.keys(local).filter(id=>id!=='toronto')){
    const lines=S.lines(id);
    assert.ok(lines.length>0,id);
    assert.ok(Math.abs(lines.reduce((sum,line)=>sum+line.share,0)-1)<1e-9,id);
    for(const line of lines){
      assert.ok(line.walk>0&&line.every>0&&line.seats>0,id+' '+line.id);
      for(const language of S.LANGUAGES)assert.doesNotMatch(S.label(id,line,language),/^mode|^place|undefined/,id+' '+language);
    }
  }
  assert.deepEqual(S.lines('london').map(line=>line.id),['chiltern','central']);
});

test('the other stations sit on the venue maps where the map covers them',()=>{
  const shown=Object.keys(local).filter(id=>id!=='toronto')
    .flatMap(id=>S.lines(id).map(line=>S.mapPoint(layout(id).streets,line.at))).filter(Boolean);
  assert.ok(shown.length>=4);
  // A point far outside the extract is left off.
  assert.equal(S.mapPoint(layout('london').streets,[-0.1571,51.5226]),null);
});

test('other-transit riders queue at each station for its trains instead of leaving at once',()=>{
  const lines=[{id:'a',share:.5,walk:5,every:10,seats:100,last:null},{id:'b',share:.5,walk:5,every:10,seats:400,last:null}];
  const [flat]=compare(base,{shuttle:{outbound:10,return:10}},[{fleet:0}]);
  const [queued]=compare({...base,lines},{shuttle:{outbound:10,return:10}},[{fleet:0}]);
  assert.ok(flat.clear<30);
  assert.equal(queued.remaining,0);
  assert.equal(queued.ttc,1000);
  // Station a takes 100 people every 10 minutes for its ~500 riders.
  assert.ok(queued.clear>=40,'line a needs five trains');
  assert.deepEqual(queued.lines.map(line=>line.id),['a','b']);
  assert.equal(queued.lines[0].boarded+queued.lines[1].boarded,1000);
  assert.ok(queued.lines[0].peak>queued.lines[1].peak);
  assert.deepEqual(limitingModes(queued),['lines']);
});

test('a station past its last train strands its riders, and closing the other stations sends them to shuttles',()=>{
  const lines=[{id:'a',share:1,walk:5,every:10,seats:100,last:22*60+20}];
  const [late]=compare({...base,lines},{shuttle:{outbound:10,return:10}},[{fleet:0}]);
  assert.equal(late.lines[0].boarded,200);
  assert.equal(late.remaining,800);
  const [off]=compare({...base,lines},{shuttle:{outbound:10,return:10}},[{fleet:5,ttc:false}]);
  assert.equal(off.ttc,0);
  assert.ok(off.shuttle>0);
  assert.equal(off.lines,undefined);
});

test('the typical evening fills shares that fit the form and flips Citi Field’s direction',()=>{
  const london=S.typical('london');
  assert.equal(london.people,90000);
  assert.equal(london.east,90);
  assert.ok(london.rail+london.ttc+london.car+london.ride<=100);
  assert.equal(S.typical('newyork').east,10);
  assert.equal(S.typical('toronto'),null);
});
