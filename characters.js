let activeCharacters;
let requestId = 0;
const statusLine = document.getElementById('status');

function instantiateActor(container, actor, prefix) {
  const instance = container.instantiateModelsToScene(name => prefix + name, false, {doNotInstantiate: true});
  const mount = new B.TransformNode(prefix + 'mount', s);
  for (const node of instance.rootNodes) node.parent = mount;
  mount.computeWorldMatrix(true);
  for (const mesh of mount.getChildMeshes()) mesh.computeWorldMatrix(true);
  const {min, max} = mount.getHierarchyBoundingVectors();
  const scale = 1.8 / Math.max(.001, max.y - min.y);
  mount.scaling.setAll(scale);
  mount.position.set(-(min.x + max.x) * scale / 2, .038 - min.y * scale, -(min.z + max.z) * scale / 2);
  mount.parent = actor;
  const clips = new Map(instance.animationGroups.map(group => [group.name.slice(prefix.length).toLowerCase(), group]));
  for (const clip of clips.values()) clip.stop();
  let current;
  return {
    pose(state) {
      const next = clips.get(state) || clips.get('walk') || instance.animationGroups[0];
      if (next === current) return;
      current?.stop();
      next?.start(true);
      current = next;
    },
    dispose() {
      instance.dispose();
      mount.dispose();
    }
  };
}

async function loadCharacters(url, custom = false) {
  const token = ++requestId;
  let container;
  const instances = [];
  try {
    statusLine.textContent = 'Loading character…';
    container = await B.SceneLoader.LoadAssetContainerAsync('', url, s, null, '.glb');
    if (token !== requestId) return;
    if (!container.meshes.some(m => m.getTotalVertices())) throw new Error('Empty model');
    for (let i = 0; i < actors.length; i++) {
      instances.push(instantiateActor(container, actors[i], i ? 'npc-' : 'player-'));
    }
    activeCharacters?.dispose();
    for (const v of visuals) {
      for (const part of v.parts) part.dispose();
      for (const limb of v.limbs) limb.dispose();
    }
    visuals = instances.map(character => ({parts: [], limbs: [], character}));
    const owned = container;
    activeCharacters = {dispose() { instances.forEach(i => i.dispose()); owned.dispose(); }};
    container = null;
    for (const actor of instances) actor.pose('idle');
    statusLine.textContent = custom ? 'Imported character' : 'Character ready · drag to orbit';
  } catch (error) {
    instances.forEach(i => i.dispose());
    if (token === requestId) statusLine.textContent = 'Character could not load · ' + error.message;
  } finally {
    container?.dispose();
    if (custom) URL.revokeObjectURL(url);
  }
}
document.getElementById('file').onchange = event => {
  const file = event.target.files[0];
  if (file) loadCharacters(URL.createObjectURL(file), true);
  event.target.value = '';
};
loadCharacters('assets/character.glb');
