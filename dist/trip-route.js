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
    venue:'toronto',   // ?venue= on the page; also the Future events city for the static data
    zone:'America/Toronto',
    city:'toronto',
    venueName:'BMO Field',
    destination:'Union Station',
    // How many people leave at once. Full is BMO Field's usual capacity.
    crowds:{full:30000,half:15000,small:6000},
    // How the crowd travels (percent; the rest walk). Typical event split, an estimate.
    split:{rail:20,eastbound:80,ttc:25,car:20,ride:10},
    // Two crowd cases give each arrival a range: people leave the stands over 30 or 15 minutes.
    cases:[{people:.85,release:30,goSeats:2000},{people:1,release:15,goSeats:1500}],
    road:{carRelease:45,carOccupancy:2.3,ridePickups:20,rideOccupancy:1.8,rideWait:8},
    // The mode whose departures come from the timetable in the data window, and which direction
    // of it riders take ('east' in the window's terms); the others run on typical frequencies.
    train:'go',railDirection:'east',
    // A missing GO timetable: about every 30 minutes until about 1:00 (bmofield.com).
    railEstimate:{every:30,until:25*60},
    // Where each way of travelling boards. walk: the usual walking way there from the stadium,
    // along Nova Scotia Ave, Manitoba Dr and Princes' Blvd (City of Toronto street centrelines).
    places:{
      field:{at:[-79.4186,43.6333],word:'placeField'},
      go:{word:'placeGo',at:[-79.41893,43.63555],walk:[[-79.4186,43.6333],[-79.41812,43.63424],[-79.41866,43.63534],[-79.41893,43.63555]]},
      loop:{word:'placeLoop',at:[-79.41639,43.63611],walk:[[-79.4186,43.6333],[-79.41812,43.63424],[-79.41866,43.63534],[-79.41700,43.63578],[-79.41639,43.63611]]},
      meet:{word:'placeMeet',at:[-79.40915,43.63500],walk:[[-79.4186,43.6333],[-79.4180,43.63240],[-79.4153,43.63319],[-79.41188,43.6341],[-79.40974,43.63469],[-79.40915,43.63500]]},
      lot:{word:'placeLot',at:[-79.4180,43.6312],walk:[[-79.4186,43.6333],[-79.4181,43.6324],[-79.4180,43.6312]]},
      union:{word:'placeUnion',at:[-79.3806,43.6453]}, // the preset destination
    },
    // Ways you can choose without having come by car; driving is offered only if you drove.
    defaultModes:['go','streetcar509','streetcar511','walk','rideshare'],
    // Each way to Union. walk: minutes from the stands to where you get on; ride: minutes
    // on board to Union (low–high); every/seats/last for streetcars (estimates).
    modes:{
      // name/suffix: how the page names it; legMode/legRoute: which real first rides (Transitous)
      // board in this mode's line; note: an extra step line; link: where its service changes are.
      go:{kind:'train',name:'modeTrain',board:'go',legMode:'RAIL',link:'go',walk:7,ride:[8,9],roads:[]},
      streetcar509:{kind:'streetcar',name:'modeStreetcar',suffix:' 509',link:'ttc',line:'509',board:'loop',walk:6,ride:[20,26],every:3,seats:140,share:.65,last:25*60+30,
        roads:['Fleet St','Queens Quay W','Lake Shore Blvd W']},
      streetcar511:{kind:'streetcar',name:'modeStreetcar',suffix:' 511',note:'changeTo504',link:'ttc',legRoute:'^511',line:'511 + 504',board:'loop',walk:6,ride:[27,35],every:4,seats:140,share:.35,last:25*60+15,
        roads:['Fleet St','Bathurst St','King St W']},
      walk:{kind:'walk',name:'modeWalk',board:'field',minutes:[42,48],roads:[]},
      rideshare:{kind:'rideshare',name:'modeRideshare',board:'meet',walk:9,ride:[11,16],
        roads:['Princes Blvd','Strachan Ave','Lake Shore Blvd W','Fort York Blvd','Bremner Blvd','York St']},
      drive:{kind:'drive',name:'modeDrive',board:'lot',walk:6,ride:[11,17],
        roads:['Lake Shore Blvd W','Strachan Ave','York St','Bay St']},
    },
    // Service changes the data feeds do not carry yet (TTC diversions, for example). Each one
    // greys out the listed ways to travel between two dates (inclusive), with a note per language.
    notices:[],
    // Live service alerts read by the page (trip-alerts.js); Toronto's come from notices above.
    liveAlerts:null,
    links:{
      go:'https://www.gotransit.com/en/trip-planning/seeing-service-updates',
      ttc:'https://www.ttc.ca/service-advisories',
      venue:'https://bmofield.com/plan-your-visit/direction-parking',
    },
    linkWords:{go:'checkGo',ttc:'checkTtc',venue:'checkVenue'},
    // Address search: a box around the city and the point results are sorted from.
    search:{box:'-79.95,43.40,-78.90,44.10',lat:43.65,lon:-79.38},
    // Place names the Google traffic endpoint knows (traffic_routes.py PLACES).
    traffic:{meet:'meet',lot:'lot'},
    // The street map around the stadium (trip-map-data.js) and the street names it labels.
    map:'CityTripMapData',
    mapLabels:["Lake Shore Blvd W","Strachan Ave","Princes' Blvd","Manitoba Dr","King St W"],
    events:'toronto/events', // the upcoming-events list
    words:{}, // venue-specific wording; the Toronto words are the defaults in audience-words.js
  };
  return route;
})();
if(typeof module!=='undefined')module.exports=CityTripRoute;
