from collections import defaultdict
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix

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
