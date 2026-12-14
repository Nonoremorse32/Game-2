/* Game 2's second map uses the same world units, player and camera as Test Island. */
function createIslandOne(B, scene) {
  const origin = 512;
  const root = new B.TransformNode('Island 1', scene);
  root.position.x = origin;
  const walls = [], lockers = [], roofs = [];
  const bounds = { x: 78, z: 65 };
  const colors = {
    stone: '#39445a', lightStone: '#566681', bevel: '#747e91', dark: '#182135',
    roof: '#252e45', asphalt: '#303947', slate: '#444b60', black: '#151c29',
    gold: '#e7ac49', lamp: '#ffd681', water: '#22385b', sand: '#797081',
    cliff: '#464c64', grass: '#334e4b', leaf: '#365954', brightLeaf: '#476860',
    trunk: '#493d4f', small: '#3c6a59', medium: '#365985', large: '#624f80',
    red: '#b2464c', glass: '#759bb4', tire: '#1e2230',
  };
  const materials = Object.fromEntries(Object.entries(colors).map(([name, hex]) => {
    const material = new B.StandardMaterial('Gates ' + name, scene);
    material.diffuseColor = B.Color3.FromHexString(hex);
    material.specularColor.set(.065, .065, .075);
    if (name === 'lamp' || name === 'gold') {
      material.emissiveColor = material.diffuseColor.scale(name === 'lamp' ? .82 : .30);
    }
    return [name, material];
  }));

  let parent = root, batch = new Map();
  function finishBatch() {
    for (const meshes of batch.values()) {
      if (meshes.length === 1) continue;
      const merged = B.Mesh.MergeMeshes(meshes, true, true);
      merged.bakeTransformIntoVertices(parent.computeWorldMatrix(true).clone().invert());
      merged.parent = parent;
      merged.isPickable = false;
    }
    batch = new Map();
  }
  function mesh(name, object, x, y, z, material, dynamic = false) {
    object.name = name;
    object.parent = parent;
    object.position.set(x, y, z);
    object.material = materials[material];
    object.isPickable = false;
    if (!dynamic) {
      if (!batch.has(material)) batch.set(material, []);
      batch.get(material).push(object);
    }
    return object;
  }
  function box(name, x, y, z, width, height, depth, material, dynamic = false) {
    return mesh(name, B.MeshBuilder.CreateBox(name, { width, height, depth }, scene),
      x, y, z, material, dynamic);
  }
  function shape(name, x, y, z, points, material, flat = false) {
    // Fan from an interior point. The art shapes below have a visible center.
    const positions = [0, 0, 0], indices = [], normals = [], uvs = [.5,.5];
    for (const [u, v] of points) {
      positions.push(u, flat ? 0 : v, flat ? v : 0);
      uvs.push(.5,.5);
    }
    for (let i = 1; i <= points.length; i++) {
      const next = i % points.length + 1;
      indices.push(0, i, next, 0, next, i);
    }
    B.VertexData.ComputeNormals(positions, indices, normals);
    for (let i = 0; i < normals.length; i += 3) normals[i + (flat ? 1 : 2)] = flat ? 1 : -1;
    const data = new B.VertexData();
    Object.assign(data, { positions, indices, normals, uvs });
    const object = new B.Mesh(name, scene);
    data.applyToMesh(object);
    return mesh(name, object, x, y, z, material);
  }
  function solid(name, x, z, width, depth, height, material, door = null) {
    walls.push({ x, z, w: width / 2, d: depth / 2, door });
    return box(name, x, height / 2, z, width, height, depth, material, !!door);
  }
  function cylinder(name, x, y, z, diameter, height, material, top = diameter, dynamic = false) {
    return mesh(name, B.MeshBuilder.CreateCylinder(name, {
      height, diameterTop: top, diameterBottom: diameter, tessellation: 10,
    }, scene), x, y, z, material, dynamic);
  }
  function sphere(name, x, y, z, width, height, depth, material, dynamic = false) {
    const object = mesh(name, B.MeshBuilder.CreateSphere(name, { diameter: 1, segments: 8 }, scene),
      x, y, z, material, dynamic);
    object.scaling.set(width, height, depth);
    return object;
  }
  function namedSign(name, title, width, height, x, y, z, yaw = Math.PI) {
    const texture = new B.DynamicTexture(name, { width: width > 3 ? 1024 : 256, height: 128 }, scene, false);
    const ctx = texture.getContext(), size = texture.getSize();
    ctx.fillStyle = '#20273a';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.strokeStyle = '#d99b40';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, size.width - 10, size.height - 10);
    ctx.fillStyle = '#ffdb92';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 76px ' + (width > 3 ? 'Georgia' : 'system-ui');
    ctx.fillText(title, size.width / 2, size.height / 2, size.width - 24);
    texture.update();
    const material = new B.StandardMaterial(name, scene);
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.emissiveColor.set(.63, .56, .47);
    material.specularColor.set(0, 0, 0);
    const sign = B.MeshBuilder.CreatePlane(name, { width, height }, scene);
    sign.parent = parent;
    sign.position.set(x, y, z);
    sign.rotation.y = yaw;
    sign.material = material;
    sign.isPickable = false;
  }
  function bat(x, y, z, size, material, flat = false) {
    const points = [[-1,.38],[-.75,.28],[-.43,.2],[-.23,.32],[-.155,.54],
      [-.075,.37],[.075,.37],[.155,.54],[.23,.32],[.43,.2],[.75,.28],[1,.38],
      [.81,-.02],[.62,-.19],[.36,-.12],[.19,-.28],[0,-.48],
      [-.19,-.28],[-.36,-.12],[-.62,-.19],[-.81,-.02]];
    return shape('bat crest', x, y, z, points.map(([u,v]) => [u*size,v*size]), material, flat);
  }

  // Cliffs, harbor and the four walk-off approaches.
  box('harbor', 0, -2.7, 0, 520, .16, 520, 'water');
  box('stone island base', 0, -1.45, 0, 160, 2.55, 133, 'cliff');
  box('shore', 0, -.22, 0, 158, .25, 131, 'sand');
  box('island turf', 0, -.11, 0, 150, .12, 123, 'grass');
  box('facility pavement', 0, -.045, 0, 120, .09, 90, 'asphalt');
  box('north road', 0, -.046, 55, 15, .09, 20, 'asphalt');
  box('south road', 0, -.046, -55, 15, .09, 20, 'asphalt');
  box('east road', 68.5, -.046, 0, 17, .09, 14, 'asphalt');
  box('west road', -68.5, -.046, 0, 17, .09, 14, 'asphalt');
  finishBatch();

  function tree(x, z, scale) {
    cylinder('gnarled trunk', x, .78*scale, z, .38*scale, 1.56*scale, 'trunk', .21*scale);
    sphere('canopy', x, 2.28*scale, z, 2.1*scale, 2.45*scale, 2.0*scale, 'leaf');
    sphere('canopy', x+.57*scale, 1.9*scale, z+.23*scale, 1.4*scale, 1.6*scale, 1.47*scale, 'brightLeaf');
    walls.push({ x, z, w: .22*scale, d: .22*scale, door: null });
  }
  for (let i = 0; i < 14; i++) {
    const x = -69 + i * 10.6;
    if (Math.abs(x) < 9) continue;
    tree(x, 53 + (i % 3)*2.8, 1+(i % 4)*.12);
    tree(-x, -52-(i % 3)*3.5, 1.1+(i % 3)*.17);
  }
  for (const x of [-67, 67]) {
    for (const z of [-41,-31,-21,19,31,43]) tree(x+(z%3), z, 1.12);
  }
  // Distant angular towers silhouette the harbor behind the storage blocks.
  for (let i = 0; i < 24; i++) {
    const x = -138 + i*12, z = 108 + (i % 4)*6;
    const height = 9+(i*13 % 28), width = 5+i%5;
    box('distant tower', x, height/2-3, z, width, height, 7, 'dark');
    box('distant spire', x, height-1, z, width*.55, 4, 4, 'roof');
    for (let j = 2; j < height-3; j += 3.3) {
      box('tower window', x-1.05, j-2, z-3.52, .38, .8, .045, 'gold');
      if ((j+i)%4 > 1) box('tower window', x+1.05, j-2, z-3.52, .38, .8, .045, 'gold');
    }
  }
  finishBatch();

  const widths = [4, 5.5, 7.5], depths = [6, 8, 10];
  const rows = [
    { front: -15.4, face: 1, sizes: [4, 3, 3] },
    { front: -5.4, face: -1, sizes: [3, 4, 3] },
    { front: 15.4, face: -1, sizes: [3, 3, 4] },
  ];
  const wall = .22;
  const slabY = .016;
  for (const [rowIndex, { front, face, sizes }] of rows.entries()) {
    const lineup = sizes.flatMap((count, type) => Array(count).fill(type));
    const rowWidth = lineup.reduce((total, type) => total + widths[type] + wall, wall);
    let left = -rowWidth / 2 + wall;
    for (const [column, type] of lineup.entries()) {
      const width = widths[type], depth = depths[type], x = left + width/2;
      const z = front - face*depth/2;
      const id = String(rowIndex*10+column+1).padStart(2, '0');
      const paint = ['small','medium','large'][type];
      const label = ['S','M','L'][type] + '-' + id;
      const locker = { label, x, z: front, face, open: false, lift: 0, width, depth };
      lockers.push(locker);

      const partitionDepth = Math.max(depth, depths[lineup[column-1]] ?? 0);
      solid('locker partition', left-wall/2, front-face*partitionDepth/2, wall, partitionDepth, 4.65, 'stone');
      solid('locker back', x, front-face*(depth+wall/2), width+2*wall, wall, 4.65, 'stone');
      if (column === lineup.length-1) solid('end pier', left+width+wall/2, z, wall, depth, 4.65, 'stone');
      box('locker slab', x, slabY, z, width, .025, depth, 'slate');
      box('lintel', x, 4.35, front, width+wall, .68, .48, 'lightStone');
      box('lintel cornice', x, 4.77, front+face*.06, width+wall, .20, .57, 'bevel');
      box('bottom sill', x, .035, front, width, .06, .53, 'lightStone');
      namedSign('locker ' + label, label, 1.27, .35, x, 4.35, front+face*.251, face === 1 ? Math.PI : 0);
      box('amber locker light', x, 4.01, front+face*.23, .95, .11, .26, 'lamp');
      const shutter = new B.TransformNode('shutter ' + label, scene);
      shutter.parent = root;
      shutter.position.set(x, 0, front);
      locker.shutter = shutter;
      const rowBatch = batch;
      batch = new Map();
      parent = shutter;
      solid('roller shutter', 0, 0, width-.055, .16, 4, paint, locker);
      // The shutter is drawn in local coordinates, but collision uses world layout.
      Object.assign(walls.at(-1), { x, z: front });
      for (let rib = 1; rib < 19; rib++) {
        box('shutter rib', 0, rib*.21, face*.086, width-.08, .042, .035, 'dark');
      }
      bat(0, 2.18, face*.112, Math.min(1.25, width*.27), 'gold');
      box('pull bar', 0, .52, face*.17, .43, .09, .13, 'lightStone');
      finishBatch();
      parent = root;
      batch = rowBatch;
      left += width+wall;
    }
    // The center row faces the south aisle. Both of its ends remain open for turns.
    if (rowIndex === 1) {
      solid('middle row rear facade', 0, 5.12, rowWidth, .54, 4.87, 'stone');
      box('middle row rear cornice', 0, 4.85, 5.35, rowWidth+.32, .22, .64, 'bevel');
      for (let x = -rowWidth/2+2; x < rowWidth/2; x += 4.6) {
        box('rear rib', x, 2.35, 5.41, .25, 4.5, .23, 'lightStone');
        box('rear amber window', x+1.1, 3.87, 5.401, 1.55, .48, .11, 'lamp');
      }
    }
    finishBatch();
    const roof = new B.TransformNode('vaulted roof ' + (rowIndex+1), scene);
    roof.parent = root;
    parent = roof;
    const centerZ = front-face*5;
    for (let segment = -4; segment <= 4; segment++) {
      const angle = segment*.146;
      const section = box('vaulted roof panel', 0, 2.22+3.85*Math.cos(angle), centerZ+Math.sin(angle)*8.4,
        rowWidth+.56, .22, 1.29, 'roof');
      section.rotation.x = angle*.52;
    }
    for (const x of [-rowWidth/2, -rowWidth/4, 0, rowWidth/4, rowWidth/2]) {
      for (let segment = -4; segment <= 4; segment++) {
        const angle = segment*.146;
        const rib = box('raised roof seam', x, 2.36+3.85*Math.cos(angle), centerZ+Math.sin(angle)*8.4,
          .19, .13, 1.29, 'lightStone');
        rib.rotation.x = angle*.52;
      }
    }
    for (const z of [centerZ-4.5, centerZ+4.5]) {
      box('ridge clerestory band', 0, 5.31, z, rowWidth+.46, .45, .20, 'dark');
      for (let x = -rowWidth/2+1; x < rowWidth/2; x += 1.65) {
        box('lit clerestory pane', x, 5.31, z, 1.28, .30, .23, 'gold');
      }
    }
    finishBatch();
    parent = root;
    roofs.push({ roof, halfWidth: rowWidth/2+.5, z: centerZ });
  }

  // Road markings and a full racetrack-shaped circulation route inside the fence.
  for (const z of [-10.4, 10.4]) {
    for (let x = -43; x <= 43; x += 4) {
      if (Math.abs(x) > 5) box('aisle dash', x, .012, z, 2.0, .015, .105, 'gold');
    }
    bat(0, .014, z, 2.75, 'gold', true);
  }
  for (const x of [-44, 44]) {
    for (let z = -19; z <= 19; z += 4) box('turn lane dash', x, .012, z, .105, .015, 1.95, 'gold');
  }
  for (const direction of [-1,1]) {
    for (let n = 0; n < 7; n++) box('gate stripes', n*1.75-5.25, .012, -42+direction*2, .78, .016, .18, 'gold');
  }
  finishBatch();

  function fence(x, z, length, alongX) {
    solid('wall plinth', x, z, alongX ? length : .58, alongX ? .58 : length, .72, 'stone');
    walls.push({ x, z, w: (alongX ? length : .38)/2, d: (alongX ? .38 : length)/2, door: null });
    for (const y of [1.12, 2.33]) {
      box('fence rail', x, y, z, alongX ? length : .12, .09, alongX ? .12 : length, 'dark');
    }
    for (let i = -length/2+.45; i < length/2; i += .65) {
      const px = alongX ? x+i : x, pz = alongX ? z : z+i;
      box('iron picket', px, 1.62, pz, .105, 1.74, .105, 'dark');
      cylinder('fence spear', px, 2.61, pz, .17, .25, 'dark', 0);
    }
  }
  for (const x of [-29.9, 29.9]) {
    fence(x*1.12, -44.5, 53.1, true);
    fence(x*1.12, 44.5, 53.1, true);
  }
  for (const x of [-59.5,59.5]) {
    for (const z of [-25.35,25.35]) fence(x,z,38.3,false);
  }
  finishBatch();

  function lantern(x, z, height = 4.2) {
    cylinder('lantern post', x, height/2, z, .25, height, 'dark', .14);
    box('lamp housing', x, height-.14, z, .60, .79, .60, 'dark');
    for (const sign of [-1,1]) {
      box('amber glass', x, height-.14, z+sign*.311, .39, .56, .035, 'lamp');
      box('amber glass', x+sign*.311, height-.14, z, .035, .56, .39, 'lamp');
    }
    cylinder('lantern cap', x, height+.35, z, .92, .22, 'dark', .38);
  }

  // South entrance. Art-deco arch, glowing tracery, and crouched bat gargoyles.
  for (const side of [-1,1]) {
    const x = side*8.4;
    solid('gate tower', x, -44.4, 3.4, 3.6, 8.0, 'stone');
    box('tower foot', x, .48, -44.4, 4.0, .96, 4.1, 'lightStone');
    box('tower cornice', x, 7.83, -44.4, 3.9, .53, 4.05, 'bevel');
    for (const dx of [-.9,.9]) {
      box('tower pier', x+dx, 4.35, -46.27, .43, 6.35, .37, 'lightStone');
      box('tower slit', x+dx*.45, 5.58, -46.28, .32, 2.56, .14, 'lamp');
      cylinder('tower finial', x+dx, 8.21, -45.52, .46, .75, 'dark', .10);
    }
    box('tower banner', x, 3.17, -46.38, 1.38, 2.24, .08, 'dark');
    bat(x, 3.33, -46.44, .57, 'gold');
    sphere('gargoyle body', x, 8.59, -44.4, .86, 1.21, 1.26, 'dark');
    sphere('gargoyle head', x, 9.08, -44.98, .56, .55, .65, 'stone');
    for (const ear of [-1,1]) {
      cylinder('gargoyle ear', x+ear*.20, 9.42, -45.02, .22, .46, 'dark', .02);
      sphere('gargoyle eye', x+ear*.15, 9.14, -45.24, .09, .09, .12, 'gold');
      shape('gargoyle wing', x+ear*.65, 8.65, -44.10,
        [[-.39*ear,-.19],[-.66*ear,.42],[.55*ear,1.03],[1.41*ear,1.25],[1.13*ear,.69],
          [.96*ear,.11],[.52*ear,.36],[.43*ear,-.09]], 'dark');
    }
    lantern(side*11.9, -47.9, 3.35);
  }
  for (let i = -8; i <= 8; i++) {
    const x = i*.86, y = 7.02 + 2.40*Math.cos(x*Math.PI/16);
    const segment = box('carved arch block', x, y, -44.4, 1.01, 1.32, 1.62, 'stone');
    segment.rotation.z = -Math.atan(2.40*Math.PI/16*Math.sin(x*Math.PI/16));
    const trim = box('gold arch inset', x, y-.24, -45.25, .98, .095, .12, 'gold');
    trim.rotation.z = segment.rotation.z;
  }
  box('gate keystone', 0, 9.87, -44.44, 3.12, 1.55, 1.89, 'dark');
  bat(0, 9.99, -45.44, 1.25, 'gold');
  namedSign('storage entrance', 'THE GATES', 9.2, .94, 0, 8.13, -45.44, 0);
  namedSign('storage subtitle', 'WAYNE STORAGE', 5.24, .46, 0, 7.43, -45.32, 0);
  finishBatch();

  function serviceBuilding(x, z, width, title, tall) {
    const height = tall ? 8.2 : 4.5, face = z > 0 ? -1 : 1;
    solid(title, x, z, width, 7.3, height, 'stone');
    box('stepped parapet', x, height+.23, z, width+.45, .49, 7.55, 'lightStone');
    box('raised central bay', x, height+.75, z, width*.34, 1.55, 6.25, 'dark');
    const front = z+face*3.69;
    for (let i = -2; i <= 2; i++) {
      box('facade pier', x+i*width*.2, height*.42, front, .32, height*.82, .58, 'lightStone');
      if (i < 2) {
        box('warm window', x+(i+.5)*width*.2, height*.58, front+face*.071, width*.12, height*.36, .19, 'lamp');
        box('window mullion', x+(i+.5)*width*.2, height*.58, front+face*.18, .075, height*.36, .06, 'dark');
      }
    }
    box('entry canopy', x, 2.87, front+face*.65, 3.2, .36, 1.56, 'dark');
    box('entry', x, 1.18, front, 1.95, 2.36, .16, 'dark');
    namedSign(title+' sign', title, Math.min(6,width*.7), .53, x, height+.62, front+face*.24,
      face === 1 ? Math.PI : 0);
    if (tall) bat(x, height*.72, front+face*.38, 1.0, 'gold');
  }
  serviceBuilding(-40, 37, 15, 'SECURITY', true);
  serviceBuilding(-40, -37, 11, 'RESTROOMS', false);
  serviceBuilding(40, 37, 12, 'MECHANICAL', false);
  serviceBuilding(40, -37, 13, 'MAINTENANCE', false);
  for (const x of [-54, 54]) for (const z of [-28,0,28]) lantern(x,z);
  finishBatch();
  for (const x of [-8.5,8.5]) for (const z of [-61,61]) lantern(x,z,2.5);
  for (const x of [-74,74]) for (const z of [-7,7]) lantern(x,z,2.5);
  namedSign('south crossing', 'TEST ISLAND', 3.9, .56, -8.3, 1.95, -62, Math.PI);
  namedSign('north crossing', 'TEST ISLAND', 3.9, .56, 8.3, 1.95, 62, 0);
  namedSign('east crossing', 'TEST ISLAND', 3.9, .56, 75, 1.95, 7.4, Math.PI/2);
  namedSign('west crossing', 'TEST ISLAND', 3.9, .56, -75, 1.95, -7.4, -Math.PI/2);
  finishBatch();

  const car = { node: new B.TransformNode('Wayne runabout', scene), x: 4.25, z: -53, yaw: -.13, speed: 0 };
  const carLength = 4.5, carWidth = 1.9, wheelbase = 2.65;
  car.node.parent = root;
  parent = car.node;
  box('car chassis', 0, .51, 0, 1.91, .54, 4.19, 'dark');
  box('car main body', 0, .74, .08, 1.83, .41, 4.34, 'medium');
  box('front splitter', 0, .36, 2.04, 1.80, .22, .42, 'black');
  box('rear bumper', 0, .48, -2.07, 1.85, .25, .34, 'dark');
  const windshield = box('windshield', 0, 1.25, .42, 1.41, .66, .10, 'glass');
  windshield.rotation.x = .56;
  const backGlass = box('rear windshield', 0, 1.24, -1.12, 1.39, .64, .10, 'glass');
  backGlass.rotation.x = -.56;
  box('car roof', 0, 1.57, -.35, 1.47, .15, 1.27, 'medium');
  for (const side of [-1,1]) {
    box('side window', side*.717, 1.24, -.34, .07, .47, 1.42, 'glass');
    box('center roof pillar', side*.753, 1.24, -.33, .08, .55, .13, 'dark');
    box('headlight', side*.62, .68, 2.227, .52, .21, .059, 'lamp');
    box('tail light', side*.62, .70, -2.237, .49, .16, .074, 'red');
    box('pinstripe', side*.922, .78, .01, .036, .05, 3.16, 'gold');
    for (const z of [-wheelbase/2, wheelbase/2]) {
      const tire = cylinder('tire', side*.91, .38, z, .75, .28, 'tire');
      tire.rotation.z = Math.PI/2;
      const rim = cylinder('wheel hub', side*1.046, .38, z, .38, .03, 'lightStone');
      rim.rotation.z = Math.PI/2;
    }
  }
  bat(0, .953, 1.31, .34, 'gold', true);
  finishBatch();
  parent = root;

  function syncCar() {
    car.node.position.set(car.x, 0, car.z);
    car.node.rotation.y = car.yaw;
  }
  syncCar();

  function solidWall(w) { return !w.door || w.door.lift < .82; }
  function canWalk(x, z, radius = .29, includeCar = true) {
    if (walls.some(w => solidWall(w) &&
      Math.hypot(Math.max(0, Math.abs(x-w.x)-w.w), Math.max(0, Math.abs(z-w.z)-w.d)) < radius)) return false;
    if (!includeCar) return true;
    const dx = x-car.x, dz = z-car.z, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
    return Math.hypot(Math.max(0, Math.abs(dx*cos-dz*sin)-carWidth/2),
      Math.max(0, Math.abs(dx*sin+dz*cos)-carLength/2)) >= radius;
  }
  function canDrive(x, z, yaw) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), c = Math.abs(cos), s = Math.abs(sin);
    const hw = 1.075, hd = carLength/2;
    const xReach = hw*c+hd*s, zReach = hw*s+hd*c;
    if (Math.abs(x)+xReach >= bounds.x-1 || Math.abs(z)+zReach >= bounds.z-1) return false;
    return !walls.some(w => {
      if (!solidWall(w)) return false;
      const dx = w.x-x, dz = w.z-z;
      return Math.abs(dx) < w.w+xReach && Math.abs(dz) < w.d+zReach &&
        Math.abs(dx*cos-dz*sin) < hw+w.w*c+w.d*s &&
        Math.abs(dx*sin+dz*cos) < hd+w.w*s+w.d*c;
    });
  }
  function drive(dt, steering, throttle) {
    const target = throttle * (throttle > 0 ? 10.5 : 4.2);
    const change = Math.abs(target) > Math.abs(car.speed) && car.speed*target >= 0 ? 6 : 12;
    const delta = target-car.speed;
    car.speed += Math.sign(delta)*Math.min(Math.abs(delta),change*dt);
    const distance = car.speed*dt;
    // Integrate in short steps so thin jambs and other walls cannot be tunneled through.
    const count = Math.max(1, Math.ceil(Math.abs(distance)/.16));
    const step = distance/count;
    for (let i = 0; i < count; i++) {
      const turn = Math.tan(steering*.60)*step/wheelbase;
      const yaw = car.yaw+turn, mid = car.yaw+turn/2;
      const x = car.x+Math.sin(mid)*step, z = car.z+Math.cos(mid)*step;
      if (!canDrive(x,z,yaw)) { car.speed = 0; break; }
      Object.assign(car, { x,z,yaw });
    }
    syncCar();
  }
  function exitCar() {
    if (Math.abs(car.speed) > .45) return null;
    for (const [side, fore] of [[-1,0],[1,0],[-1,-1.5],[1,-1.5],[0,-2.85],[0,2.85]]) {
      const cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
      const x = car.x+side*1.55*cos+fore*sin, z = car.z-side*1.55*sin+fore*cos;
      if (Math.abs(x)<bounds.x-.8 && Math.abs(z)<bounds.z-.8 && canWalk(x,z)) return { x:x+origin,z };
    }
    return null;
  }
  function step(dt, x, z, revealRoof) {
    for (const locker of lockers) {
      // Block closing over either the car or the player before moving the shutter.
      if (!locker.open && locker.lift > 0 &&
          ((Math.abs(x-locker.x)<locker.width/2+.36 && Math.abs(z-locker.z)<.43) ||
           (Math.abs(car.x-locker.x)<locker.width/2+2.25 && Math.abs(car.z-locker.z)<2.25))) {
        locker.open = true;
      }
      const delta = (locker.open ? 1 : 0) - locker.lift;
      locker.lift += Math.sign(delta)*Math.min(Math.abs(delta), dt*1.75);
      locker.shutter.position.y = 4*locker.lift;
      locker.shutter.scaling.y = Math.max(.025,1-locker.lift);
    }
    for (const { roof, halfWidth, z: roofZ } of roofs) {
      roof.setEnabled(!revealRoof || Math.abs(x)>halfWidth || Math.abs(z-roofZ)>5.3);
    }
  }
  function nearbyLocker(x, z) {
    return lockers.find(l => Math.abs(x-l.x)<l.width/2 &&
      Math.abs(z-l.z)<2.75 && (z-l.z)*l.face>-.5);
  }

  return { origin, root, bounds, lockers, rows, car, canWalk, canDrive, drive, exitCar, step, nearbyLocker };
}
