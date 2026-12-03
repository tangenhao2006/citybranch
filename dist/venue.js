'use strict';

// Approximate local metres east and south of BMO Field. See README for map sources.
// The proposed event exits, shuttle stops, and service loops are simulation inputs.
function makeVenue({nodes,roads,pedestrianLinks,stops,stage,exits,rail,landmarks,...metadata}) {
  function distance(a,b) {
    return Math.hypot(a[0]-b[0],a[1]-b[1]);
  }
  function route(ids) {
    const points=ids.map(id=>nodes[id]);
    const lengths=points.slice(1).map((point,i)=>distance(points[i],point));
    return {points,lengths,metres:lengths.reduce((sum,length)=>sum+length,0)};
  }

  const neighbors=Object.fromEntries(Object.keys(nodes).map(id=>[id,[]]));
  function connect(path) {
    path.slice(1).forEach((id,i)=>{
      const previous=path[i];
      const metres=distance(nodes[previous],nodes[id]);
      neighbors[id].push([previous,metres]);
      neighbors[previous].push([id,metres]);
    });
  }
  roads.filter(road=>!road.arterial).forEach(road=>connect(road.nodes));
  pedestrianLinks.forEach(connect);

  function shortestWalk(origin,destination) {
    const scores=new Map([[origin,0]]);
    const previous=new Map();
    const remaining=new Set(Object.keys(nodes));
    while(remaining.size) {
      let current=null;
      for(const id of remaining) {
        if(scores.has(id) && (current===null || scores.get(id)<scores.get(current))) current=id;
      }
      if(current===null) break;
      if(current===destination) {
        const path=[current];
        while(previous.has(path[0])) path.unshift(previous.get(path[0]));
        return route(path);
      }
      remaining.delete(current);
      for(const [next,metres] of neighbors[current]) {
        const candidate=scores.get(current)+metres;
        if(candidate<(scores.get(next) ?? Infinity)) {
          scores.set(next,candidate);
          previous.set(next,current);
        }
      }
    }
    throw new Error('Missing pedestrian connection from '+origin+' to '+destination);
  }

  const destinations=[...stops.map(stop=>stop.node),rail];
  const walks=exits.map(origin=>destinations.map(destination=>shortestWalk(origin,destination)));
  // Commuters enter from the closed station forecourt and its nearby
  // street approaches, rather than being generated inside an event venue.
  const streetJunction=neighbors[rail][0]?.[0] || stops[0].node;
  const approaches=neighbors[streetJunction].map(([id])=>id)
    .filter(id=>id!==rail&&!exits.includes(id))
    .sort((a,b)=>distance(nodes[a],nodes[rail])-distance(nodes[b],nodes[rail]));
  const transitOrigins=[rail,streetJunction,approaches[0] || stops[0].node];
  const transitWalks=transitOrigins.map(origin=>destinations.map(destination=>shortestWalk(origin,destination)));
  const shuttles=stops.map(stop=>route(stop.loop));
  const stopPoints=destinations.map(id=>nodes[id]);
  return {...metadata,nodes,roads,pedestrianLinks,stops,stage,exits,rail,landmarks,walks,transitOrigins,transitWalks,shuttles,stopPoints,route,distance};
}

// Toronto's original Exhibition Place run is kept as the regression baseline.
const CityVenue = (() => {
  const nodes = {
    west: [-465,105], westLake: [-490,365], westMid: [-455,228],
    ontario: [-160,67], ontarioMid: [-165,195], ontarioLake: [-170,330],
    main: [50,57], nova: [136,44], novaNorth: [109,-186],
    north: [98,-250], go: [-23,-278], manitobaWest: [-370,-179],
    manitobaEast: [505,-318], strachan: [773,-292],
    princess: [389,-72], canada: [544,-108], east: [704,-151], arch: [738,-162],
    newfoundland: [402,89], newfoundlandLake: [414,216],
    canadaLake: [544,193], eastLake: [790,141],
    stage: [-348,249], bandshellExit: [-286,216],
    fieldExit: [39,-42], eastPlaza: [475,-92],
    serviceWest: [222,104], serviceEast: [354,69],
    coliseumSouth: [251,19], coliseumWest: [147,-158], coliseumNorth: [212,-273]
  };
  const roads = [
    {name:'Princes’ Boulevard', label:[294,-19], nodes:['west','ontario','main','nova','coliseumSouth','princess','canada','east','arch']},
    {name:'Manitoba Drive', label:[294,-306], nodes:['manitobaWest','north','coliseumNorth','manitobaEast','strachan']},
    {name:'Lake Shore Boulevard W', label:[143,295], nodes:['westLake','ontarioLake','newfoundlandLake','canadaLake','eastLake'], arterial:true},
    {name:'Ontario Drive', nodes:['ontario','ontarioMid','ontarioLake']},
    {name:'Newfoundland Drive', nodes:['princess','newfoundland','newfoundlandLake']},
    {name:'Canada Boulevard', nodes:['canada','canadaLake']},
    {name:'Strachan Avenue', nodes:['strachan','arch','eastLake']},
    {name:'Nova Scotia Avenue', nodes:['nova','novaNorth','north']},
    {name:'West access', nodes:['manitobaWest','west','westMid','westLake']},
    {name:'Service lane', nodes:['main','serviceWest','serviceEast','newfoundland']},
    {name:'Modeled Coliseum service access', nodes:['coliseumSouth','coliseumWest','coliseumNorth']}
  ];
  const pedestrianLinks = [
    ['stage','bandshellExit','ontarioMid'],
    ['bandshellExit','westMid'],
    ['fieldExit','main'],
    ['fieldExit','novaNorth'],
    ['eastPlaza','canada'],
    ['eastPlaza','princess'],
    ['go','north']
  ];
  const stops = [
    {id:'main',node:'main',loop:['main','serviceWest','serviceEast','newfoundland','princess','coliseumSouth','nova','main']},
    {id:'east',node:'east',loop:['east','arch','eastLake','canadaLake','canada','east']},
    {id:'north',node:'north',loop:['north','novaNorth','nova','coliseumSouth','coliseumWest','coliseumNorth','north']}
  ];
  const stage = nodes.stage;
  const exits = ['stage','fieldExit','eastPlaza'];
  const rail = 'go';
  const landmarks = [
    {name:'Bandshell Park',center:stage,size:[112,87],height:0,kind:'park',label:[-362,302]},
    {name:'BMO Field',center:[0,0],size:[135,102],height:23,kind:'stadium',label:[-30,-10]},
    {name:'Enercare Centre',center:[436,-220],size:[304,114],height:26,kind:'hall',label:[431,-236]},
    {name:'Princes’ Gates',center:nodes.arch,size:[28,42],height:17,kind:'gate',label:[765,-201]},
    {name:'Exhibition GO',center:nodes.go,size:[88,35],height:10,kind:'rail',label:[-82,-324]},
    {name:'Better Living Centre',center:[-230,94],size:[107,69],height:18,kind:'hall'},
    {name:'Coca-Cola Coliseum',center:[229,-197],size:[120,84],height:21,kind:'hall'},
    {name:'Hotel X',center:[625,23],size:[64,60],height:77,kind:'hall'}
  ];
  return makeVenue({id:'toronto',siteName:'Exhibition Place',railName:'Exhibition GO',
    source:'https://www.explace.on.ca/visiting-us/ground-maps/',
    nodes,roads,pedestrianLinks,stops,stage,exits,rail,landmarks});
})();
if (typeof module !== 'undefined') module.exports=Object.assign(CityVenue,{makeVenue});
