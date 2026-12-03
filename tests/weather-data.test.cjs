'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const data=require('../dist/weather-data.js');

test('nine venue districts have credited and bounded precipitation data',()=>{
  const {source,cities}=data;
  assert.equal(source.model,'ERA5');
  assert.equal(source.variable,'rain');
  assert.equal(source.unit,'mm');
  assert.equal(source.license,'CC BY 4.0');
  assert.match(source.interval,/local h:00 inclusive/);
  assert.match(source.quality,/not a sensor reading/);
  assert.deepEqual(Object.keys(cities).sort(),['beijing','hongkong','london','losangeles','newyork','paris','shanghai','tokyo','toronto']);
  for(const [id,city] of Object.entries(cities)){
    assert.ok(new Intl.DateTimeFormat('en',{timeZone:city.tz}).format(0),id);
    const query=new URL(city.requestUrl);
    assert.equal(query.hostname,'archive-api.open-meteo.com');
    assert.equal(query.searchParams.get('models'),'era5');
    assert.equal(query.searchParams.get('hourly'),'rain');
    assert.equal(+query.searchParams.get('latitude'),city.lat);
    assert.equal(+query.searchParams.get('longitude'),city.lon);
    assert.match(city.hourlySha256,/^[0-9a-f]{64}$/);
    const dates=Object.keys(city.days);
    assert.equal(dates[0],source.rangeStart);
    assert.equal(dates.at(-1),source.rangeEnd);
    assert.ok(city.days['2024-02-29'],id);
    assert.ok(dates.length>=364,id);
    let wet=0;
    for(const values of Object.values(city.days)){
      assert.equal(values.length,24,id);
      assert.ok(values.every(x=>x===null||(Number.isFinite(x)&&x>=0)),id);
      if(values.some(x=>x>0))wet++;
    }
    assert.ok(wet>=70,id);
  }
});

test('actual clock-change dates are omitted, preserving unambiguous local hour bins',()=>{
  for(const id of ['toronto','newyork','losangeles']){
    assert.ok(!data.cities[id].days['2024-03-10'],id);
    assert.ok(!data.cities[id].days['2024-11-03'],id);
  }
  for(const id of ['paris','london']){
    assert.ok(!data.cities[id].days['2024-03-31'],id);
    assert.ok(!data.cities[id].days['2024-10-27'],id);
  }
  for(const id of ['beijing','shanghai','tokyo','hongkong'])assert.equal(Object.keys(data.cities[id].days).length,366,id);
});

test('Toronto July demo uses verified local hour-start values',()=>{
  assert.deepEqual(data.cities.toronto.days['2024-07-15'].slice(16,20),[8.3,2.1,0,0]);
});
