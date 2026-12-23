const ELECTRONICS_CATALOG = [
  {"title":"Games and table lamps","path":"assets/electronics/pack-1.glb.gz","items":[
    {"id":"electronic-bank-lamp","name":"Park Row Banker Lamp","kind":"electronic","form":"lamp","style":"bank","size":[0.34,0.39,0.22],"color":"#365c53","accent":"#b99862","use":"Switch light","price":42,"themed":false,"heavy":false},
    {"id":"electronic-signal-lamp","name":"Wayne Mini Signal Lamp","kind":"electronic","form":"lamp","style":"signal","size":[0.27,0.35,0.27],"color":"#304453","accent":"#d2ab69","use":"Switch signal","price":88,"themed":true,"heavy":false},
    {"id":"electronic-joker-console","name":"Laughing Pier Cartridge Console","kind":"electronic","form":"console","style":"cartridge","size":[0.34,0.1,0.26],"color":"#533c62","accent":"#99ad6b","use":"Run cartridge demo","price":91,"themed":true,"heavy":false},
    {"id":"electronic-wayne-console","name":"Wayne Prism Disc Console","kind":"electronic","form":"console","style":"disc","size":[0.35,0.076,0.25],"color":"#373c48","accent":"#ae926a","use":"Run disc demo","price":145,"themed":true,"heavy":false},
    {"id":"electronic-foundry-console","name":"Foundry Micro Console","kind":"electronic","form":"console","style":"cube","size":[0.21,0.19,0.21],"color":"#3b6664","accent":"#c5a282","use":"Boot console","price":63,"themed":false,"heavy":false},
    {"id":"electronic-game-owl","name":"Clocktower Pocket Arcade","kind":"electronic","form":"handheld","style":"vertical","size":[0.14,0.245,0.045],"color":"#465781","accent":"#d1a46e","use":"Play rooftop game","price":98,"themed":false,"heavy":false},
    {"id":"electronic-game-pier","name":"Pier Pocket Racer","kind":"electronic","form":"handheld","style":"wide","size":[0.25,0.124,0.045],"color":"#88494e","accent":"#bb9d69","use":"Play pier racer","price":74,"themed":false,"heavy":false},
    {"id":"electronic-controller-dual","name":"Wayne Dual-Stick Pad","kind":"electronic","form":"controller","style":"dual","size":[0.22,0.15,0.06],"color":"#384151","accent":"#b48a55","use":"Test buttons","price":53,"themed":true,"heavy":false},
    {"id":"electronic-controller-arcade","name":"Foundry Arcade Stick","kind":"electronic","form":"controller","style":"arcade","size":[0.26,0.12,0.2],"color":"#7a4346","accent":"#ac9b78","use":"Move joystick","price":59,"themed":false,"heavy":false}
  ]},
  {"title":"TVs, phones and clocks","path":"assets/electronics/pack-2.glb.gz","items":[
    {"id":"electronic-tv-portable","name":"Narrows Portable CRT","kind":"electronic","form":"tv","style":"portable","size":[0.37,0.35,0.27],"color":"#624944","accent":"#d1b48b","use":"Change channel","price":61,"themed":false,"heavy":false},
    {"id":"electronic-tv-cabinet","name":"Bristol Walnut Cabinet TV","kind":"electronic","form":"tv","style":"cabinet","size":[0.72,0.64,0.46],"color":"#80573c","accent":"#c5a36f","use":"Change channel","price":146,"themed":false,"heavy":true},
    {"id":"electronic-tv-wide","name":"Monarch Widescreen TV","kind":"electronic","form":"tv","style":"wide","size":[0.88,0.57,0.27],"color":"#323c49","accent":"#a09883","use":"Change channel","price":117,"themed":false,"heavy":true},
    {"id":"electronic-tv-complink","name":"Batcave Monitor","kind":"electronic","form":"tv","style":"monitor","size":[0.52,0.47,0.32],"color":"#293c53","accent":"#ba9163","use":"Cycle Batcave feeds","price":195,"themed":true,"heavy":true},
    {"id":"electronic-phone-flip","name":"Gotham Transit Flip Phone","kind":"electronic","form":"phone","style":"flip","size":[0.087,0.193,0.035],"color":"#68517c","accent":"#cabab1","use":"Open phone screen","price":43,"themed":false,"heavy":false},
    {"id":"electronic-phone-touch","name":"Wayne Glass Smartphone","kind":"electronic","form":"phone","style":"touch","size":[0.086,0.172,0.02],"color":"#254356","accent":"#b69371","use":"Open phone screen","price":131,"themed":true,"heavy":false},
    {"id":"electronic-clock-bells","name":"Bristol Twin-Bell Alarm","kind":"electronic","form":"clock","style":"bells","size":[0.21,0.24,0.107],"color":"#653945","accent":"#ba925b","use":"Ring alarm","price":44,"themed":false,"heavy":false},
    {"id":"electronic-clock-flip","name":"East End Flip Clock","kind":"electronic","form":"clock","style":"flip","size":[0.29,0.126,0.13],"color":"#465752","accent":"#c6a683","use":"Preview alarm","price":39,"themed":false,"heavy":false}
  ]},
  {"title":"Small kitchen appliances","path":"assets/electronics/pack-3.glb.gz","items":[
    {"id":"electronic-toaster","name":"Park Row Pop-Up Toaster","kind":"electronic","form":"kitchen","style":"toast","size":[0.29,0.19,0.17],"color":"#854a48","accent":"#bc9b75","use":"Toast bread","price":37,"themed":false,"heavy":false},
    {"id":"electronic-kettle","name":"Robinson Enamel Kettle","kind":"electronic","form":"kitchen","style":"kettle","size":[0.22,0.27,0.21],"color":"#4a7670","accent":"#beaa8a","use":"Boil water","price":48,"themed":false,"heavy":false},
    {"id":"electronic-espresso","name":"Monarch Espresso Maker","kind":"electronic","form":"kitchen","style":"coffee","size":[0.29,0.33,0.25],"color":"#4f4054","accent":"#c29c72","use":"Pull espresso","price":105,"themed":false,"heavy":false},
    {"id":"electronic-blender","name":"Bristol Glass Blender","kind":"electronic","form":"kitchen","style":"blend","size":[0.19,0.35,0.19],"color":"#40645c","accent":"#b8a278","use":"Blend","price":52,"themed":false,"heavy":false},
    {"id":"electronic-mixer","name":"Wayne Stand Mixer","kind":"electronic","form":"kitchen","style":"mix","size":[0.3,0.31,0.22],"color":"#53647f","accent":"#b49b71","use":"Whisk batter","price":87,"themed":true,"heavy":false},
    {"id":"electronic-waffle","name":"Laughing Pier Waffle Iron","kind":"electronic","form":"kitchen","style":"waffle","size":[0.25,0.13,0.29],"color":"#615570","accent":"#d1ab69","use":"Open waffle iron","price":63,"themed":true,"heavy":false},
    {"id":"electronic-rice","name":"Narrows Rice Cooker","kind":"electronic","form":"kitchen","style":"rice","size":[0.26,0.23,0.26],"color":"#4e5d68","accent":"#b88d61","use":"Steam rice","price":43,"themed":false,"heavy":false},
    {"id":"electronic-scale","name":"Foundry Digital Kitchen Scale","kind":"electronic","form":"kitchen","style":"scale","size":[0.24,0.056,0.19],"color":"#5f6673","accent":"#c3a172","use":"Tare scale","price":32,"themed":false,"heavy":false}
  ]},
  {"title":"Audio, photo and video","path":"assets/electronics/pack-4.glb.gz","items":[
    {"id":"electronic-radio","name":"Gotham Gilded Radio","kind":"electronic","form":"extra","style":"radio","size":[0.31,0.21,0.16],"color":"#77563f","accent":"#ba995b","use":"Tune next station","price":62,"themed":false,"heavy":false},
    {"id":"electronic-cassette","name":"Burnside Dual-Cassette Deck","kind":"electronic","form":"extra","style":"cassette","size":[0.32,0.135,0.18],"color":"#464158","accent":"#ae9275","use":"Play tape","price":74,"themed":false,"heavy":false},
    {"id":"electronic-discman","name":"Gotham Transit Disc Player","kind":"electronic","form":"extra","style":"discman","size":[0.19,0.048,0.18],"color":"#435e64","accent":"#c39f69","use":"Play disc","price":49,"themed":false,"heavy":false},
    {"id":"electronic-turntable","name":"Monarch Brass Turntable","kind":"electronic","form":"extra","style":"record","size":[0.37,0.106,0.33],"color":"#6a453e","accent":"#b79969","use":"Spin record","price":121,"themed":false,"heavy":false},
    {"id":"electronic-camera","name":"GCPD Instant Camera","kind":"electronic","form":"extra","style":"camera","size":[0.2,0.154,0.13],"color":"#35455a","accent":"#a9865d","use":"Take instant photo","price":94,"themed":true,"heavy":false},
    {"id":"electronic-projector","name":"Monarch Film Projector","kind":"electronic","form":"extra","style":"projector","size":[0.29,0.28,0.21],"color":"#5d495c","accent":"#ad916b","use":"Run projector","price":111,"themed":false,"heavy":false},
    {"id":"electronic-vcr","name":"Narrows VHS Player","kind":"electronic","form":"extra","style":"vcr","size":[0.35,0.087,0.23],"color":"#444959","accent":"#ae8e64","use":"Eject tape","price":46,"themed":false,"heavy":false},
    {"id":"electronic-camcorder","name":"Gotham News Camcorder","kind":"electronic","form":"extra","style":"camcorder","size":[0.2,0.16,0.24],"color":"#424957","accent":"#a0a3a0","use":"Record clip","price":102,"themed":false,"heavy":false}
  ]},
  {"title":"Gotham gadgets","path":"assets/electronics/pack-5.glb.gz","items":[
    {"id":"electronic-laptop","name":"Wayne Investigator Laptop","kind":"electronic","form":"extra","style":"laptop","size":[0.31,0.24,0.25],"color":"#394457","accent":"#b3966c","use":"Open case notes","price":162,"themed":true,"heavy":false},
    {"id":"electronic-taxi-radio","name":"Gotham Taxi Hand Radio","kind":"electronic","form":"extra","style":"walkie","size":[0.092,0.28,0.067],"color":"#546b59","accent":"#c8a770","use":"Send radio check","price":58,"themed":false,"heavy":false},
    {"id":"electronic-fan","name":"Bristol Chrome Desk Fan","kind":"electronic","form":"extra","style":"fan","size":[0.27,0.34,0.19],"color":"#4b6d65","accent":"#b9a07c","use":"Start fan","price":46,"themed":false,"heavy":false},
    {"id":"electronic-torch","name":"Batcave Inspection Torch","kind":"electronic","form":"extra","style":"torch","size":[0.095,0.12,0.24],"color":"#30394a","accent":"#d09a55","use":"Switch torch","price":75,"themed":true,"heavy":false},
    {"id":"electronic-scanner","name":"GCPD Desk Scanner","kind":"electronic","form":"extra","style":"scanner","size":[0.26,0.14,0.21],"color":"#354967","accent":"#b99d6a","use":"Scan Gotham channels","price":75,"themed":true,"heavy":false},
    {"id":"electronic-pager","name":"Arkham Staff Pager","kind":"electronic","form":"extra","style":"pager","size":[0.115,0.071,0.039],"color":"#555572","accent":"#bfaa73","use":"Read page","price":58,"themed":true,"heavy":false},
    {"id":"electronic-meter","name":"Foundry Analog Multimeter","kind":"electronic","form":"extra","style":"meter","size":[0.147,0.2,0.08],"color":"#774836","accent":"#cac19c","use":"Run meter test","price":52,"themed":false,"heavy":false}
  ]}
];
