import argparse

import numpy as np

from mesh import Model, dense_normals, fair, norm, smoothstep, weld


def band(value, low, high, edge):
    return smoothstep((value-low)/edge)*smoothstep((high-value)/edge)


def sculpt_neck(model):
    parts = [(index, model.primitive(model.primitives[index])) for index in (0, 4, 5, 6)]
    positions = np.concatenate([part['POSITION'] for _, part in parts])
    offsets = np.cumsum([0, *[len(part['POSITION']) for _, part in parts]])
    faces = np.concatenate([part['triangles'] + start for (_, part), start in zip(parts, offsets)])
    unique, groups, _, edges, _ = weld(positions, faces)
    vertices = positions[unique].copy()
    x, y, z = vertices.T.copy()
    across = abs(x+.009)
    front = smoothstep((z+.040)/.072)
    rear = 1-smoothstep((z+.067)/.047)
    center = 1-smoothstep((across-.073)/.054)

    # Define the underside of the jaw, then give the throat and paired
    # sternocleidomastoid muscles enough shape to read in three-quarter views.
    submental = band(y, .604, .688, .038)*front*center*np.exp(-((x+.009)/.066)**2)
    vertices[:, 2] -= .007*submental
    throat = band(y, .555, .639, .031)*front*np.exp(-((x+.009)/.029)**2)
    vertices[:, 2] += .004*throat
    muscle_center = .039 + .39*np.clip(y-.600, -.042, .067)
    muscles = np.exp(-((across-muscle_center)/.014)**2)*front*band(y,.557,.687,.034)
    vertices[:, 2] += .0057*muscles

    # Round the transition from the lower skull into the exposed nape, and
    # carry the base of the neck down into the shoulders.
    nape = rear*center*band(y,.594,.768,.048)
    vertices[:, 2] += .012*nape*np.exp(-((y-.673)/.058)**2)
    taper = band(y,.583,.674,.035)*smoothstep((across-.030)/.066)
    vertices[:, 0] -= (x+.009)*.085*taper
    neck_base = band(y,.530,.597,.024)*(1-front)*center
    vertices[:, 2] -= .004*neck_base
    area = band(y,.524,.785,.038)*(1-smoothstep((across-.078)/.049))
    area *= 1-.86*smoothstep((y-.646)/.053)*smoothstep((z-.007)/.039)
    vertices = fair(vertices, edges, area*.88, 26)
    positions = vertices[groups]
    strength = area[groups, None]
    normals = dense_normals(positions, faces)
    for i, (_, part) in enumerate(parts):
        chunk = slice(offsets[i], offsets[i+1])
        part['POSITION'] = positions[chunk]
        mix = strength[chunk]
        part['NORMAL'] = norm(part['NORMAL']*(1-mix)+normals[chunk]*mix)
    return parts


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    args = parser.parse_args()
    model = Model(args.source)
    model.save(args.output, sculpt_neck(model))
