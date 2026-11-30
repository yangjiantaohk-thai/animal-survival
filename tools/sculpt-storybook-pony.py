"""Rebuild public/models/horse.glb with Blender 4.3 from the game's CC0 whitehorse.glb.

Run from the repository root:
    blender --background --python-exit-code 1 --python tools/sculpt-storybook-pony.py

All sculpt measurements use the source rig's rest coordinates in Blender
(X across the pony, negative Y toward the nose, Z above the hooves).
"""
from math import cos, pi, sin
from pathlib import Path
from struct import pack, unpack_from
import json

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MODELS = Path(__file__).resolve().parents[1] / "public" / "models"
BASE = MODELS / "whitehorse.glb"
OUTPUT = MODELS / "horse.glb"


def smooth(low, high, value):
    t = max(0, min(1, (value-low)/(high-low)))
    return t*t*(3-2*t)


def rgb(hex_color):
    srgb = [(hex_color >> shift & 255)/255 for shift in (16, 8, 0)]
    return Vector([c/12.92 if c < 0.04045 else ((c+0.055)/1.055)**2.4 for c in srgb])


def sculpt(point):
    x, y, z = point
    head = smooth(2.1, 2.76, -y) * smooth(3.18, 3.85, z)
    nose = smooth(2.92, 3.45, -y)
    chest = smooth(1.0, 2.60, z) * (1-smooth(1.25, 2.3, abs(y)))
    fetlock = 1-smooth(0.18, 0.78, z)
    hoof_x = 0.419 if x > 0 else -0.419
    hoof_y = 1.68 if y > 0 else -1.48
    return Vector((
        x * (1 + 0.32*head + 0.08*chest + 0.32*nose) + (x-hoof_x)*0.28*fetlock,
        y + 0.18*nose - 0.07*head + (y-hoof_y)*0.12*fetlock,
        z + 0.18*head*(z-3.58) + 0.16*nose*(z-3.50),
    ))


def coat(point, material):
    x, y, z = point
    if material == 'Hooves':
        return rgb(0x644339).lerp(rgb(0x362923), smooth(0.01, 0.24, z))
    belly = smooth(1.78, 2.08, z) * (1-smooth(2.30, 2.53, z))
    belly *= 1-smooth(0.73, 1.51, abs(y))
    paint = rgb(0xBA572A).lerp(rgb(0xE1A477), 0.78*belly)
    sunlight = smooth(2.8, 4.1, z + 0.12*cos(4*y))
    paint = paint.lerp(rgb(0xDD813A), sunlight * 0.64)
    if material == 'Main_Light' and z > 4.45:
        paint = paint.lerp(rgb(0xC36D53), 0.6)
    socks = 1-smooth(0.50, 0.68, z + 0.04*sin(23*y+11*x))
    paint = paint.lerp(rgb(0xF9DEA9), socks)
    nose = smooth(2.98, 3.20, -y) * (1-smooth(3.69, 3.97, z))
    paint = paint.lerp(rgb(0xF1B48B), nose)
    stripe = (1-smooth(0.031, 0.11, abs(x + 0.016*sin(z*10)))) * smooth(3.81, 3.99, z)
    stripe *= (1-smooth(4.34, 4.55, z)) * smooth(2.78, 3.08, -y)
    paint = paint.lerp(rgb(0xFCE1B6), stripe)
    brush = sin(143*x+41*y+221*z)*cos(89*y-16*z) + 0.6*sin(29*z+32*y)
    return paint * (1 + 0.024*brush)


def along_skin(names, distance):
    index = min(len(names)-2, int(distance))
    blend = distance-index
    return {names[index]: 1-blend, names[index+1]: blend}


class Mesh:
    def __init__(self):
        self.vertices = []
        self.triangles = []

    def vertex(self, point, normal, color, weights):
        self.vertices.append((Vector(point), Vector(normal).normalized(), color, weights))
        return len(self.vertices)-1

    def grid(self, start, rings, sides):
        for row in range(rings-1):
            for side in range(sides):
                a = start + row*sides+side
                b = start + row*sides+(side+1)%sides
                self.triangles.extend((a, b, b+sides, a, b+sides, a+sides))

    def ellipsoid(self, center, normal, radii, color, weights, sides=20, rings=11):
        """The face is oriented with its first axis up-relative right."""
        normal = Vector(normal).normalized()
        right = Vector((0, 0, 1)).cross(normal).normalized()
        up = normal.cross(right)
        start = len(self.vertices)
        for i in range(rings):
            latitude = pi*(i/(rings-1)-0.5)
            for j in range(sides):
                a = 2*pi*j/sides
                unit = Vector((cos(a)*cos(latitude), sin(a)*cos(latitude), sin(latitude)))
                delta = unit.x*radii[0]*right + unit.y*radii[1]*up + unit.z*radii[2]*normal
                outward = unit.x/radii[0]*right + unit.y/radii[1]*up + unit.z/radii[2]*normal
                self.vertex(center+delta, outward, rgb(color), weights)
        self.grid(start, rings, sides)

    def lock(self, knots, light, dark, weight_at, depth=0.51, sides=10):
        """Sweep a tapered, slightly ridged lock through its control points."""
        points = [Vector(k[:3]) for k in knots]
        widths = [k[3] for k in knots]
        start = len(self.vertices)
        intervals = (len(knots)-1)*5
        for i in range(intervals+1):
            t = i/5
            j = min(int(t), len(knots)-2)
            u = t-j
            a, b, c, d = points[max(0, j-1)], points[j], points[j+1], points[min(j+2, len(knots)-1)]
            p = 0.5*(2*b + (c-a)*u + (2*a-5*b+4*c-d)*u*u + (3*(b-c)+d-a)*u**3)
            tangent = ((c-a) + 2*(2*a-5*b+4*c-d)*u + 3*(3*(b-c)+d-a)*u*u).normalized()
            side = tangent.cross(Vector((1, 0, 0))).normalized()
            outer = side.cross(tangent).normalized()
            width = widths[j]*(1-u) + widths[j+1]*u
            for k in range(sides):
                angle = 2*pi*k/sides
                ridges = 1 + 0.07*cos(angle*3 + t)
                delta = width*ridges*(side*sin(angle) + outer*cos(angle)*depth)
                normal = side*sin(angle) + outer*cos(angle)/depth
                color = rgb(dark).lerp(rgb(light), (0.52 + 0.33*cos(angle+0.55) + 0.10*cos(angle*3+t)))
                self.vertex(p+delta, normal, color, weight_at(t/(len(knots)-1)))
        self.grid(start, intervals+1, sides)


def base_mesh(out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(BASE))
    body = bpy.data.objects['Horse']
    body.modifiers.clear()
    shares = bmesh.new()
    shares.from_mesh(body.data)
    hair = [face for face in shares.faces if body.data.materials[face.material_index].name == 'Hair']
    bmesh.ops.delete(shares, geom=hair, context='FACES')
    bmesh.ops.remove_doubles(shares, verts=list(shares.verts), dist=0.000001)
    bmesh.ops.recalc_face_normals(shares, faces=list(shares.faces))
    shares.to_mesh(body.data)
    shares.free()
    modifier = body.modifiers.new('Smooth the skinned contour', 'SUBSURF')
    modifier.levels = 1
    evaluated = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
    surface = evaluated.to_mesh()
    surface.calc_loop_triangles()

    points = [sculpt(body.matrix_world @ v.co) for v in surface.vertices]
    # Compute smooth normals after sculpting, across the coat's paint boundaries.
    normals = [Vector((0, 0, 0)) for _ in points]
    for tri in surface.loop_triangles:
        a, b, c = tri.vertices
        normal = (points[b]-points[a]).cross(points[c]-points[a])
        for index in tri.vertices:
            normals[index] += normal

    split = {}
    for tri in surface.loop_triangles:
        material = body.data.materials[tri.material_index].name
        paint = material if material in ('Hooves', 'Main_Light') else 'Coat'
        for index in tri.vertices:
            key = (index, paint)
            if key not in split:
                weights = {body.vertex_groups[g.group].name: g.weight for g in surface.vertices[index].groups}
                split[key] = out.vertex(points[index], normals[index], coat(points[index], paint), weights)
            out.triangles.append(split[key])

    tree = BVHTree.FromPolygons(points, [tuple(t.vertices) for t in surface.loop_triangles], all_triangles=True)
    evaluated.to_mesh_clear()
    return tree


def face(out, tree):
    head = {'Head': 1}
    for side in (-1, 1):
        look = Vector((0.87*side, -0.50, 0))
        eye = tree.ray_cast(Vector((side*1.8, -3.93, 4.24)), -look)[0]
        if eye is None:
            raise ValueError('Eye projection missed the cheek')
        right = Vector((0, 0, 1)).cross(look)
        out.ellipsoid(eye+look*0.018, look, (0.218, 0.252, 0.098), 0x643019, head)
        out.ellipsoid(eye+look*0.056, look, (0.184, 0.213, 0.080), 0xFFF0D4, head)
        pupil = eye+look*0.115 + right*(-side*0.031)
        out.ellipsoid(pupil, look, (0.124, 0.161, 0.044), 0x82421B, head)
        out.ellipsoid(pupil+look*0.028, look, (0.084, 0.121, 0.030), 0x211521, head)
        out.ellipsoid(pupil+look*0.055+Vector((0, 0, 0.052))-right*0.028,
                      look, (0.037, 0.044, 0.015), 0xFFFAEC, head, 12, 7)
        out.ellipsoid(pupil+look*0.054-Vector((0, 0, 0.040))+right*0.044,
                      look, (0.015, 0.019, 0.011), 0xFFD69E, head, 10, 7)

        cheek = tree.ray_cast(Vector((side*1.6, -3.47, 3.98)), Vector((-side, 0, 0)))[0]
        if cheek is not None:
            out.ellipsoid(cheek-look*0.029, look, (0.158, 0.088, 0.038), 0xDC8450, head, 14, 8)
        brow = []
        for offset, z, width in ((-0.16, 0.24, 0.009), (-0.06, 0.31, 0.039),
                                  (0.07, 0.30, 0.042), (0.19, 0.23, 0.006)):
            p = eye + side*offset*right + Vector((0, 0, z))
            surface = tree.ray_cast(p+look, -look)[0]
            if surface is not None:
                brow.append((*tuple(surface+look*0.023), width))
        if len(brow) >= 3:
            out.lock(brow, 0x773B22, 0x4A251B, lambda t: head, depth=0.75)

        # Project the nostrils and smile onto the same surface as the muzzle.
        muzzle_normal = Vector((0.62*side, -0.78, 0))
        nostril = tree.ray_cast(Vector((side*0.48, -3.62, 3.68)), -muzzle_normal)[0]
        if nostril is not None:
            out.ellipsoid(nostril, muzzle_normal, (0.055, 0.031, 0.019), 0x743B35, head, 14, 8)
        smile = []
        for y, z, width in ((-3.22, 3.49, 0.008), (-3.13, 3.46, 0.019),
                            (-3.00, 3.48, 0.018), (-2.91, 3.53, 0.006)):
            p = tree.ray_cast(Vector((side*0.8, y, z)), Vector((-side, 0, 0)))[0]
            if p is not None:
                smile.append((*tuple(p+Vector((side*0.009, 0, 0))), width))
        if len(smile) >= 3:
            out.lock(smile, 0x9E5444, 0x6C332B, lambda t: head, depth=0.60)


def hair(out):
    head = {'Head': 1}
    crest_joints = ['Head', 'Neck3', 'Neck2', 'Neck1', 'Torso3']
    out.lock([
        (0,-2.63,4.61,0.15), (0,-2.43,4.60,0.24), (0,-2.15,4.42,0.24),
        (0,-1.86,4.15,0.20), (0,-1.56,3.87,0.15), (0,-1.12,3.59,0.002),
    ], 0x9C5528, 0x4A281B, lambda t: along_skin(crest_joints, t*4), depth=0.94)

    # Overlapping forelock swirls are fixed to the head, free of the ear joints.
    for knots in [
        [(-0.19,-2.57,4.71,0.08), (-0.07,-2.83,4.72,0.17), (0.12,-3.03,4.59,0.13), (0.23,-3.12,4.48,0.002)],
        [(-0.24,-2.60,4.61,0.10), (-0.20,-2.94,4.61,0.14), (-0.04,-3.13,4.51,0.12), (0.10,-3.14,4.40,0.002)],
        [(0.10,-2.56,4.70,0.10), (0.24,-2.74,4.70,0.14), (0.34,-2.92,4.64,0.08), (0.43,-2.94,4.65,0.002)],
        [(-0.05,-2.54,4.71,0.12), (0.11,-2.71,4.83,0.14), (0.27,-2.92,4.76,0.08), (0.31,-3.04,4.67,0.002)],
    ]:
        out.lock(knots, 0xAC602D, 0x59301D, lambda t: head, depth=0.92)

    for side in (-1, 1):
        for i, (y, z, bone) in enumerate([(-2.47,4.55,'Head'), (-2.23,4.38,'Neck3'),
                                          (-2.01,4.18,'Neck2'), (-1.77,3.95,'Neck1'),
                                          (-1.47,3.71,'Torso3')]):
            outer = 0.57 + sin(i*0.61)*0.11
            out.lock([
                (side*0.02,y,z,0.10), (side*0.29,y+0.11,z+0.09,0.18),
                (side*outer,y+0.25,z-0.10,0.21), (side*(outer+0.13),y+0.47,z-0.25,0.12),
                (side*(outer+0.16),y+0.63,z-0.17,0.002),
            ], 0xB16936 if i%2 == 0 else 0x995227, 0x542D1C, lambda t: {bone: 1}, depth=0.78)

    tail_joints = [f'Tail{i}' for i in range(1, 8)]
    for side in (-1, 0, 1):
        out.lock([
            (0,1.41,3.16,0.13), (side*0.09,1.77,3.32,0.19), (side*0.16,2.09,3.14,0.21),
            (side*0.22,2.27,2.74,0.24), (side*0.20,2.33,2.26,0.20),
            (side*0.27,2.46,1.91+0.11*side,0.13), (side*0.30,2.60,1.69+0.18*side,0.002),
        ], 0xB66B33 if side else 0x9F542A, 0x552C1B,
            lambda t: along_skin(tail_joints, t*6), depth=0.85)


def write_asset(mesh, coat_vertices):
    original = BASE.read_bytes()
    json_length = unpack_from('<I', original, 12)[0]
    asset = json.loads(original[20:20+json_length])
    source_bin = original[28+json_length:]
    source_views = asset['bufferViews']
    source_accessors = asset['accessors']
    asset['bufferViews'] = []
    asset['accessors'] = []
    binary = bytearray()

    def append_view(data, options):
        index = len(asset['bufferViews'])
        pad = (-len(binary)) % 4
        binary.extend(bytes(pad))
        asset['bufferViews'].append({**options, 'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
        binary.extend(data)
        return index

    transferred_views = {}
    transferred_accessors = {}

    def keep_accessor(index):
        if index not in transferred_accessors:
            accessor = source_accessors[index].copy()
            old_view = accessor['bufferView']
            if old_view not in transferred_views:
                view = source_views[old_view]
                start = view.get('byteOffset', 0)
                transferred_views[old_view] = append_view(source_bin[start:start+view['byteLength']], view)
            accessor['bufferView'] = transferred_views[old_view]
            transferred_accessors[index] = len(asset['accessors'])
            asset['accessors'].append(accessor)
        return transferred_accessors[index]

    asset['animations'] = [a for a in asset['animations'] if '|' not in a['name']]
    for animation in asset['animations']:
        for sampler in animation['samplers']:
            sampler['input'] = keep_accessor(sampler['input'])
            sampler['output'] = keep_accessor(sampler['output'])
    skin = asset['skins'][0]
    skin['inverseBindMatrices'] = keep_accessor(skin['inverseBindMatrices'])
    joint_index = {asset['nodes'][node]['name']: i for i, node in enumerate(skin['joints'])}

    def accessor(rows, format_code, component, target, normalized=False, bounds=False):
        count = len(rows[0])
        data = b''.join(pack('<' + format_code*count, *row) for row in rows)
        view = append_view(data, {'target': target})
        desc = {'bufferView': view, 'count': len(rows), 'componentType': component,
                'type': 'SCALAR' if count == 1 else f'VEC{count}'}
        if normalized:
            desc['normalized'] = True
        if bounds:
            desc['min'] = [min(col) for col in zip(*rows)]
            desc['max'] = [max(col) for col in zip(*rows)]
        asset['accessors'].append(desc)
        return len(asset['accessors'])-1

    positions, normals, colors, joints, weights = [], [], [], [], []
    for position, normal, color, influences in mesh.vertices:
        positions.append(tuple(position/100))
        normals.append(tuple(normal))
        colors.append(tuple(round(255*max(0, min(1, value))) for value in color))
        primary = sorted(influences.items(), key=lambda pair: -pair[1])[:4]
        total = sum(weight for _, weight in primary)
        if not total:
            raise ValueError(f'Missing bone weights at {position}')
        joints.append(tuple(joint_index[name] for name, _ in primary) + (0,)*(4-len(primary)))
        quantized = [round(65535*weight/total) for _, weight in primary]
        quantized[0] += 65535-sum(quantized)
        weights.append(tuple(quantized) + (0,)*(4-len(primary)))

    assert len(positions) < 65536
    asset['meshes'][0]['primitives'] = [{
        'attributes': {
            'POSITION': accessor(positions, 'f', 5126, 34962, bounds=True),
            'NORMAL': accessor(normals, 'f', 5126, 34962),
            'COLOR_0': accessor(colors, 'B', 5121, 34962, normalized=True),
            'JOINTS_0': accessor(joints, 'B', 5121, 34962),
            'WEIGHTS_0': accessor(weights, 'H', 5123, 34962, normalized=True),
        },
        'indices': accessor([(i,) for i in mesh.triangles], 'H', 5123, 34963),
        'material': 0,
    }]
    asset['materials'] = [{
        'name': 'Painted chestnut',
        'pbrMetallicRoughness': {'roughnessFactor': 0.73, 'metallicFactor': 0},
    }]
    horse_node = next(node for node in asset['nodes'] if node.get('mesh') == 0)
    horse_node.setdefault('extras', {})['coatVertices'] = coat_vertices
    asset['asset']['generator'] = 'Animal for Survival pony sculpt'
    asset['buffers'] = [{'byteLength': len(binary)}]

    metadata = json.dumps(asset, separators=(',', ':')).encode()
    metadata += b' '*((-len(metadata)) % 4)
    binary.extend(bytes((-len(binary)) % 4))
    glb = pack('<4sII', b'glTF', 2, 28+len(metadata)+len(binary))
    glb += pack('<I4s', len(metadata), b'JSON') + metadata
    glb += pack('<I4s', len(binary), b'BIN\0') + binary
    OUTPUT.write_bytes(glb)
    print(f'{OUTPUT.name}: {len(positions):,} vertices, {len(mesh.triangles)//3:,} triangles, {len(glb):,} bytes')


if __name__ == '__main__':
    mesh = Mesh()
    surface = base_mesh(mesh)
    coat_vertices = len(mesh.vertices)
    face(mesh, surface)
    hair(mesh)
    write_asset(mesh, coat_vertices)
