/* Gallery assets are loaded only when Test Island is entered. */
const LOOT_SHOWCASE = [
  ['Patchwork Hare', 'assets/loot-showcase/patchwork-hare.glb', 1.46],
  ['Ember Moth', 'assets/loot-showcase/ember-moth.glb', 1.47],
  ['Harbor Seal', 'assets/loot-showcase/harbor-seal.glb', 1.58],
  ['Moonstone Signet', 'assets/loot-showcase/moonstone-signet.glb', 7.5],
  ['Enamel Cicada', 'assets/loot-showcase/enamel-cicada.glb', 6.0],
  ['Garnet Teardrop', 'assets/loot-showcase/garnet-teardrop.glb', 5.5],
  ['Roofline Gargoyle', 'assets/loot-showcase/roofline-gargoyle.glb', 1.8],
  ['Tide Diver', 'assets/loot-showcase/tide-diver.glb', 2.0],
  ['Fox Courier', 'assets/loot-showcase/fox-courier.glb', 1.9],
];

function createLootShowcase(B, scene, island, sculpturesOnly=false) {
  const group = new B.TransformNode('Test Island collectible gallery', scene);
  group.parent = island;
  const materials = Object.fromEntries(Object.entries({
    pedestal: '#333843', rim: '#a7835c', felt: '#233a40', fabric: '#65534c',
  }).map(([key, hex]) => {
    const mat = new B.StandardMaterial('Collectible gallery '+key, scene);
    mat.diffuseColor = B.Color3.FromHexString(hex);
    mat.specularColor.set(.08,.08,.08);
    return [key, mat];
  }));
  const stands = [];
  const fill = new B.HemisphericLight('Collectible display fill', new B.Vector3(-.28,1,.65), scene);
  fill.diffuse.set(.82,.88,1);
  fill.groundColor.set(.27,.23,.20);
  fill.intensity = .55;
  fill.includedOnlyMeshes = [];
  fill.setEnabled(false);

  function displayTier(parent, name, diameter, height, y, material) {
    const mesh = B.MeshBuilder.CreateCylinder(name, {diameter,height,tessellation:20}, scene);
    mesh.parent = parent;
    mesh.position.y = y;
    mesh.material = material;
    mesh.isPickable = false;
    return mesh;
  }

  const displays = (sculpturesOnly?LOOT_SHOWCASE.slice(6):LOOT_SHOWCASE).map(([name, url, scale], index) => {
    const row = Math.floor(index/3), column = index%3;
    const marker = new B.TransformNode(name+' stand', scene);
    marker.parent = group;
    marker.position.set(2.25+column*2.35,0,-3.3-row*2.85);
    stands.push(marker.position);
    const y = row===1?1.09:.92;
    displayTier(marker,'Gallery foot',.94,.075,.038,materials.rim);
    displayTier(marker,'Gallery pedestal',.85,y-.13,(y-.13)/2+.075,materials.pedestal);
    displayTier(marker,'Brass rim',1.01,.040,y-.037,materials.rim);
    displayTier(marker,'Soft display top',.99,.031,y-.013,row===1?materials.felt:materials.fabric);
    const label = citySignFace(B,scene,name,.85,.124,'#f4e5ce','collectible nameplate');
    label.parent = marker;
    label.rotation.y = Math.PI;
    label.position.set(0,y-.195,.435);
    label.isPickable = false;
    const model = new B.TransformNode(name+' exhibit', scene);
    model.parent = marker;
    model.position.y = y+.01;
    model.scaling.setAll(scale);
    model.metadata = { title:name, source:url };
    return { name, url, model };
  });

  async function importDisplay({name,url,model}) {
    const split = url.lastIndexOf('/')+1;
    try {
      const result = await B.SceneLoader.ImportMeshAsync('',url.slice(0,split),url.slice(split),scene);
      polishGothamProp(result.meshes);
      const nodes = new Set([...result.meshes,...result.transformNodes]);
      for (const node of nodes) if (!nodes.has(node.parent)) node.parent = model;
      for (const mesh of result.meshes) {
        mesh.isPickable = false;
        if (mesh.getTotalVertices()>0) fill.includedOnlyMeshes.push(mesh);
      }
      if(group.isEnabled())fill.setEnabled(true);
      model.metadata.loaded = true;
    } catch (error) {
      model.metadata.loaded = false;
      console.error('Could not load collectible '+name,error);
    }
  }

  async function loadChunk(start) {
    for(let index=start;index<displays.length;index+=3)await importDisplay(displays[index]);
  }
  const loaded=Promise.all([0,1,2].map(loadChunk));
  return { stands,loaded,setActive(active){group.setEnabled(active);fill.setEnabled(active&&fill.includedOnlyMeshes.length>0);} };
}
