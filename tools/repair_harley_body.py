import argparse
from collections import defaultdict
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d

TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Model:
    def __init__(self, path):
        data = Path(path).read_bytes()
        length = struct.unpack_from('<I', data, 12)[0]
        self.doc = json.loads(data[20:20 + length])
        self.buffer = bytearray(data[28 + length:])
        self.primitives = self.doc['meshes'][0]['primitives']

    def read(self, index):
        acc = self.doc['accessors'][index]
        view = self.doc['bufferViews'][acc['bufferView']]
        dtype = np.dtype(TYPES[acc['componentType']])
        width = WIDTHS[acc['type']]
        return np.ndarray(
            (acc['count'], width), dtype=dtype, buffer=self.buffer,
            offset=view.get('byteOffset', 0) + acc.get('byteOffset', 0),
            strides=(view.get('byteStride', dtype.itemsize * width), dtype.itemsize),
        ).copy()

    def primitive(self, primitive):
        data = {key: self.read(i) for key, i in primitive['attributes'].items()}
        data['triangles'] = self.read(primitive['indices']).reshape(-1, 3).astype(int)
        return data

    def texture(self):
        view = self.doc['bufferViews'][self.doc['images'][0]['bufferView']]
        start = view.get('byteOffset', 0)
        return np.asarray(Image.open(BytesIO(self.buffer[start:start + view['byteLength']])).convert('RGB')) / 255

    def save(self, output, replacements):
        accessors = {}
        views = {}
        packed = bytearray()
        for index, array in replacements:
            replacement = self.primitives[index]
            for name, value in array.items():
                if name == 'triangles':
                    replacement['indices'] = self.append(value.ravel().astype('<u2'), 'SCALAR', 5123)
                elif name == 'JOINTS_0':
                    replacement['attributes'][name] = self.append(value.astype('u1'), 'VEC4', 5121)
                else:
                    typ = f'VEC{value.shape[1]}'
                    replacement['attributes'][name] = self.append(value.astype('<f4'), typ, 5126, name == 'POSITION')

        def use_view(index):
            if index not in views:
                old = self.doc['bufferViews'][index]
                packed.extend(b'\0' * (-len(packed) % 4))
                start = old.get('byteOffset', 0)
                views[index] = (len(views), {**old, 'byteOffset': len(packed)})
                packed.extend(self.buffer[start:start + old['byteLength']])
            return views[index][0]

        def use_acc(index):
            if index not in accessors:
                old = self.doc['accessors'][index]
                accessors[index] = (len(accessors), {**old, 'bufferView': use_view(old['bufferView'])})
            return accessors[index][0]

        for primitive in self.primitives:
            primitive['attributes'] = {k: use_acc(v) for k, v in primitive['attributes'].items()}
            primitive['indices'] = use_acc(primitive['indices'])
        for animation in self.doc['animations']:
            for sampler in animation['samplers']:
                for name in ['input', 'output']:
                    sampler[name] = use_acc(sampler[name])
        for skin in self.doc['skins']:
            skin['inverseBindMatrices'] = use_acc(skin['inverseBindMatrices'])
        for image in self.doc['images']:
            image['bufferView'] = use_view(image['bufferView'])
        packed.extend(b'\0' * (-len(packed) % 4))
        self.doc['buffers'][0]['byteLength'] = len(packed)
        self.doc['accessors'] = [acc for _, acc in accessors.values()]
        self.doc['bufferViews'] = [view for _, view in views.values()]
        manifest = json.dumps(self.doc, separators=(',', ':')).encode()
        manifest += b' ' * (-len(manifest) % 4)
        Path(output).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(manifest) + len(packed))
                                 + struct.pack('<I4s', len(manifest), b'JSON') + manifest
                                 + struct.pack('<I4s', len(packed), b'BIN\0') + packed)

    def append(self, values, kind, typ, bounds=False):
        self.buffer.extend(b'\0' * (-len(self.buffer) % 4))
        view = len(self.doc['bufferViews'])
        self.doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.buffer), 'byteLength': values.nbytes})
        self.buffer.extend(values.tobytes())
        acc = {'bufferView': view, 'componentType': typ, 'count': len(values), 'type': kind}
        if bounds:
            acc['min'], acc['max'] = values.min(0).tolist(), values.max(0).tolist()
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors']) - 1


def smoothstep(value):
    t = np.clip(value, 0, 1)
    return t*t*(3-2*t)


def norm(value):
    return value / np.maximum(np.linalg.norm(value, axis=-1, keepdims=True), 1e-12)


def weld(pos, faces):
    _, keep, lookup = np.unique(np.round(pos, 5), axis=0, return_index=True, return_inverse=True)
    f = lookup[faces]
    edges = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    unique, count = np.unique(np.sort(edges, axis=1), return_counts=True, axis=0)
    return keep, lookup, f, unique, count


def fair(pos, edges, strength, count):
    pairs = np.concatenate([edges, edges[:, ::-1]])
    a, b = pairs.T
    graph = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(pos), len(pos))).tocsr()
    degree = np.maximum(np.asarray(graph.sum(axis=1)), 1)
    for _ in range(count):
        for step in [.48, -.32]:
            pos += step * strength[:, None] * (graph @ pos / degree - pos)
    return pos


def dense_normals(pos, faces):
    keep, lookup, f, _, _ = weld(pos, faces)
    v = pos[keep]
    out = np.zeros_like(v)
    n = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]])
    for i in range(3):
        np.add.at(out, f[:, i], n)
    return norm(out)[lookup]


def sample_skin(tex, uv):
    x, y = np.round(uv * (np.array([tex.shape[1], tex.shape[0]]) - 1)).astype(int).T
    srgb = tex[y, x]
    return np.where(srgb > .04045, ((srgb+.055)/1.055)**2.4, srgb/12.92)


def circular_angles(pos):
    center = np.mean(pos[:, [0, 2]], axis=0)
    return np.mod(np.arctan2(pos[:, 2]-center[1], pos[:, 0]-center[0]), 2*np.pi)


def ordered_perimeter(edges, positions):
    links=defaultdict(list)
    for a,b in edges:
        links[a].append(b)
        links[b].append(a)
    assert all(len(v)==2 for v in links.values()), [len(v) for v in links.values()]
    ids=np.array(list(links))
    start=ids[np.argmin(circular_angles(positions[ids]))]
    result=[start]
    previous=None
    current=start
    while True:
        after=next(k for k in links[current] if k!=previous)
        if after==start:break
        result.append(after)
        previous,current=current,after
    assert len(result)==len(links),(len(result),len(links))
    vertices=positions[result][:,[0,2]]
    direction=np.sum(vertices[:,0]*np.roll(vertices[:,1],-1)-vertices[:,1]*np.roll(vertices[:,0],-1))
    if direction<0:result=[result[0],*result[:0:-1]]
    angles=circular_angles(positions[result])
    relative=np.angle(np.exp(1j*(angles-angles[0])))
    relative=np.unwrap(relative)
    # A concave patch can run slightly backwards around the fitted center.
    # Walk the original edges in order instead of sorting across that patch.
    ordered=np.maximum.accumulate(relative)+np.arange(len(result))*1e-7
    scale=min(1,(2*np.pi-angles[0]-.0001)/max(ordered[-1],.0001))
    return np.asarray(result),angles[0]+scale*ordered


def stitch(upper, lower, theta_upper, theta_lower):
    # Both rings point around the wrist in the same direction; merge their
    # angle events to keep each original perimeter edge in exactly one face.
    iu = np.argsort(theta_upper)
    il = np.argsort(theta_lower)
    upper, lower = upper[iu], lower[il]
    ta, tb = theta_upper[iu], theta_lower[il]
    a = b = -1
    faces = []
    for _, side in sorted([(t, 0) for t in ta]+[(t, 1) for t in tb]):
        if side == 0:
            faces.append((upper[a], lower[b], upper[(a+1) % len(upper)]))
            a += 1
        else:
            faces.append((upper[a], lower[b], lower[(b+1) % len(lower)]))
            b += 1
    return np.array(faces)


def wrist_mix(height):
    return smoothstep((.118-height)/.111)


def set_wrist(data, indices, y, fore, hand):
    data['JOINTS_0'][indices] = [fore, hand, 0, 0]
    t = wrist_mix(y)
    data['WEIGHTS_0'][indices] = np.column_stack([1-t, t, np.zeros((len(indices), 2))])


def arm_profile(points, strength):
    # Fit a fair cross-section to the forearm and upper arm using the existing
    # silhouette on each side. Preserve the bone centers and the armpit.
    heights = np.linspace(.102,.465,29)
    sections = []
    for height in heights:
        nearby = points[(abs(points[:,1]-height)<.021)&(strength>.87)]
        lo, hi = np.quantile(nearby[:,[0,2]], [.04,.96], axis=0)
        sections.append(np.r_[(lo+hi)*.5,(hi-lo)*.5])
    profile = gaussian_filter1d(np.asarray(sections),1.35,axis=0)
    sample = np.column_stack([np.interp(points[:,1],heights,col) for col in profile.T])
    for i,d in enumerate([0,2]):
        radius = np.maximum(sample[:,2+i], .018)
        sample[:,2+i] = radius
    xy = points[:,[0,2]]
    relative = xy-sample[:,:2]
    r = np.linalg.norm(relative/sample[:,2:],axis=1)
    cylinder = sample[:,:2]+relative/np.maximum(r[:,None],.24)
    transition = smoothstep((strength-.78)/.21)*smoothstep((points[:,1]-.108)/.058)
    transition *= smoothstep((.490-points[:,1])/.086)
    transition *= .55*smoothstep((r-.32)/.39)
    points[:,[0,2]]=xy+(cylinder-xy)*transition[:,None]
    return points


def trim_wrists(skin, names, descriptors):
    pos=skin['POSITION']
    keep, locate, _, edges, counts=weld(pos, skin['triangles'])
    q=pos[keep]
    fields=np.ones(len(q))
    for side,sign in [('R',-1),('L',1)]:
        boundary=edges[(counts==1)&(q[edges[:,0],0]*sign>.24)&(abs(q[edges[:,0],1]-.055)<.004)]
        candidates=(q[:,0]*sign>.174)&(q[:,1]<.225)
        graph=defaultdict(list)
        for a,b in edges[np.all(candidates[edges],axis=1)]:
            graph[a].append(b)
            graph[b].append(a)
        connected=set(np.unique(boundary))
        scan=list(connected)
        while scan:
            for adjacent in graph[scan.pop()]:
                if adjacent not in connected:
                    connected.add(adjacent)
                    scan.append(adjacent)
        connected.update(edges[np.any(np.isin(edges,list(connected)),axis=1)].ravel())
        group=np.array(sorted(connected))
        fields[group]=q[group,1]-.118
    field=fields[locate]
    for a in descriptors:
        skin[a]=descriptors[a]
    cut={}
    new=defaultdict(list)
    def intersection(a,b):
        key=tuple(sorted((int(a),int(b))))
        if key in cut:return cut[key]
        s=field[a]/(field[a]-field[b])
        index=len(pos)+len(cut)
        cut[key]=index
        for name,value in skin.items():
            if name in ('triangles','JOINTS_0','WEIGHTS_0'):continue
            new[name].append(value[a]*(1-s)+value[b]*s)
        side='R' if pos[a,0]<0 else 'L'
        new['JOINTS_0'].append([names.index('Forearm.'+side),names.index('Hand.'+side),0,0])
        new['WEIGHTS_0'].append([1.,0.,0.,0.])
        return index
    triangles=[]
    for face in skin['triangles']:
        if np.all(field[face]>=0):
            triangles.append(face)
            continue
        loop=[]
        for a,b in zip(face,np.roll(face,-1)):
            if field[a]>=0:loop.append(a)
            if (field[a]>=0)!=(field[b]>=0):loop.append(intersection(a,b))
        triangles.extend([loop[0],loop[i],loop[i+1]] for i in range(1,len(loop)-1))
    for name, values in new.items():
        append=np.asarray(values,dtype=skin[name].dtype)
        skin[name]=np.concatenate([skin[name],append])
    skin['triangles']=np.asarray(triangles,dtype=int)
    print('Removed damaged wrist sections with',len(cut),'interpolated vertices')


def repair(old, model):
    skin = model.primitive(model.primitives[0])
    reference = old.primitive(old.primitives[0])
    hands = [model.primitive(p) for p in model.primitives[1:3]]
    p = skin['POSITION']
    original = p.copy()
    f = skin['triangles']
    used = np.unique(reference['triangles'])
    assert np.array_equal(reference['TEXCOORD_0'][used], skin['TEXCOORD_0'])
    torso = reference['POSITION'][used]
    original_normals = reference['NORMAL'][used]
    x, y, z = torso.T
    # Bring the original chest surface, normals and rig back together. The blend
    # falls away across the belly and shoulder edges and leaves the hair repair.
    chest = smoothstep((y-.235)/.060)*smoothstep((.519-y)/.042)
    chest *= smoothstep((.203-abs(x))/.041)*smoothstep((z+.050)/.088)
    chest_lock = chest > .995
    p[:] = p*(1-chest[:, None])+torso*chest[:, None]
    for key in ('JOINTS_0', 'WEIGHTS_0'):
        skin[key][chest_lock] = reference[key][used[chest_lock]]
    model.doc['materials'][0]['pbrMetallicRoughness']['roughnessFactor'] = old.doc['materials'][0]['pbrMetallicRoughness']['roughnessFactor']
    names = [model.doc['nodes'][i]['name'] for i in model.doc['skins'][0]['joints']]
    trim_wrists(skin, names, {'prior_position':original, 'prior_chest':torso, 'prior_normal':original_normals, 'chest_mix':chest})
    original=skin.pop('prior_position');torso=skin.pop('prior_chest')
    original_normals=skin.pop('prior_normal');chest=skin.pop('chest_mix')
    chest_lock=chest>.995
    p=skin['POSITION'];f=skin['triangles']
    keep, locate, _, edges, counts = weld(p, f)
    welded = p[keep].copy()
    tex = model.texture()
    cuffs = []
    flattened = []
    for side, sign, data in zip(('R', 'L'), (-1, 1), hands):
        boundary = edges[(counts == 1) & (welded[edges[:, 0], 0]*sign > .22)
                         & (abs(welded[edges[:, 0], 1]-.118) < .0001)]
        ring, _ = ordered_perimeter(boundary, welded)
        assert 25 < len(ring) < 120, (side,len(ring))
        lookup = keep[ring]
        q = data['POSITION'].copy()
        hand, fore, upper = [names.index(name + '.' + side) for name in ('Hand', 'Forearm', 'UpperArm')]
        strength = (np.isin(skin['JOINTS_0'], [hand, fore, upper])*skin['WEIGHTS_0']).sum(1)[keep]
        wx, wy, wz = welded.T.copy()
        side_influence = strength * (wx*sign>.13)
        arm_profile(welded, side_influence)
        forearm = smoothstep((strength-.70)/.22)*smoothstep((.326-wy)/.085)
        forearm *= smoothstep((wx*sign-.10)/.055)
        shoulder = smoothstep((strength-.16)/.62)*smoothstep((wy-.33)/.086)
        shoulder *= smoothstep((.532-wy)/.057)*smoothstep((wx*sign-.127)/.065)
        influence=np.maximum(.77*forearm,.56*shoulder)
        influence[ring]=0
        welded = fair(welded, edges, influence, 7)

        # Fit the elbow-to-wrist surface around the center of the existing palm.
        # The source caps were offset and had different widths on each side.
        target_ring = q[40:60]
        target_center = target_ring.mean(0)
        upper_center = welded[ring].mean(0)
        wrist_center=upper_center.copy()
        shell=welded[ring].copy()
        loop,t=ordered_perimeter(boundary,welded)
        assert np.array_equal(ring,loop)
        p[:]=welded[locate]
        seam=np.flatnonzero(np.isin(locate,ring))
        set_wrist(skin,seam,p[seam,1],fore,hand)
        cuff_color = sample_skin(tex, skin['TEXCOORD_0'][lookup])
        average = cuff_color.mean(0)
        cuff_color = average + .86*(cuff_color-average)

        hand_faces = data['triangles']
        hand_faces = hand_faces[np.min(hand_faces, axis=1) >= 40]-40
        q = q[40:]
        hkeep, hinv, _, h_edges, _ = weld(q, hand_faces)
        # Smooth bends in the palm and fingers while pinning the contact ring.
        smooth_hand = smoothstep((.021-q[hkeep,1])/.085)*.68
        q = fair(q[hkeep].copy(), h_edges, smooth_hand, 8)[hinv]
        data['POSITION'] = q
        data['triangles'] = hand_faces
        for key in ['JOINTS_0', 'WEIGHTS_0', 'COLOR_0']:
            data[key] = data[key][40:]
        set_wrist(data, np.arange(20), q[:20,1], fore, hand)

        # Match the color from several points on the forearm, and retain the
        # original hand luminance detail at a lower, continuous strength.
        color = data['COLOR_0']
        hand_color = average * np.array([.98, .97, .96])
        color[:, :3] = hand_color*(.91+.12*color[:, :3])
        t_hand = circular_angles(q[:20])
        t_mid = t_hand
        order=np.argsort(t)
        mid_color=np.column_stack([np.interp(t_mid,t[order],channel[order],period=2*np.pi) for channel in cuff_color.T])
        color[:20,:3]=.55*mid_color+.45*color[:20,:3]
        radial=shell[:,[0,2]]-wrist_center[[0,2]]
        outer_radius=np.linalg.norm(radial,axis=1)
        start_r=np.interp(t_mid,t[order],outer_radius[order],period=2*np.pi)
        end_r=np.linalg.norm(q[:20][:,[0,2]]-target_center[[0,2]],axis=1)
        middle=[]
        layers=[]
        for t_layer in [.22,.42,.62,.82]:
            center=wrist_center+(target_center-wrist_center)*t_layer
            radius=(1-t_layer)*start_r+t_layer*end_r
            taper=1-.16*np.exp(-((t_layer-.62)/.22)**2)
            radius*=taper
            middle.append(np.column_stack([
                center[0]+radius*np.cos(t_mid),
                (1-t_layer)*shell[0,1]+t_layer*q[:20,1],
                center[2]+radius*np.sin(t_mid),
            ]))
            layers.append(np.arange(len(q)+20*(len(layers)),len(q)+20*(len(layers)+1)))
        mid=np.vstack(middle)
        ring_idx=np.arange(len(q)+len(mid),len(q)+len(mid)+len(shell))
        data['POSITION']=np.vstack([q,mid,p[lookup]])
        j_extra=np.tile([fore,hand,0,0],(len(mid)+len(shell),1))
        data['JOINTS_0']=np.vstack([data['JOINTS_0'],j_extra])
        data['WEIGHTS_0']=np.vstack([data['WEIGHTS_0'],np.zeros(j_extra.shape)])
        extra=np.arange(len(q),len(data['POSITION']))
        set_wrist(data,extra,data['POSITION'][extra,1],fore,hand)
        data['WEIGHTS_0'][ring_idx]=skin['WEIGHTS_0'][lookup]
        mid_colors=[mid_color*(1-a)+color[:20,:3]*a for a in [.22,.42,.62,.82]]
        color_extra=np.column_stack([np.vstack([*mid_colors,cuff_color]),np.ones(len(extra))])
        data['COLOR_0']=np.vstack([color,color_extra])
        rows=[(ring_idx,t),*((indices,t_mid) for indices in layers),(np.arange(20),t_hand)]
        joined=np.vstack([stitch(a,b,ta,tb) for (a,ta),(b,tb) in zip(rows,rows[1:])])
        # Ensure winding aligns to the original palm and yields exterior normals.
        faces_join = data['POSITION'][joined]
        centers = faces_join.mean(1)
        radial = centers[:, [0,2]]-((wrist_center+target_center)/2)[[0,2]]
        cross = np.cross(faces_join[:,1]-faces_join[:,0], faces_join[:,2]-faces_join[:,0])
        if np.sum(radial*cross[:,[0,2]]) < 0:
            joined = joined[:, ::-1]
        data['triangles'] = np.vstack([hand_faces, joined])
        # Validate both source polygons and bridge share the same edges.
        bridge_edges=np.sort(np.concatenate([joined[:,[0,1]],joined[:,[1,2]],joined[:,[2,0]]]),axis=1)
        actual={tuple(pair) for pair in bridge_edges if min(pair)>=ring_idx[0]}
        expected={tuple(sorted(pair)) for pair in zip(ring_idx,np.roll(ring_idx,-1))}
        assert actual==expected
        cuffs.append((lookup, ring_idx))
        flattened.append(f' {side} wrist: {len(ring)} forearm and 20 palm perimeter points')

    p[chest_lock] = torso[chest_lock]

    # Shared positions and shared skin weights through both hinges also get
    # shared normals, so separate texture materials cannot produce a step.
    offsets = np.cumsum([0, len(p), len(hands[0]['POSITION'])])
    all_data = [skin,*hands]
    points = np.vstack([a['POSITION'] for a in all_data])
    faces = np.vstack([a['triangles']+b for a,b in zip(all_data, offsets)])
    normals = dense_normals(points, faces)
    affected = np.linalg.norm(p-original, axis=1)
    blend = smoothstep(affected/.009)
    for lookup, _ in cuffs:
        radius = cKDTree(p[lookup]).query(p)[0]
        blend = np.maximum(blend, 1-smoothstep(radius/.061))
    restored = norm(normals[:len(p)]*blend[:,None]+skin['NORMAL']*(1-blend[:,None]))
    skin['NORMAL'] = norm(restored*(1-chest[:,None])+original_normals*chest[:,None])
    assert np.max(np.linalg.norm(p[chest_lock]-torso[chest_lock], axis=1)) < .0003
    for i, data in enumerate(hands, 1):
        start = offsets[i]
        data['NORMAL'] = normals[start:start+len(data['POSITION'])]
        lookup, ring_idx = cuffs[i-1]
        skin['NORMAL'][lookup] = data['NORMAL'][ring_idx]
        assert np.array_equal(p[lookup], data['POSITION'][ring_idx])
        assert np.array_equal(skin['JOINTS_0'][lookup], data['JOINTS_0'][ring_idx])
        assert np.array_equal(skin['WEIGHTS_0'][lookup], data['WEIGHTS_0'][ring_idx])
    model.doc['materials'][1]['doubleSided'] = True
    model.doc['materials'][1]['pbrMetallicRoughness']['baseColorFactor'] = [1,1,1,1]
    model.doc['materials'][1]['pbrMetallicRoughness']['roughnessFactor'] = .88
    print(f'Chest restored on {int(chest_lock.sum())} source vertices. Stitched:' + ''.join(flattened))
    return list(enumerate(all_data))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('reference')
    parser.add_argument('current')
    parser.add_argument('output')
    args = parser.parse_args()
    previous = Model(args.reference)
    current = Model(args.current)
    result = repair(previous, current)
    current.save(args.output, result)
