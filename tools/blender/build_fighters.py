# Science Showdown: builds the 22 realistic fighter models (game/models/<key>.glb) in Blender.
# Needs Blender 4.2+ with the MPFB 2 extension and the MakeHuman system asset pack (CC0) installed in MPFB.
# Run: blender --background --python tools/blender/build_fighters.py -- <outdir> [fighterKey ...]
# Then copy <outdir>/*.glb into game/models/.

# Builds realistic rigged fighters for Science Showdown with MPFB (MakeHuman CC0 assets) and exports one GLB per fighter.
# Run: blender --background --python build_fighters.py -- <outdir> [key ...]
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector
from bl_ext.user_default.mpfb.services.humanservice import HumanService

MPFB = os.path.join(os.environ['APPDATA'], 'Blender Foundation', 'Blender', '5.3', 'extensions', '.user', 'user_default', 'mpfb', 'data')
argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0]); ONLY = set(argv[1:])
TEX = os.path.join(OUT, '_tex'); os.makedirs(TEX, exist_ok=True)

def hx(v): return ((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255

# ---- per fighter: game spec (colours) + realism choices ----
# age in years; eth: race weights; out: outfit kind; hair: (asset, tweak)
F = {
 'jensen':   dict(g='m', age=62, eth='asian', sk=0xe0ac8c, hr=0x8c8c90, br=0x26242a, hair=('short02', ''), out='jacket', tc=0x121214, inn=0x1c1c1f, pa=0x17171b, shoe='shoes04', sh=0x0c0c0e, bu=1.0, sc=.97, eye='brown', leather=True),
 'tesla':    dict(g='m', age=40, eth='caucasian', sk=0xe2bc9c, hr=0x16110c, hair=('short04', ''), out='suit', tc=0x1c1c22, inn=0xf0f0f0, pa=0x1c1c22, shoe='shoes04', fa='mustache', bu=.9, sc=1.05, eye='grey'),
 'einstein': dict(g='m', age=70, eth='caucasian', sk=0xe8c0a0, hr=0xe8e8e8, hair=('afro01', 'wild'), out='sweater', tc=0x8a7a64, inn=0xf0f0f0, pa=0x5a5048, shoe='shoes01', fa='bushy', fc=0xdedede, bu=.95, sc=.96, eye='brown'),
 'newton':   dict(g='m', age=50, eth='caucasian', sk=0xefcfb4, hr=0xd8d4cc, hair=('long01', ''), out='robe', tc=0x4a1e1a, inn=0xf2f2f2, pa=0x2a1a14, shoe='shoes04', eye='brownlight'),
 'turing':   dict(g='m', age=40, eth='caucasian', sk=0xeac3a2, hr=0x2a1c14, hair=('short01', ''), out='suit', tc=0x6a5a48, inn=0xf0f0f0, pa=0x4a4038, shoe='shoes01', eye='brown'),
 'ada':      dict(g='f', age=30, eth='caucasian', sk=0xf0d0b8, hr=0x2a1810, hair=('bob01', ''), out='dress', tc=0x4a2a5a, inn=0x4a2a5a, pa=0x1a1018, shoe='shoes03', eye='grey'),
 'curie':    dict(g='f', age=45, eth='caucasian', sk=0xefd2bc, hr=0x6a5a48, hair=('ponytail01', ''), out='dress', tc=0x18181c, inn=0x18181c, pa=0x101014, shoe='shoes03', eye='grey'),
 'hawking':  dict(g='m', age=40, eth='caucasian', sk=0xeac6aa, hr=0x6a5040, hair=('short04', ''), out='suit', tc=0x2a2e3a, inn=0xa8c8e8, pa=0x2a2e3a, shoe='shoes04', gl='rect', bu=.85, eye='brownlight'),
 'elon':     dict(g='m', age=50, eth='caucasian', sk=0xe6b494, hr=0x3b2a20, hair=('short02', ''), out='tee', tc=0x16171a, inn=0x16171a, pa=0x232a3b, shoe='shoes05', sh=0x1a1a1c, fa='stubble', bu=1.1, sc=1.03, eye='bluegreen'),
 'davinci':  dict(g='m', age=62, eth='caucasian', sk=0xd8b090, hr=0x9a9088, hair=('long01', ''), out='robe', tc=0x7a2a20, inn=0xd8c8a8, pa=0x3a2a20, shoe='shoes01', fa='fullbeard', eye='brown'),
 'babbage':  dict(g='m', age=62, eth='caucasian', sk=0xefcdb4, hr=0xc8c0b8, hair=('short01', 'bald'), out='suit', tc=0x1a1a1a, inn=0xf0f0f0, pa=0x3a3a3a, shoe='shoes04', fa='sideburns', bu=1.05, eye='brownlight'),
 'hopper':   dict(g='f', age=70, eth='caucasian', sk=0xefd0bc, hr=0xc8c8c8, hair=('bob02', ''), out='uniform', tc=0x1a2440, inn=0xf0f0f0, pa=0x1a2440, shoe='shoes04', gl='round', eye='brownlight'),
 'jobs':     dict(g='m', age=50, eth='caucasian', sk=0xe0b896, hr=0x3a3028, hair=('short03', ''), out='turtleneck', tc=0x111111, inn=0x111111, pa=0x3a4a6a, shoe='shoes05', sh=0x9a9aa0, fa='stubble', gl='round', eye='brown'),
 'gates':    dict(g='m', age=62, eth='caucasian', sk=0xefcdb0, hr=0x8a7058, hair=('short04', ''), out='sweater', tc=0x3a4a6a, inn=0xf0f0f0, pa=0x4a4a50, shoe='shoes01', gl='rect', eye='lightblue'),
 'torvalds': dict(g='m', age=50, eth='caucasian', sk=0xefd0b8, hr=0xc8b090, hair=('short01', ''), out='tee', tc=0x2a3a5a, inn=0x2a3a5a, pa=0x3a3a40, shoe='shoes05', sh=0xd8d8d8, gl='rect', bu=1.05, eye='blue'),
 'bernerslee': dict(g='m', age=65, eth='caucasian', sk=0xefd0b8, hr=0xd8d0c0, hair=('short01', 'bald'), out='suit', tc=0x3a3a40, inn=0x8ab0d8, pa=0x3a3a40, shoe='shoes04', eye='blue'),
 'kjohnson': dict(g='f', age=50, eth='african', sk=0x7a4a30, hr=0x1a1410, hair=('afro01', 'short'), out='dress', tc=0x3a5a8a, inn=0x3a5a8a, pa=0x2a1a14, shoe='shoes03', gl='rect', eye='brown'),
 'edison':   dict(g='m', age=60, eth='caucasian', sk=0xefcdb4, hr=0xd8d8d8, hair=('short04', ''), out='suit', tc=0x2a2a2a, inn=0xf0f0f0, pa=0x2a2a2a, shoe='shoes04', bu=1.05, eye='grey'),
 'bell':     dict(g='m', age=60, eth='caucasian', sk=0xefcdb4, hr=0xe0e0e0, hair=('short03', ''), out='suit', tc=0x1e1e24, inn=0xf0f0f0, pa=0x1e1e24, shoe='shoes04', fa='fullbeard', fc=0xe8e8e8, bu=1.08, eye='brown'),
 'altman':   dict(g='m', age=38, eth='caucasian', sk=0xefcdb4, hr=0x6a5040, hair=('short01', ''), out='sweater', tc=0x5a5a5e, inn=0x3a3a3e, pa=0x2a3a5a, shoe='shoes05', sh=0xd8d8d8, sc=.95, eye='green'),
 'pichai':   dict(g='m', age=52, eth='southasian', sk=0xa87050, hr=0x2a2420, hair=('short03', ''), out='sweater', tc=0x2a3a4a, inn=0xd8e0f0, pa=0x3a3a40, shoe='shoes01', eye='brown'),
 'zuck':     dict(g='m', age=40, eth='caucasian', sk=0xf0d0b8, hr=0x4a3428, hair=('short01', ''), out='hoodie', tc=0x6a6a70, inn=0x2a2a2e, pa=0x2a3a5a, shoe='shoes05', sh=0xd8d8d8, eye='blue'),
}
OUTFIT = {  # outfit kind -> (MakeHuman garment, two-tone? , split top/bottom by waist?)
 'suit': ('male_elegantsuit01', True, True), 'jacket': ('male_casualsuit05', False, True), 'tee': ('male_casualsuit06', False, True),
 'sweater': ('male_casualsuit01', False, True), 'turtleneck': ('male_casualsuit01', False, True), 'hoodie': ('male_casualsuit01', False, True),
 'robe': ('male_elegantsuit01', True, False), 'dress': ('female_elegantsuit01', False, False), 'uniform': ('female_elegantsuit01', True, False),
}
RACE = {'asian': dict(asian=1, caucasian=0, african=0), 'caucasian': dict(asian=0, caucasian=1, african=0), 'african': dict(asian=0, caucasian=0, african=1),
        'southasian': dict(asian=.25, caucasian=.5, african=.25)}

def age_val(y): return .5 + (y - 25) / 65 * .5 if y >= 25 else .1875 + (y - 11) / 14 * .3125
def skin_asset(c):
    grp = 'young' if c['age'] < 35 else 'middleage' if c['age'] < 60 else 'old'
    eth = {'southasian': 'african'}.get(c['eth'], c['eth']); sex = 'female' if c['g'] == 'f' else 'male'
    return f'{grp}_{eth}_{sex}/{grp}_{eth}_{sex}.mhmat'

# ---------- image helpers (sRGB 0..1 arrays) ----------
def load_px(img, size):
    if img.size[0] != size: img.scale(size, size)
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(size, size, 4)
def save_img(name, px, alpha=False, q=88):
    h, w = px.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=alpha)
    im.pixels.foreach_set(np.clip(px, 0, 1).astype(np.float32).ravel())
    path = os.path.join(TEX, name + ('.png' if alpha else '.jpg'))
    im.filepath_raw = path; im.file_format = 'PNG' if alpha else 'JPEG'
    s = bpy.context.scene.render.image_settings; s.quality = q
    im.save(); im.source = 'FILE'; im.reload(); return im
def lum(px): return px[..., 0] * .2126 + px[..., 1] * .7152 + px[..., 2] * .0722
def tint(px, col, ref=None, gamma=1.0, mask=None):
    L = lum(px); m = mask if mask is not None else px[..., 3] > .5
    ref = ref or max(float(np.median(L[m])) if m.any() else .5, .05)
    k = np.clip((L / ref) ** gamma, 0, 2.2)[..., None]
    out = px.copy(); out[..., :3] = np.clip(np.array(col)[None, None, :] * k, 0, 1); return out
def two_tone(px, dark, light, split=.42):
    L = lum(px); m = px[..., 3] > .5
    d = L < split; md = max(float(np.median(L[m & d])) if (m & d).any() else .1, .03); ml = max(float(np.median(L[m & ~d])) if (m & ~d).any() else .8, .2)
    a = np.clip((L - split + .08) / .16, 0, 1)[..., None]
    od = np.array(dark)[None, None, :] * np.clip(L / md, 0, 2.2)[..., None]; ol = np.array(light)[None, None, :] * np.clip(L / ml, 0, 1.25)[..., None]
    out = px.copy(); out[..., :3] = np.clip(od * (1 - a) + ol * a, 0, 1); return out
def match_mean(px, col):  # skin: scale channels so the average skin colour matches the game's
    m = (px[..., 3] > .5) & (lum(px) > .12)
    mean = px[m][:, :3].mean(0); k = np.array(col) / np.maximum(mean, 1e-3)
    out = px.copy(); out[..., :3] = np.clip(px[..., :3] * k[None, None, :], 0, 1); return out

def load_px_arr(px, size):
    if px.shape[0] == size: return px
    f = px.shape[0] // size; return px.reshape(size, f, size, f, 4).mean((1, 3))
def tex_node(mat, img):
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and 'normal' not in n.image.name.lower() and '_ao' not in n.image.name.lower(): return n
def img_of(mat, kind):
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            nm = n.image.name.lower()
            if kind == 'normal' and 'normal' in nm: return n.image
            if kind == 'ao' and '_ao' in nm: return n.image
            if kind == 'diffuse' and 'normal' not in nm and '_ao' not in nm: return n.image
def new_mat(name, base_img, normal_img=None, rough=.6, alpha=False, metal=0.0, spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], o.inputs[0])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if 'Specular IOR Level' in b.inputs: b.inputs['Specular IOR Level'].default_value = spec
    if base_img is not None:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = base_img; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha: nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if normal_img is not None:
        normal_img.colorspace_settings.name = 'Non-Color'
        t2 = nt.nodes.new('ShaderNodeTexImage'); t2.image = normal_img; nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = .8
        nt.links.new(t2.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

def small_normal(key, img, size=1024):
    if img is None: return None
    px = load_px(img, size); return save_img(key, px, alpha=False, q=92)

# ---------- geometry helpers ----------
def world_verts(o):
    dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); me = ev.to_mesh()
    vs = [o.matrix_world @ v.co for v in me.vertices]; ev.to_mesh_clear(); return vs
def bone_head(arm, name): return arm.matrix_world @ arm.data.bones[name].head_local
def add_head_skin(o, arm, group='head'):
    vg = o.vertex_groups.new(name=group); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm; o.parent = arm

def raster(polys, S):
    """polys: list of UV polygons [(u,v),...] -> SxS float mask (row 0 = v 0, like Blender pixels)"""
    m = np.zeros((S, S), np.float32)
    for P in polys:
        P = [(u * S, v * S) for u, v in P]
        for i in range(1, len(P) - 1):
            (x0, y0), (x1, y1), (x2, y2) = P[0], P[i], P[i + 1]
            bx0, bx1 = int(max(0, min(x0, x1, x2))), int(min(S - 1, max(x0, x1, x2)) + 1); by0, by1 = int(max(0, min(y0, y1, y2))), int(min(S - 1, max(y0, y1, y2)) + 1)
            if bx1 <= bx0 or by1 <= by0: continue
            xs, ys = np.meshgrid(np.arange(bx0, bx1) + .5, np.arange(by0, by1) + .5)
            d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
            if abs(d) < 1e-9: continue
            l0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / d; l1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / d; l2 = 1 - l0 - l1
            inside = (l0 >= -.02) & (l1 >= -.02) & (l2 >= -.02)
            m[by0:by1, bx0:bx1] = np.maximum(m[by0:by1, bx0:bx1], inside)
    return m
def blur(m, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(m, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode='edge'), axis=ax)
        m = (np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
    return m

def beard_select(c, body):
    """faces of the body mesh that carry facial hair, by kind (positions relative to the nose tip)"""
    kind = c.get('fa')
    if not kind: return []
    me = body.data; hv = body.vertex_groups['head'].index
    hw = np.zeros(len(me.vertices), np.float32)
    for v in me.vertices:
        for g in v.groups:
            if g.group == hv: hw[v.index] = g.weight
    co = np.array([v.co[:] for v in me.vertices])
    mid = (hw > .6) & (np.abs(co[:, 0]) < .006)
    nose = co[mid][np.argmin(co[mid][:, 1])]
    out = []
    for p in me.polygons:
        if hw[list(p.vertices)].min() < .45: continue
        cx, cy, cz = p.center; dz = cz - nose[2]; dy = cy - nose[1]; ax = abs(cx)
        lips = ax < .027 and -.045 < dz < -.017
        if kind in ('fullbeard', 'stubble'):
            ok = (dz < -.012 and dz > -.125 and not lips and dy < .075) or (ax > .052 and -.05 < dz < .02 and .03 < dy < .085)
        elif kind in ('mustache', 'bushy'):
            ok = ax < (.034 if kind == 'mustache' else .04) and -.027 < dz < -.009 and dy < .03
        elif kind == 'sideburns':
            ok = ax > .055 and -.05 < dz < .03 and .045 < dy < .09
        else: ok = False
        if ok: out.append(p)
    return out

def paint_beard(c, body, polys, px):
    """darken/colour the skin texture where the facial hair grows (stubble looks right as paint alone)"""
    if not polys: return px
    S = px.shape[0]; uv = body.data.uv_layers.active.data; lp = body.data.loops
    m = raster([[tuple(uv[li].uv) for li in p.loop_indices] for p in polys], S)
    m = np.clip(blur(m, max(2, S // 300)) * 1.6, 0, 1)
    rng = np.random.default_rng(3); n = rng.random((S, S)).astype(np.float32); n = (n + np.roll(n, 1, 0) + np.roll(n, 2, 0)) / 3
    dens = {'stubble': .5, 'fullbeard': .92, 'bushy': .85, 'mustache': .85, 'sideburns': .8}[c['fa']]
    a = (m * dens * (.55 + .45 * n))[..., None]
    col = np.array(hx(c.get('fc', c['hr'])))[None, None, :] * (.6 + .5 * n[..., None])
    if c['fa'] == 'stubble': col = px[..., :3] * .45 + np.array(hx(c['hr']))[None, None, :] * .25
    out = px.copy(); out[..., :3] = px[..., :3] * (1 - a) + col * a; return out

def facial_hair_shell(c, body, arm, polys):
    """a thin strand layer over thick facial hair (full beards, big moustaches)"""
    kind = c.get('fa')
    if kind not in ('bushy', 'mustache') or not polys: return None  # full beards are painted: a shell read as a floating cage
    thick = {'bushy': .0038, 'mustache': .003}[kind]
    me0 = body.data; vmap = {}; verts = []; faces = []
    for p in polys:
        f = []
        for vi in p.vertices:
            if vi not in vmap:
                v = me0.vertices[vi]; vmap[vi] = len(verts); verts.append(v.co + v.normal * thick)
            f.append(vmap[vi])
        faces.append(f)
    me = bpy.data.meshes.new(c['key'] + '.beard'); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = bpy.data.objects.new(c['key'] + '.beard', me); bpy.context.collection.objects.link(o)
    for g in body.vertex_groups: o.vertex_groups.new(name=g.name)
    for vi, ni in vmap.items():
        for g in me0.vertices[vi].groups:
            if g.weight > .01: o.vertex_groups[g.group].add([ni], g.weight, 'REPLACE')
    md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm; o.parent = arm
    me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; me.uv_layers[0].data[li].uv = (v.x * 26 + .5, v.z * 7)
    # strands: fine fuzzy noise stretched downwards (reads as hair at fight distance, no hard bars)
    rng = np.random.default_rng(len(c['key']) * 7); S = 256
    n = rng.random((S, S)).astype(np.float32)
    for _ in range(3): n = (n + np.roll(n, 1, 0) + np.roll(n, -1, 0) + np.roll(n, 2, 0)) / 4  # streak along v
    n = (n - n.min()) / (n.max() - n.min() + 1e-6)
    alpha = np.clip((n - .38) * 3.2, 0, 1)
    px = np.zeros((S, S, 4), np.float32); px[..., :3] = np.array(hx(c.get('fc', c['hr'])))[None, None, :] * (.6 + .55 * n[..., None]); px[..., 3] = alpha
    img = save_img(c['key'] + '_beard', px, alpha=True)
    o.data.materials.append(new_mat(c['key'] + '.beard', img, rough=.8, alpha=True))
    return o

def glasses(c, arm, eyes):
    kind = c.get('gl')
    if not kind: return None
    L = max(eyes, key=lambda v: v.x); R = min(eyes, key=lambda v: v.x); y = min(L.y, R.y) - .016; z = (L.z + R.z) / 2
    parts = []
    for cx in (L.x, R.x):
        if kind == 'round':
            bpy.ops.mesh.primitive_torus_add(major_radius=.0215, minor_radius=.0016, major_segments=28, minor_segments=6, location=(cx, y, z), rotation=(math.pi / 2, 0, 0))
        else:
            bpy.ops.mesh.primitive_torus_add(major_radius=.024, minor_radius=.0022, major_segments=4, minor_segments=6, location=(cx, y, z), rotation=(math.pi / 2, math.pi / 4, 0))
            o = bpy.context.active_object; o.scale = (1.15, 1, .72) if True else o.scale
        parts.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_cylinder_add(radius=.0015, depth=abs(L.x - R.x) - .042, location=(0, y, z + .004), rotation=(0, math.pi / 2, 0)); parts.append(bpy.context.active_object)
    for cx, sgn in ((L.x, 1), (R.x, -1)):
        x = cx + sgn * .026
        bpy.ops.mesh.primitive_cylinder_add(radius=.0013, depth=.095, location=(x + sgn * .004, y + .047, z + .004), rotation=(math.pi / 2, 0, 0)); parts.append(bpy.context.active_object)
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); bpy.ops.object.join()
    g = bpy.context.active_object; g.name = c['key'] + '.glasses'
    g.data.materials.append(new_mat(c['key'] + '.glasses', None, rough=.3, metal=.6 if kind == 'round' else 0, spec=.6))
    g.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.08, .07, .065, 1) if kind == 'rect' else (.45, .42, .38, 1)
    bpy.ops.object.select_all(action='DESELECT')
    add_head_skin(g, arm); return g

# ---------- build one fighter ----------
def build(key, c):
    c['key'] = key
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures):
        for d in list(coll):
            if d.users == 0: coll.remove(d)
    garment, toned, split = OUTFIT[c['out']]
    info = HumanService._create_default_human_info_dict()
    bu = c.get('bu', 1.0)
    info['phenotype'].update(dict(gender=0.0 if c['g'] == 'f' else 1.0, age=age_val(c['age']), muscle=.62 if c['g'] == 'm' else .55,
                                  weight=min(.85, max(.3, .5 + (bu - 1) * 1.6)), height=min(.9, max(.1, .5 + (c.get('sc', 1) - 1) * 3)), proportions=.6))
    info['phenotype']['race'] = RACE[c['eth']]
    hair_asset = c['hair'][0]
    info.update(dict(rig='game_engine', eyes='high-poly/high-poly.mhclo', eyebrows=('eyebrow010' if c['g'] == 'f' else 'eyebrow001') + '/' + ('eyebrow010' if c['g'] == 'f' else 'eyebrow001') + '.mhclo',
                     eyelashes=('eyelashes02' if c['g'] == 'f' else 'eyelashes01') + '/' + ('eyelashes02' if c['g'] == 'f' else 'eyelashes01') + '.mhclo', hair=f'{hair_asset}/{hair_asset}.mhclo',
                     clothes=[f'{garment}/{garment}.mhclo', f"{c['shoe']}/{c['shoe']}.mhclo"], skin_mhmat=skin_asset(c), skin_material_type='MAKESKIN', name=key))
    st = HumanService.get_default_deserialization_settings(); st['subdiv_levels'] = 0
    body = HumanService.deserialize_from_dict(info, st)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm or (o.type == 'MESH' and o is body)]
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    eyes_o = next(o for o in meshes if 'high-poly' in o.name)
    ev = world_verts(eyes_o); eyes = [sum((v for v in ev if v.x > 0), Vector()) / max(1, sum(1 for v in ev if v.x > 0)), sum((v for v in ev if v.x <= 0), Vector()) / max(1, sum(1 for v in ev if v.x <= 0))]
    waist = bone_head(arm, 'pelvis').z + .1
    bpolys = beard_select(c, body)
    for o in meshes:
        if not o.material_slots or not o.material_slots[0].material: continue
        src = o.material_slots[0].material; nm = o.name.split('.', 1)[1] if '.' in o.name else o.name
        dif = img_of(src, 'diffuse'); nrm = img_of(src, 'normal'); ao = img_of(src, 'ao')
        if o is body:
            px = match_mean(load_px(dif, 2048), hx(c['sk']))
            px = paint_beard(c, body, bpolys, px)
            m = new_mat(key + '.skin', save_img(key + '_skin', px, q=90), rough=.52, spec=.45)
        elif nm.startswith('high-poly'):
            ip = bpy.data.images.load(os.path.join(MPFB, 'eyes', 'materials', c['eye'] + '_eye.png'))
            m = new_mat(key + '.eyes', save_img(key + '_eyes', load_px(ip, 512)), rough=.08, spec=.8)
        elif nm.startswith('eyebrow') or nm.startswith('eyelash'):
            colb = hx(c.get('br', c['hr'])) if nm.startswith('eyebrow') else (.04, .03, .03)
            if nm.startswith('eyebrow') and c['age'] >= 58 and sum(hx(c['hr'])) > 1.8: colb = tuple(x * .8 for x in hx(c['hr']))
            px = tint(load_px(dif, 256), colb, ref=.35)
            m = new_mat(key + '.' + nm.split('0')[0], save_img(key + '_' + nm, px, alpha=True), rough=.8, alpha=True)
        elif nm == hair_asset:
            px = tint(load_px(dif, 1024), hx(c['hr']), gamma=.9)
            m = new_mat(key + '.hair', save_img(key + '_hair', px, alpha=True), None, rough=.62, alpha=True, spec=.5)
            tweak = c['hair'][1]
            if tweak == 'bald': bald_cut(o, eyes)
            hc = (eyes[0] + eyes[1]) / 2 + Vector((0, .045, .01))
            if tweak == 'wild': scale_about(o, hc, (1.14, 1.12, 1.1))
            if tweak == 'short': scale_about(o, hc, (.94, .94, .9))
        elif nm == garment:
            S = 1024; base = load_px(dif, S)
            if ao is not None: aa = load_px(ao, S); base[..., :3] *= (lum(aa)[..., None] ** .6)
            tc, inn, pa = hx(c['tc']), hx(c['inn']), hx(c['pa'])
            if garment.startswith('female'):  # pinstripe blouse: flatten the stripes to a subtle weave
                L = lum(base)[..., None]; sm = base.copy(); sm[..., :3] = blur(L[..., 0], 10)[..., None]; base[..., :3] = base[..., :3] * .15 + sm[..., :3] * .85
            out = two_tone(base, tc, inn) if toned else tint(base, tc)
            if split:
                mw = o.matrix_world; uv = o.data.uv_layers.active.data
                low = [[tuple(uv[li].uv) for li in p.loop_indices] for p in o.data.polygons if (mw @ p.center).z <= waist]
                lm = np.clip(blur(raster(low, S), 1), 0, 1)[..., None]
                bot = tint(base, pa, mask=(lm[..., 0] > .5) & (base[..., 3] > .5))
                out[..., :3] = out[..., :3] * (1 - lm) + bot[..., :3] * lm
            rough = .4 if c.get('leather') else .8
            m = new_mat(key + '.outfit', save_img(key + '_outfit', out, q=88), small_normal(key + '_outfitN', nrm, 1024), rough=rough, spec=.7 if c.get('leather') else .4)
        elif nm == c['shoe']:
            px = load_px(dif, 1024)
            if c.get('sh') is not None: px = tint(px, hx(c['sh']), gamma=1.0)
            m = new_mat(key + '.shoes', save_img(key + '_shoes', load_px_arr(px, 512)), None, rough=.45, spec=.6)
        else:
            continue
        o.data.materials.clear(); o.data.materials.append(m)
    extra = [x for x in (facial_hair_shell(c, body, arm, bpolys), glasses(c, arm, eyes)) if x]
    make_fists(arm)
    # export
    bpy.ops.object.select_all(action='DESELECT')
    keep = [arm] + [o for o in bpy.data.objects if o.type == 'MESH']
    for o in keep: o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(OUT, key + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_animations=False, export_skins=True,
                              export_morph=False, export_image_format='AUTO', export_yup=True, export_extras=False, export_cameras=False, export_lights=False)
    tris = 0; dg = bpy.context.evaluated_depsgraph_get()
    for o in bpy.data.objects:
        if o.type == 'MESH': e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); tris += len(me.loop_triangles); e.to_mesh_clear()
    print(f'BUILT {key} tris={tris} size={os.path.getsize(path) / 1e6:.1f}MB extras={[x.name for x in extra]}', flush=True)

def make_fists(arm):
    """curl the fingers into fists and make that the rest pose (the game animates arms and hands, never fingers)"""
    A = {'01': 75, '02': 95, '03': 65}; T = {'01': 15, '02': 35, '03': 40}
    for pb in arm.pose.bones:
        n = pb.name; seg = n.split('_')[1] if '_' in n else ''
        if n.split('_')[0] in ('index', 'middle', 'ring', 'pinky') and seg in A: pb.rotation_mode = 'XYZ'; pb.rotation_euler = (math.radians(A[seg]), 0, 0)
        elif n.startswith('thumb') and seg in T: pb.rotation_mode = 'XYZ'; pb.rotation_euler = (math.radians(T[seg]), 0, 0)
    bpy.context.view_layer.update()
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        md = next((m for m in o.modifiers if m.type == 'ARMATURE'), None)
        if md is None: continue
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        while o.modifiers[0] != md: bpy.ops.object.modifier_move_up(modifier=md.name)
        bpy.ops.object.modifier_apply(modifier=md.name)
        nm = o.modifiers.new('Armature', 'ARMATURE'); nm.object = arm
        while o.modifiers[0] != nm: bpy.ops.object.modifier_move_up(modifier=nm.name)
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')

def scale_about(o, c, s):
    mw = o.matrix_world; inv = mw.inverted()
    for v in o.data.vertices:
        w = mw @ v.co; d = w - c; v.co = inv @ (c + Vector((d.x * s[0], d.y * s[1], d.z * s[2])))

def bald_cut(o, eyes):
    # keep a fringe of hair around the back and sides: delete faces over the crown and the front
    ez = (eyes[0].z + eyes[1].z) / 2; ey = (eyes[0].y + eyes[1].y) / 2
    bm = bmesh.new(); bm.from_mesh(o.data); mw = o.matrix_world
    dead = [f for f in bm.faces if (mw @ f.calc_center_median()).z > ez + .075 or ((mw @ f.calc_center_median()).y < ey + .06 and (mw @ f.calc_center_median()).z > ez + .03)]
    bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free()

for key, c in F.items():
    if ONLY and key not in ONLY: continue
    try: build(key, dict(c))
    except Exception as e:
        import traceback; traceback.print_exc(); print('FAILED', key, e, flush=True)
