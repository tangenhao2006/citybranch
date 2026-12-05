'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {estimate}=require('../dist/future-ride-history.js');

test('automatic ride-hail cases use matched hours and observed match-day pickup increases',()=>{
  const day=(count,wait)=>Array.from({length:24},()=>[count,wait]);
  const days=Object.fromEntries(['05-06','05-07','05-13','05-14','05-20','05-21','05-27','05-28','06-03','06-04']
    .map(date=>['2026-'+date,day(120,4)]));
  const matches=[['2026-06-17',20],['2026-06-24',20],['2026-07-01',20]];
  for(const [[date],i] of matches.map((entry,i)=>[entry,i]))days[date]=day(240+120*i,6+i);
  const profile=estimate({days,matches},{date:'2026-12-09',start:1350,horizon:120});
  assert.equal(profile.events,3);
  assert.deepEqual(profile.cases[0],[
    {at:0,wait:7,rides:240},{at:30,wait:7,rides:240},{at:90,wait:7,rides:240}
  ]);
  assert.deepEqual(profile.cases[1][0],{at:0,wait:8,rides:180});
});

test('missing event calibration is visible and does not silently invent venue pickups',()=>{
  const profile=estimate({days:{},matches:[]},{date:'2026-12-09',start:1350,horizon:120});
  assert.equal(profile.events,0);
  assert.deepEqual(profile.cases,[[],[]]);
});

test('Citi Field uses its own TLC zone observations and Mets game windows',()=>{
  const nyc=require('../dist/nyc-ride-data');
  const p=estimate(nyc,{date:'2026-12-08',start:1320,horizon:240});
  assert.equal(p.events,23);
  assert.deepEqual(p.cases[0][0],{at:0,wait:14,rides:60});
  assert.deepEqual(p.cases[1][0],{at:0,wait:17,rides:42});
});
