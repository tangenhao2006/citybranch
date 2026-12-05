'use strict';

// Real venue, landmark and station names; all plotted offsets, paths, exits,
// pickup sites and shuttle circuits below are illustrative model geometry.
const CityVenues = (() => {
  const toronto=typeof module === 'undefined' ? CityVenue : require('./venue.js');
  const compile=typeof module === 'undefined' ? makeVenue : toronto.makeVenue;
  const cityNames={
    toronto:['Toronto','多伦多','Toronto','Toronto','Торонто','تورونتو'],
    beijing:['Beijing','北京','Pékin','Pekín','Пекин','بكين'],
    shanghai:['Shanghai','上海','Shanghai','Shanghái','Шанхай','شنغهاي'],
    newyork:['New York','纽约','New York','Nueva York','Нью-Йорк','نيويورك'],
    tokyo:['Tokyo','东京','Tokyo','Tokio','Токио','طوكيو'],
    paris:['Paris','巴黎','Paris','París','Париж','باريس'],
    london:['London','伦敦','Londres','Londres','Лондон','لندن'],
    hongkong:['Hong Kong','香港','Hong Kong','Hong Kong','Гонконг','هونغ كونغ'],
    losangeles:['Los Angeles','洛杉矶','Los Angeles','Los Ángeles','Лос-Анджелес','لوس أنجلوس']
  };
  const languages=['en','zh','fr','es','ru','ar'];
  function name(id,language){
    return cityNames[id][Math.max(0,languages.indexOf(language))];
  }

  function stadium(id,siteName,siteZh,railName,source,spec) {
    const {grid,entries,railTo,roads,width,depth,side,accent,loops,water,railZh}=spec;
    const [nw,n,ne,w,m,e,sw,s,se,rail]=grid;
    const nodes={nw,n,ne,w,m,e,sw,s,se,rail,westExit:entries[0][0],southExit:entries[1][0],eastExit:entries[2][0]};
    const corridors=[
      ['nw','n','ne'],['nw','w','sw'],['ne','e','se'],['sw','s','se'],['w','m','s']
    ];
    const roadPaths=corridors.map((nodes,i)=>{
      return {name:roads[i] || 'Modeled service road',nodes};
    });
    // Offset road labels from their centre nodes to keep the 2.5D map legible.
    roadPaths.forEach((r,i)=>{if(roads[i]) {const [x,y]=nodes[r.nodes[1]];r.label=[x+(i===1?-55:0),y+(i===3?32:-34)];}});
    for(const connector of spec.connectors || []) roadPaths.push({name:'Modeled connector',nodes:connector});
    const paths=[...entries.map(([,via],i)=>[['westExit','southExit','eastExit'][i],via]),['rail',railTo]];
    for(const walk of spec.walks || []) paths.push(walk);
    const stopIds=['main','east','north'];
    const stopNodes=['m','e','n'];
    const stops=stopIds.map((id,i)=>({id,node:stopNodes[i],loop:loops[i]}));
    const [cx,cy]=spec.center ?? [15,-42];
    const parks=spec.parks || [[-417,72,98,83],[112,147,116,66]];
    const landmarks=[
      {name:siteName,center:[cx,cy],size:[width,depth],height:32,kind:'stadium',label:[cx,cy-37]},
      {name:railName,center:rail,size:[64,32],height:12,kind:'rail',label:[rail[0],rail[1]+(rail[1]>85?56:-43)]},
      ...side.map(([title,x,y,w,d,h,kind='hall'])=>({name:title,center:[x,y],size:[w,d],height:h,kind,label:[x,y-27]}))
    ];
    return compile({id,siteName,siteZh,railName,railZh,source,nodes,roads:roadPaths,pedestrianLinks:paths,stops,
      stage:[cx,cy],exits:['westExit','southExit','eastExit'],rail:'rail',landmarks,accent,parks,water});
  }
  // A purpose-built, fictional attraction district inspired by the
  // Toronto waterfront. It is not a georeferenced or operating attraction.
  function waterfrontAttraction(){
    const nodes={
      nw:[-448,-265], n:[55,-248], ne:[420,-244],
      w:[-426,125], main:[-260,123], turn:[25,130], east:[370,111],
      sw:[-410,279], dock:[20,275], se:[428,261], rail:[-397,-304],
      gate:[-209,67], gallery:[-35,-36], court:[38,68], grove:[133,94],
      westExit:[-159,66], eastExit:[174,59], northExit:[48,-145],
      westApproach:[-366,179], boardwalk:[-84,220], northApproach:[-280,-170]
    };
    const roads=[
      {name:'North Service Road',nodes:['nw','n','ne'],label:[38,-284]},
      {name:'Garden Street',nodes:['w','main','turn','east'],label:[53,151]},
      {name:'Designated east service route',nodes:['ne','east','se']},
      {name:'Marina Loop',nodes:['sw','dock','se'],label:[188,295]},
      {name:'West access',nodes:['nw','w','sw']},
      {name:'Central shuttle road',nodes:['n','turn']},
      {name:'Approach to Marina Loop',nodes:['turn','dock']}
    ];
    const pedestrianLinks=[
      ['rail','nw'],['main','gate','westExit','gallery','northExit','n'],
      ['gallery','court','grove','eastExit','east'],['westExit','court','turn'],
      ['gate','westApproach','w'],['gate','boardwalk','dock'],['gate','northApproach','nw']
    ];
    const stops=[
      {id:'main',node:'main',loop:['main','turn','dock','sw','w','main']},
      {id:'east',node:'east',loop:['east','ne','n','turn','east']},
      {id:'north',node:'n',loop:['n','nw','w','main','turn','n']}
    ];
    const rail='rail', exits=['westExit','eastExit','northExit'];
    const landmarks=[
      {name:'Ticket Pavilion',center:nodes.gate,size:[45,29],height:12,kind:'gate',label:[-222,91]},
      {name:'Lakefront Gallery',center:[-18,-58],size:[173,90],height:33,kind:'hall',label:[-41,-77]},
      {name:'Waterfront Garden',center:[150,76],size:[112,92],height:1,kind:'green',label:[121,25]},
      {name:'Marina Boardwalk',center:[4,235],size:[165,23],height:1,kind:'green',label:[8,217]},
      {name:'Waterfront Station (model)',center:nodes.rail,size:[90,39],height:12,kind:'rail',label:[-388,-324]}
    ];
    return compile({
      id:'toronto-attraction',siteName:'Lakefront Discovery District (fictional)',siteZh:'湖畔探索景区（虚构）',
      railName:'Waterfront Station (model)',railZh:'湖畔站（模型）',source:null,synthetic:true,
      nodes,roads,pedestrianLinks,stops,stage:nodes.gallery,exits,rail,landmarks,accent:'#76c4ae',
      parks:[[93,45,125,62],[-19,174,101,36],[-297,-149,102,83]],
      water:{points:[[-618,323],[-391,325],[-65,313],[438,302],[594,290],[640,430],[-630,430]],label:[388,369],name:'Modeled harbour'},
      attractionEntrance:nodes.gate,
      attractionApproaches:[nodes.westApproach,nodes.boardwalk,nodes.northApproach],
      attractionDwell:[nodes.gallery,nodes.court,nodes.grove]
    });
  }
  const all={
    toronto,
    beijing:stadium('beijing','National Stadium (Bird’s Nest)','国家体育场（鸟巢）','Olympic Sports Center',
      'https://english.beijing.gov.cn/specials/beijinglifeonthesubway/landmarksalongthesubwaylines/line8/202206/t20220624_2750396.html',{
        railZh:'奥体中心',grid:[[-510,-265],[-40,-295],[595,-252],[-445,-24],[-220,169],[470,-34],[-493,277],[-48,245],[575,219],[-170,340]],
        entries:[[[-172,-17],'w'],[[15,81],'m'],[[142,-12],'e']],railTo:'s',
        roads:['','','','',''],connectors:[['m','e'],['m','n']],
        walks:[['southExit','s'],['eastExit','n']],loops:[['m','s','se','e','m'],['e','ne','n','m','e'],['n','nw','w','m','n']],
        center:[43,-73],width:228,depth:157,side:[['Water Cube',-319,-139,112,74,26],['Olympic Green',183,-229,80,55,0,'green']],
        parks:[[-420,-220,122,81],[236,-200,151,121],[185,119,126,87]],accent:'#b96f75'
      }),
    shanghai:stadium('shanghai','Shanghai Stadium','上海体育场','Shanghai Indoor Stadium Station',
      'https://english.shanghai.gov.cn/en-SportsEvents/20261125/979927a76d514cf0a2c0866aa8f8bf2d.html',{
        railZh:'上海体育馆站',grid:[[-455,-265],[-94,-238],[462,-178],[-421,-29],[-213,106],[431,23],[-398,283],[38,239],[445,306],[-499,-196]],
        entries:[[[-153,-41],'w'],[[41,79],'m'],[[155,9],'e']],railTo:'nw',
        roads:['Lingling Road','North Caoxi Road','','',''],connectors:[['m','n'],['w','n'],['m','e']],
        walks:[['westExit','m'],['eastExit','se']],loops:[['m','w','n','m'],['e','se','s','m','e'],['n','ne','e','m','n']],
        center:[37,-62],width:190,depth:139,side:[['Shanghai Indoor Stadium',-302,-129,118,76,21],['Xujiahui Sports Park',203,118,110,54,0,'green']],
        parks:[[-319,162,100,93],[156,111,159,91]],accent:'#7a99bc'
      }),
    newyork:stadium('newyork','Citi Field','花旗球场','Mets–Willets Point',
      'https://www.mlb.com/mets/ballpark/transportation/public',{
        grid:[[-548,-226],[14,-290],[569,-212],[-505,-11],[-166,139],[475,24],[-450,236],[-12,279],[575,280],[-98,221]],
        entries:[[[-171,-46],'w'],[[7,89],'m'],[[140,6],'e']],railTo:'s',
        roads:['','','','Roosevelt Avenue',''],connectors:[['n','m'],['s','e']],
        walks:[['southExit','rail'],['eastExit','n']],loops:[['m','w','nw','n','m'],['e','se','s','e'],['n','ne','e','s','m','n']],
        center:[24,-72],width:178,depth:151,side:[['Flushing Meadows Corona Park',163,324,86,42,0,'green'],['Jackie Robinson Rotunda',62,21,33,27,15,'gate']],
        parks:[[-325,213,136,76],[113,292,184,83]],accent:'#859add'
      }),
    tokyo:stadium('tokyo','Japan National Stadium','日本国立竞技场','Kokuritsu-Kyogijo',
      'https://www.jpnsport.go.jp/corp_english/about/access.html',{
        railZh:'国立竞技场站',grid:[[-499,-255],[-147,-268],[428,-219],[-377,3],[-98,126],[375,-19],[-450,252],[101,193],[456,254],[-285,-178]],
        entries:[[[-133,-36],'w'],[[40,70],'m'],[[146,-9],'e']],railTo:'n',
        roads:['','','Gaien Nishi-dori','',''],connectors:[['m','e'],['w','n'],['s','ne']],
        walks:[['westExit','rail'],['eastExit','s']],loops:[['m','s','se','e','m'],['e','ne','s','m','e'],['n','nw','w','n']],
        center:[30,-58],width:177,depth:131,side:[['Tokyo Metropolitan Gymnasium',-335,-128,100,66,20],['Meiji Jingu Gaien',240,101,85,55,0,'green']],
        parks:[[-271,158,118,59],[170,68,142,96]],accent:'#8aa98b'
      }),
    paris:stadium('paris','Stade de France','法兰西体育场','Saint-Denis – Porte de Paris',
      'https://www.stadefrance.com/en/practical-information/how-to-get-there',{
        railZh:'圣但尼·巴黎门站',grid:[[-452,-255],[26,-251],[494,-155],[-421,27],[-184,94],[450,41],[-348,260],[24,226],[552,265],[-560,-184]],
        entries:[[[-154,-47],'w'],[[34,80],'m'],[[160,3],'e']],railTo:'nw',
        roads:['','','','',''],connectors:[['m','e'],['n','w'],['n','m']],
        walks:[['eastExit','ne'],['southExit','s']],loops:[['m','w','n','m'],['e','se','s','m','e'],['n','ne','e','m','w','n']],
        center:[39,-47],width:196,depth:134,side:[['Canal Saint-Denis',-585,111,75,35,0,'water']],
        water:{points:[[-700,-370],[-555,-320],[-529,-71],[-477,146],[-432,345],[-575,401],[-624,180],[-666,-39]],label:[-547,172],name:'Canal Saint-Denis'},
        parks:[[207,121,123,60],[-336,140,92,63]],accent:'#a999c8'
      }),
    london:stadium('london','Wembley Stadium','温布利球场','Wembley Park',
      'https://www.wembleystadium.com/plan-your-visit/getting-to-wembley',{
        railZh:'温布利公园站',grid:[[-503,-289],[28,-252],[522,-224],[-421,-26],[-138,128],[423,-22],[-422,264],[10,263],[469,255],[18,-345]],
        entries:[[[-169,-27],'w'],[[32,91],'m'],[[145,-19],'e']],railTo:'n',
        roads:['','','','',''],connectors:[['m','e'],['w','n'],['m','n']],
        walks:[['rail','westExit'],['eastExit','ne']],loops:[['m','s','sw','w','m'],['e','se','s','m','e'],['n','ne','e','m','n']],
        center:[22,-40],width:195,depth:142,side:[['OVO Arena Wembley',-228,-123,106,70,20],['Olympic Way',38,-162,45,93,0,'green']],
        parks:[[-268,152,99,72],[149,105,100,70]],accent:'#b6a780'
      }),
    hongkong:stadium('hongkong','Kai Tak Stadium','启德主场馆','Sung Wong Toi',
      'https://kaitaksportspark.com.hk/getting-here',{
        railZh:'宋皇臺',grid:[[-511,-228],[44,-264],[498,-181],[-449,-16],[-142,129],[469,-14],[-390,232],[17,244],[538,181],[-567,-95]],
        entries:[[[-160,-15],'w'],[[49,84],'m'],[[159,-4],'e']],railTo:'w',
        roads:['','','Shing Kai Road','',''],connectors:[['w','n'],['m','n'],['m','e']],
        walks:[['westExit','rail'],['southExit','s']],loops:[['m','w','n','m'],['e','ne','n','m','e'],['n','nw','w','sw','s','m','n']],
        center:[45,-50],width:204,depth:137,side:[['Kai Tak Arena',-223,-118,107,77,26],['Kai Tak Sports Ground',248,82,112,65,12,'stadium']],
        water:{points:[[-640,329],[-340,314],[-28,327],[211,291],[540,258],[880,227],[900,605],[-650,605]],label:[474,395],name:'Kowloon Bay'},
        parks:[[90,171,150,62],[-340,146,120,60]],accent:'#6db2ac'
      }),
    losangeles:stadium('losangeles','BMO Stadium','BMO 体育场','Expo Park / USC',
      'https://www.metro.net/destinations/bmo-stadium/',{
        railZh:'博览公园／南加大站',grid:[[-488,-245],[-75,-257],[505,-256],[-438,-1],[-123,133],[476,-16],[-456,268],[32,257],[510,245],[-170,-340]],
        entries:[[[-103,-14],'w'],[[48,80],'m'],[[184,0],'e']],railTo:'n',
        roads:['Exposition Boulevard','','Figueroa Street','MLK Jr. Boulevard',''],connectors:[['m','n'],['e','s'],['m','e']],
        walks:[['westExit','m'],['eastExit','ne']],loops:[['m','w','sw','s','m'],['e','ne','n','m','e'],['n','nw','w','m','s','e','ne','n']],
        center:[86,-44],width:140,depth:101,side:[['Memorial Coliseum',-222,-61,156,95,20,'stadium'],['Exposition Park Rose Garden',-154,-165,112,64,0,'green']],
        parks:[[-350,148,139,88],[-207,-207,105,62],[167,104,106,71]],accent:'#c19e7d'
      })
  };
  function visitorDistrict(site) {
    const approaches=site.exits.map(exit=>site.nodes[exit]);
    const mix=(from,to,weight)=>from.map((value,i)=>value+(to[i]-value)*weight);
    const entrance=mix(approaches[1],site.stopPoints[0],.36);
    return {
      ...site,id:site.id+'-attraction',synthetic:true,
      siteName:'Modeled visitor district near '+site.siteName,
      siteZh:site.siteZh+'周边景区（模拟）',visitorOf:site.siteName,
      attractionEntrance:entrance,attractionApproaches:approaches,
      attractionDwell:approaches.map(point=>mix(site.stage,point,.65)),
      landmarks:[...site.landmarks,
        {name:'Visitor entrance (model)',center:entrance,size:[32,22],height:10,kind:'gate'}]
    };
  }
  const attractions=Object.freeze(Object.fromEntries(Object.entries(all).map(([id,site])=>
    [id,id==='toronto'?waterfrontAttraction():visitorDistrict(site)])));

  return {all,name,attractions};
})();
if (typeof module !== 'undefined') module.exports=CityVenues;
