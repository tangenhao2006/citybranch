'use strict';

// The one route the attendee page covers in its first version: BMO Field → Union Station.
// Everything a rider needs that the planner model does not have lives here: where each way
// of travelling boards, how long the walk and the ride take, the last service, and a simple
// map of where to get on. Times marked `estimate` are typical values, not a timetable; the page says so.
// Sources: bmofield.com/plan-your-visit/direction-parking (GO every 30 min on weekends until
// about 1:00, Lot 852 south of the stadium), ttc.ca (509 Harbourfront and 511 Bathurst from
// Exhibition Loop), gotransit.com (Exhibition GO is one stop west of Union).
const CityTripRoute=(()=>{
  const route={
    id:'bmo-union',
    zone:'America/Toronto',
    city:'toronto',
    venue:'BMO Field',
    destination:'Union Station',
    // How many people leave at once. Full is BMO Field's usual capacity.
    crowds:{full:30000,half:15000,small:6000},
    // How the crowd travels (percent; the rest walk). Typical event split, an estimate.
    split:{rail:20,eastbound:80,ttc:25,car:20,ride:10},
    // Two crowd cases give each arrival a range: people leave the stands over 30 or 15 minutes.
    cases:[{people:.85,release:30,goSeats:2000},{people:1,release:15,goSeats:1500}],
    road:{carRelease:45,carOccupancy:2.3,ridePickups:20,rideOccupancy:1.8,rideWait:8},
    // A missing GO timetable: about every 30 minutes until about 1:00 (bmofield.com).
    goEstimate:{every:30,until:25*60},
    // Where each way of travelling boards. walk: the usual walking way there from the stadium,
    // along Nova Scotia Ave, Manitoba Dr and Princes' Blvd (City of Toronto street centrelines).
    places:{
      field:{at:[-79.4186,43.6333]},
      go:{at:[-79.41893,43.63555],walk:[[-79.4186,43.6333],[-79.41812,43.63424],[-79.41866,43.63534],[-79.41893,43.63555]]},
      loop:{at:[-79.41639,43.63611],walk:[[-79.4186,43.6333],[-79.41812,43.63424],[-79.41866,43.63534],[-79.41700,43.63578],[-79.41639,43.63611]]},
      meet:{at:[-79.40915,43.63500],walk:[[-79.4186,43.6333],[-79.4180,43.63240],[-79.4153,43.63319],[-79.41188,43.6341],[-79.40974,43.63469],[-79.40915,43.63500]]},
      lot:{at:[-79.4180,43.6312],walk:[[-79.4186,43.6333],[-79.4181,43.6324],[-79.4180,43.6312]]},
      union:{at:[-79.3806,43.6453]},
    },
    // Ways you can choose without having come by car; driving is offered only if you drove.
    defaultModes:['go','streetcar509','streetcar511','walk','rideshare'],
    // Each way to Union. walk: minutes from the stands to where you get on; ride: minutes
    // on board to Union (low–high); every/seats/last for streetcars (estimates).
    modes:{
      go:{kind:'train',board:'go',walk:7,ride:[8,9],roads:[]},
      streetcar509:{kind:'streetcar',line:'509',board:'loop',walk:6,ride:[20,26],every:3,seats:140,share:.65,last:25*60+30,
        roads:['Fleet St','Queens Quay W','Lake Shore Blvd W']},
      streetcar511:{kind:'streetcar',line:'511 + 504',board:'loop',walk:6,ride:[27,35],every:4,seats:140,share:.35,last:25*60+15,
        roads:['Fleet St','Bathurst St','King St W']},
      walk:{kind:'walk',board:'field',minutes:[42,48],roads:[]},
      rideshare:{kind:'rideshare',board:'meet',walk:9,ride:[11,16],
        roads:['Princes Blvd','Strachan Ave','Lake Shore Blvd W','Fort York Blvd','Bremner Blvd','York St']},
      drive:{kind:'drive',board:'lot',walk:6,ride:[11,17],
        roads:['Lake Shore Blvd W','Strachan Ave','York St','Bay St']},
    },
    // Service changes the data feeds do not carry yet (TTC diversions, for example). Each one
    // greys out the listed ways to travel between two dates (inclusive), with a note per language.
    notices:[],
    links:{
      go:'https://www.gotransit.com/en/trip-planning/seeing-service-updates',
      ttc:'https://www.ttc.ca/service-advisories',
      venue:'https://bmofield.com/plan-your-visit/direction-parking',
    },
  };
  return route;
})();
if(typeof module!=='undefined')module.exports=CityTripRoute;
