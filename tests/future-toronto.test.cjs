'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {compare, readScenario}=require('../dist/future-toronto.js');

test('an Exhibition concert retains the user’s attendance, heavy snow and TTC outage',()=>{
  assert.deepEqual(readScenario('BMO场馆演唱会，有2,000名观众，外面下大雪，地铁停运'),{
    people:2000, weather:'snow', ttc:false
  });
});

test('a later scheduled GO departure clears the baseline and a switched shuttle plan can clear sooner',()=>{
  const assumptions={
    people:100, release:10, gates:[100,0,0], railShare:100, eastbound:100, ttcShare:0,
    ttc:false, weather:'dry', goSeats:50, shuttleSeats:100, start:1320, horizon:120
  };
  const sources={
    rail:{status:'ok', departures:[{minute:1340,direction:'east'},{minute:1370,direction:'east'}]},
    shuttle:{status:'ok', outbound:5, return:5}
  };
  const results=compare(assumptions,sources,[{fleet:0},{fleet:0},{fleet:1,railShare:0}]);
  assert.equal(results[0].clear,50);
  assert.deepEqual(results[0],results[1]);
  assert.ok(results[2].clear<50);
  assert.equal(results[2].remaining,0);
});

test('an unavailable GTFS window does not invent departures or a clearance time',()=>{
  const a={people:100,release:10,gates:[100,0,0],railShare:100,eastbound:100,ttcShare:0,
    ttc:false,weather:'snow',goSeats:100,shuttleSeats:100,start:1320,horizon:120};
  const [result]=compare(a,{rail:{status:'outside'},shuttle:{status:'unavailable'}},[{fleet:0}]);
  assert.equal(result.clear,null);
  assert.equal(result.remaining,100);
  assert.equal(result.rail,0);
});

test('a closure blocking the district route prevents shuttle clearance',()=>{
  const a={people:200,release:10,gates:[100,0,0],railShare:0,eastbound:50,ttcShare:0,
    ttc:false,weather:'dry',goSeats:0,shuttleSeats:50,start:1320,horizon:120};
  const [result]=compare(a,{shuttle:{status:'blocked'}},[{fleet:10}]);
  assert.equal(result.clear,null);
  assert.equal(result.remaining,200);
});

test('directing GO riders to a shuttle in C clears a rail bottleneck without changing A',()=>{
  const a={people:100,release:10,gates:[100,0,0],railShare:100,eastbound:100,
    ttcShare:0,shuttleShare:0,ttc:false,weather:'dry',goSeats:1,shuttleSeats:100,start:1320,horizon:120};
  const [base,branch]=compare(a,{shuttle:{status:'ok',outbound:5,return:5}},
    [{fleet:1},{fleet:1,redirect:100}]);
  assert.equal(base.remaining,100);
  assert.equal(branch.shuttle,100);
  assert.equal(branch.remaining,0);
});

test('the Arabic description accepts localized digits without changing the date or start time',()=>{
  assert.deepEqual(readScenario('حفل في BMO Field، ٢٬٠٠٠ شخص، ثلوج كثيفة، المترو مغلق ٢٠٢٦-١٢-٠٨ ٢٢:٠٠'),{
    people:2000,date:'2026-12-08',time:'22:00',weather:'snow',ttc:false
  });
});

test('shared replay minutes show boarding, shuttle travel and district exits as distinct events',()=>{
  const assumptions={people:100,release:1,gates:[100,0,0],railShare:100,eastbound:100,
    ttcShare:0,shuttleShare:0,ttc:false,weather:'dry',goSeats:50,shuttleSeats:100,start:1320,horizon:30};
  const sources={rail:{status:'ok',departures:[{minute:1340,direction:'east'}]},
    shuttle:{status:'ok',outbound:5,return:5}};
  const [a,b,c]=compare(assumptions,sources,[{fleet:0},{fleet:0,redirect:100},{fleet:1,redirect:100}]);

  assert.deepEqual([a,b,c].map(run=>[run.frames[6].waitingGO,run.frames[6].waitingShuttle]),
    [[100,0],[0,100],[0,0]]);
  assert.equal(c.timeline[10],0);
  assert.equal(c.frames[11].leftShuttle,100);
  assert.equal(c.timeline[11],100);
  assert.deepEqual(c.shuttleTrips,[{start:6,end:11,vehicles:1,people:100}]);

  assert.equal(a.frames[19].waitingGO,100);
  assert.equal(a.frames[20].trains,1);
  assert.equal(a.frames[20].boardedGO,50);
  assert.equal(a.frames[20].waitingGO,50);
  assert.equal(a.timeline[20],50);
  assert.equal(c.frames[20].trains,1);
  assert.equal(c.frames[20].boardedGO,0);
});

test('self-driving and ride-hailing have distinct queues and both respect the road exit capacity',()=>{
  const a={people:4,release:1,gates:[100,0,0],railShare:0,eastbound:100,ttcShare:0,
    shuttleShare:0,carShare:100,rideShare:0,ttc:false,weather:'dry',goSeats:50,shuttleSeats:100,start:1320,horizon:40,
    carOccupancy:2,rideOccupancy:2,carRelease:2,ridePickups:2,rideWait:10,roadCapacity:1};
  const sources={shuttle:{status:'ok',outbound:5,return:5}};
  const [cars,rides]=compare(a,sources,[{fleet:0},{fleet:0,carShare:0,rideShare:100}]);

  assert.equal(cars.timeline[12],0);
  assert.equal(cars.timeline[13],2);
  assert.equal(cars.clear,14);
  assert.equal(cars.car,4);
  assert.equal(rides.frames[16].waitingRide,4);
  assert.equal(rides.timeline[21],0);
  assert.equal(rides.timeline[22],2);
  assert.equal(rides.clear,23);
  assert.equal(rides.ride,4);
});

test('TTC access is counted separately and its closure diverts the same riders to shuttles',()=>{
  const a={people:20,release:1,gates:[100,0,0],railShare:0,ttcShare:100,
    shuttleShare:0,ttc:true,ttcWait:5,weather:'dry',goSeats:0,shuttleSeats:50,start:1320,horizon:40};
  const sources={shuttle:{status:'ok',outbound:5,return:5}};
  const [open,closed]=compare(a,sources,[{fleet:1},{fleet:1,ttc:false}]);
  assert.equal(open.ttc,20);
  assert.equal(open.clear,19);
  assert.equal(closed.ttc,0);
  assert.equal(closed.shuttle,20);
});

test('private cars and ride-hail cars use the same exit even when pickup capacity is ample',()=>{
  const a={people:100,release:1,gates:[100,0,0],railShare:0,ttcShare:0,shuttleShare:0,
    carShare:50,rideShare:50,ttc:false,weather:'dry',goSeats:0,shuttleSeats:50,start:1320,horizon:90,
    carOccupancy:2,rideOccupancy:2,carRelease:80,ridePickups:80,rideWait:1,roadCapacity:1};
  const sources={shuttle:{status:'ok',outbound:5,return:5}};
  const [shared,uncongested]=compare(a,sources,[{fleet:0},{fleet:0,roadCapacity:80}]);
  assert.equal(uncongested.clear,13);
  assert.ok(shared.clear>=62);
  assert.ok(shared.car>0&&shared.ride>0);
  assert.equal(shared.car+shared.ride,100);
  assert.ok(shared.frames.every(frame=>frame.leftCar+frame.leftRide<=2));
});

test('historical hourly pickup rates admit fractional vehicles and keep waits tied to request time',()=>{
  const a={people:4,release:1,gates:[100,0,0],railShare:0,ttcShare:0,shuttleShare:0,
    carShare:0,rideShare:100,ttc:false,weather:'dry',goSeats:0,shuttleSeats:50,start:1320,horizon:40,
    rideOccupancy:2,rideWait:0,ridePickups:100};
  const sources={shuttle:{status:'ok',outbound:5,return:5}};
  const rideProfile=[{at:0,wait:4,rides:20}];
  const [run]=compare(a,sources,[{fleet:0,rideProfile}]);
  assert.equal(run.frames[10].waitingRide,4);
  assert.equal(run.timeline[15],0);
  assert.equal(run.timeline[16],2);
  assert.equal(run.clear,19);
});

test('a branch with the primary venue station closed reallocates passengers to the shuttle',()=>{
  const a={people:100,release:1,gates:[100,0,0],railShare:100,eastbound:100,ttcShare:0,
    weather:'dry',goSeats:100,shuttleSeats:100,start:1320,horizon:30};
  const [open,closed]=compare(a,{rail:{departures:[{minute:1340,direction:'east'}]},
    shuttle:{status:'ok',outbound:5,return:5}},[{fleet:1},{fleet:1,railOpen:false}]);
  assert.equal(open.rail,100);
  assert.equal(closed.frames[20].trains,0);
  assert.equal(closed.shuttle,100);
});

test('a GO closure day sends GO riders to shuttles instead of leaving them stranded',()=>{
  // 2026-12-06: GO's published timetable had no Lakeshore West trains at Exhibition all day.
  const a={people:100,release:1,gates:[100,0,0],railShare:100,eastbound:50,ttcShare:0,
    weather:'dry',goSeats:100,shuttleSeats:50,start:1020,horizon:240};
  const [closed]=compare(a,{rail:{status:'ok',departures:[],dayTrains:0,suspended:true},
    shuttle:{status:'ok',outbound:5,return:5}},[{fleet:4}]);
  assert.equal(closed.remaining,0);
  assert.notEqual(closed.clear,null);
  assert.equal(closed.rail,0);
  assert.equal(closed.shuttle,100);
});

test('a missing GO timetable falls back to a labelled half-hourly estimate',()=>{
  const {torontoRail}=require('../dist/future-venues.js');
  const loaded={status:'ok',departures:[{minute:1026,direction:'east'}]};
  assert.equal(torontoRail(loaded,1020,240),loaded);
  for(const status of ['unavailable','outside',undefined]){
    const rail=torontoRail(status&&{status},1020,240);
    assert.equal(rail.status,'estimated');
    assert.equal(rail.kind,'estimate');
    assert.equal(rail.departures.filter(train=>train.direction==='east').length,8);
    assert.equal(rail.departures[0].minute,1020);
  }
  const a={people:100,release:10,gates:[100,0,0],railShare:100,eastbound:50,ttcShare:0,
    weather:'dry',goSeats:200,shuttleSeats:50,start:1020,horizon:240};
  const [result]=compare(a,{rail:torontoRail({status:'unavailable'},1020,240),
    shuttle:{status:'ok',outbound:5,return:5}},[{fleet:0}]);
  assert.equal(result.remaining,0);
  assert.equal(result.rail,100);
});
