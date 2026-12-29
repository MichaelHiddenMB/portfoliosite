"""Builds the clay desk scene.

  blender -b -P blender/build_desk.py    build, save desk.blend, export desk.glb
  (blender/render.py renders preview images)

Units are meters, Z up, the sitter is on the -Y side. Colors are in PALETTE.
NOTE: re-running overwrites desk.blend, so save hand edits under another name.
"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND = os.path.join(ROOT, "blender", "desk.blend")
GLB = os.path.join(ROOT, "assets", "models", "desk.glb")
random.seed(7)
rng = np.random.default_rng(7)

PALETTE = {  # sRGB hex, roughness
    "white":    ("FAF1E0", .58),
    "green":    ("2A4F3E", .66),
    "carpet":   ("74A56C", .78),
    "charcoal": ("3E4247", .55),
    "navy":     ("234474", .55),
    "blue":     ("2F86C1", .55),
    "sky":      ("7CC4DE", .60),
    "paper":    ("FBF6EA", .75),
    "grey":     ("AEB4B2", .55),
    "orange":   ("E5863A", .60),
    "yellow":   ("F0C24B", .60),
    "red":      ("D2574A", .60),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection

# ------------------------------------------------------------------ textures
TEX = 1024

def clay_height():
    """Seamlessly tiling clay surface: soft lumps, grain, fingerprints, nicks."""
    f = np.fft.fftfreq(TEX) * TEX
    r = np.hypot(*np.meshgrid(f, f))
    def band(lo, hi):
        n = np.fft.fft2(rng.standard_normal((TEX, TEX)))
        m = np.exp(-(r / hi) ** 2) * (1 - np.exp(-(r / lo) ** 2))
        v = np.real(np.fft.ifft2(n * m))
        return v / v.std()
    h = band(2, 5) * 1.5 + band(9, 20) * .07 + band(60, 170) * .008
    yy, xx = np.mgrid[0:TEX, 0:TEX].astype(float)
    warp = band(3, 9)
    for _ in range(9):                                     # fingerprints
        cx, cy = rng.uniform(0, TEX, 2)
        a, R = rng.uniform(0, math.pi), rng.uniform(55, 85)
        dx = (xx - cx + TEX / 2) % TEX - TEX / 2
        dy = (yy - cy + TEX / 2) % TEX - TEX / 2
        u = dx * math.cos(a) + dy * math.sin(a)
        v = -dx * math.sin(a) + dy * math.cos(a)
        d = np.hypot(u, v / 1.4)
        ridges = np.sin(np.hypot(u, v / 1.5 + 18) * .72 + warp * 1.6)
        mask = np.clip(1.25 - (d / R) ** 2 * 1.25, 0, 1)
        h += mask * (ridges * .13 - .5)
    for _ in range(12):                                    # small nicks
        cx, cy = rng.uniform(0, TEX, 2)
        a, L = rng.uniform(0, math.pi), rng.uniform(8, 38)
        dx = (xx - cx + TEX / 2) % TEX - TEX / 2
        dy = (yy - cy + TEX / 2) % TEX - TEX / 2
        u = dx * math.cos(a) + dy * math.sin(a)
        v = -dx * math.sin(a) + dy * math.cos(a) + u * u * .004
        h -= .28 * np.exp(-(u / L) ** 4 - (v / 2.4) ** 2)
    return h

def image(name, rgb):
    img = bpy.data.images.new(name, TEX, TEX)
    img.colorspace_settings.name = "Non-Color"
    px = np.ones((TEX, TEX, 4), np.float32)
    px[..., :3] = rgb
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img

H = clay_height()
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 1.5
gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 1.5
nrm = np.dstack([-gx, -gy, np.ones_like(gx)])
nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
NORMAL = image("clay_normal", nrm * .5 + .5)

# ----------------------------------------------------------------- materials
def lin(hexs):
    c = [int(hexs[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)

def material(name, hexs, rough):
    m = bpy.data.materials.new("clay_" + name)
    m.use_nodes = True
    m.diffuse_color = lin(hexs)
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough
    mix = nt.nodes.new("ShaderNodeMix")                    # color x vertex shading
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    mix.inputs[6].default_value = lin(hexs)
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Color"
    nt.links.new(vc.outputs[0], mix.inputs[7])
    nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = NORMAL
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex.outputs[0], nm.inputs["Color"])
    nt.links.new(nm.outputs[0], b.inputs["Normal"])
    for i, n in enumerate((tex, nm, vc, mix)):
        n.location = (-900 + 220 * i, -200 if i < 2 else 200)
    return m

MATS = {k: material(k, *v) for k, v in PALETTE.items()}

scr = bpy.data.materials.new("screen")
scr.use_nodes = True
b = next(n for n in scr.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
b.inputs["Base Color"].default_value = lin("16323A")
b.inputs["Roughness"].default_value = .18
b.inputs["Emission Color"].default_value = lin("5FB7B4")
b.inputs["Emission Strength"].default_value = .22

# ---------------------------------------------------------------- primitives
I = Matrix.Identity(4)
def T(x, y, z): return Matrix.Translation((x, y, z))
def R(deg, ax): return Matrix.Rotation(math.radians(deg), 4, ax)

def box(sx, sy, sz, M=I, r=.02, seg=3, taper=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((sx, sy, sz, 1)))
    if taper:                                              # shrink the +Y end
        for v in bm.verts:
            if v.co.y > 0:
                v.co.x *= taper[0]; v.co.z *= taper[1]
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(sx, sy, sz) * .49),
                    segments=seg, profile=.5, affect="EDGES")
    bm.transform(M)
    return bm

def cyl(r, h, M=I, r2=None, seg=32):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r,
                          radius2=r if r2 is None else r2, depth=h)
    bm.transform(M)
    return bm

def ball(r, M=I, seg=20):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    bm.transform(M)
    return bm

def lathe(profile, M=I, seg=40):
    """Closed solid of revolution; profile starts and ends on the axis."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        rings.append([bm.verts.new((0, 0, z))] if r == 0 else
                     [bm.verts.new((r * math.cos(t), r * math.sin(t), z))
                      for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    for a, c in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            q = [a[i % len(a)], a[j % len(a)], c[j % len(c)], c[i % len(c)]]
            bm.faces.new(list(dict.fromkeys(q)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(M)
    return bm

def tube(pts, r, M=I, closed=False, seg=12):
    """A rolled clay coil along a smoothed path."""
    P = [Vector(p) for p in pts]
    n = len(P); path = []
    for i in range(n if closed else n - 1):                # Catmull-Rom
        g = (lambda k: P[k % n]) if closed else (lambda k: P[min(max(k, 0), n - 1)])
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in range(6):
            t = s / 6
            path.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed: path.append(P[-1])
    bm = bmesh.new(); rings = []; m = len(path); up = None
    for i, p in enumerate(path):
        d = (path[(i + 1) % m] - path[i - 1]) if closed else \
            (path[min(i + 1, m - 1)] - path[max(i - 1, 0)])
        d.normalize()
        if up is None: up = d.orthogonal()
        up = (up - d * up.dot(d)).normalized()
        side = d.cross(up)
        rings.append([bm.verts.new(p + (up * math.cos(a) + side * math.sin(a)) * r)
                      for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    for i in range(m if closed else m - 1):
        a, c = rings[i], rings[(i + 1) % m]
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], c[(k + 1) % seg], c[k]))
    if not closed:
        bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        for p in (path[0], path[-1]):
            tmp = ball(r * 1.0, T(*p), 12); me = bpy.data.meshes.new("t"); tmp.to_mesh(me)
            bm.from_mesh(me); tmp.free(); bpy.data.meshes.remove(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(M)
    return bm

def outline(w, h, r, n=5):
    """Rounded rectangle points in XY."""
    out = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            out.append((cx * (w / 2 - r) + r * math.cos(a), cy * (h / 2 - r) + r * math.sin(a), 0))
    return out

def slab(w, h, r, t, M=I):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, -t / 2)) for x, y, _ in outline(w, h, r, 10)])
    e = bmesh.ops.extrude_face_region(bm, geom=[f])["geom"]
    bmesh.ops.translate(bm, verts=[v for v in e if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, t))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(M)
    return bm

def ring(w, h, r, thick, M=I):
    """Coil frame; straight runs get extra points so they stay straight."""
    o = outline(w, h, r); pts = []
    for i, p in enumerate(o):
        q = o[(i + 1) % len(o)]
        pts.append(p)
        L = math.dist(p, q)
        if L > .06:
            for t in (.03 / L, .5, 1 - .03 / L):
                pts.append(tuple(p[k] + (q[k] - p[k]) * t for k in range(3)))
    return tube(pts, thick, M, closed=True)

# ------------------------------------------------------------- clay pipeline
GROUPS, BUILT = {}, []

def group(name):
    if name not in GROUPS:
        e = bpy.data.objects.new(name, None); e.empty_display_size = .1
        col.objects.link(e); GROUPS[name] = e
    return GROUPS[name]

def evaluated(ob):
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    old = ob.data; ob.modifiers.clear(); ob.data = me
    bpy.data.meshes.remove(old)

def clay(name, parts, mat, grp, voxel=.01, smooth=4, lump=.004, scale=5., dents=0, tris=3000, remesh=True):
    """Fuse parts into one soft lump, wobble it, press some dents in, then thin it out."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    for p in parts:
        t = bpy.data.meshes.new("t"); p.to_mesh(t); bm.from_mesh(t); p.free(); bpy.data.meshes.remove(t)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    if remesh:
        m = ob.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel
        m = ob.modifiers.new("s", "SMOOTH"); m.factor = .5; m.iterations = smooth
        evaluated(ob)
    me = ob.data; n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    no = np.empty(n * 3, np.float32); me.vertex_normals.foreach_get("vector", no); no = no.reshape(-1, 3)
    off = Vector(rng.uniform(-50, 50, 3))
    scale *= .75
    d = np.array([noise.noise(Vector(c) * scale + off) + .15 * noise.noise(Vector(c) * scale * 2.3 + off)
                  for c in co.tolist()]) * lump
    for _ in range(dents):
        c = co[rng.integers(n)]; rad = rng.uniform(.03, .065)
        d -= rng.uniform(.5, 1.1) * lump * np.exp(-(((co - c) ** 2).sum(1)) / rad ** 2)
    co = co + no * d[:, None]
    me.vertices.foreach_set("co", co.astype(np.float32).ravel()); me.update()
    me.calc_loop_triangles(); have = len(me.loop_triangles)
    if have > tris:
        m = ob.modifiers.new("d", "DECIMATE"); m.ratio = tris / have
        evaluated(ob); me = ob.data
    me.name = name
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.materials.clear(); me.materials.append(MATS[mat])
    ob.parent = group(grp); BUILT.append(ob)
    return ob

# ===================================================================== MODEL
TOP = .76                                                  # desk surface height

# --- desk
clay("Desk_Top", [box(1.86, .84, .085, T(0, 0, TOP - .0425), .042, 5)], "white", "Desk", .012, 5, .006, 4, 14, 7000)
clay("Desk_Pedestal_R", [box(.47, .74, .50, T(.655, .01, .435), .065, 5)], "white", "Desk", .012, 4, .006, 5, 8, 4000)
clay("Desk_Drawer_Top", [box(.43, .05, .145, T(.655, -.37, .595), .024, 5)], "white", "Desk", .008, 3, .004, 8, 4, 2000)
clay("Desk_Drawer_Bottom", [box(.43, .05, .30, T(.655, -.37, .36), .024, 5)], "white", "Desk", .008, 3, .005, 7, 5, 2600)
for n, z in (("Top", .60), ("Bottom", .43)):
    clay(f"Desk_Handle_{n}", [tube([(.575, -.395, z), (.59, -.42, z), (.655, -.427, z), (.72, -.42, z), (.735, -.395, z)], .013)],
         "charcoal", "Desk", .005, 2, .002, 14, 0, 700)
clay("Desk_Foot_R", [box(.32, .52, .22, T(.655, .03, .10), .03)], "charcoal", "Desk", .012, 3, .004, 5, 0, 900)
clay("Desk_Pedestal_L", [box(.36, .74, .60, T(-.71, .01, .385), .06, 5), box(.40, .78, .09, T(-.71, .01, .05), .044, 5)],
     "white", "Desk", .012, 4, .006, 5, 8, 4500)
clay("Desk_Stripe_L", [box(.045, .03, .56, T(-.62, -.363, .40), .012)], "charcoal", "Desk", .007, 2, .003, 8, 0, 900)

# --- partitions: green slab pressed into a rolled white frame
def partition(tag, w, h, M):
    clay(f"Partition_{tag}", [slab(w - .02, h - .02, .03, .045, M)], "green", "Partitions", .012, 3, .006, 4, 16, 6000)
    clay(f"Partition_{tag}_Frame", [ring(w, h, .045, .032, M)], "white", "Partitions", .011, 3, .0055, 7, 8, 5500)
partition("Back", 1.98, .92, T(.02, .485, .90) @ R(90, "X"))
partition("Left", 1.50, .92, T(-1.0, -.26, .90) @ R(90, "Z") @ R(90, "X"))
clay("Partition_Posts", [cyl(.032, .43, T(x, y, .215)) for x, y in ((-1.0, .485), (.99, .485), (-1.0, -.96))]
     + [cyl(.07, .04, T(x, y, .02)) for x, y in ((-1.0, .485), (.99, .485), (-1.0, -.96))],
     "white", "Partitions", .01, 3, .004, 8, 0, 2400)

# --- monitor, built facing -Y around its own center
MON = T(.12, .13, TOP + .325) @ R(9, "Z") @ R(-7, "X")
FRONT = -.215
clay("Monitor_Body", [box(.60, .40, .43, MON @ T(0, .0, 0), .11, 7, (.86, .80)),
                      ring(.57, .40, .07, .032, MON @ T(0, FRONT + .015, 0) @ R(90, "X"))],
     "white", "Monitor", .008, 4, .005, 6, 10, 9000)
clay("Monitor_Bezel", [slab(.545, .375, .055, .05, MON @ T(0, FRONT + .018, 0) @ R(90, "X"))],
     "navy", "Monitor", .007, 2, .002, 7, 0, 2500)
SW, SH, SX = .385, .289, -.055                             # screen is 4:3, left of center
clay("Monitor_Screen_Rim", [ring(SW + .008, SH + .008, .04, .012, MON @ T(SX, FRONT - .008, 0) @ R(90, "X"))],
     "navy", "Monitor", .005, 2, .0015, 12, 0, 3000)
clay("Monitor_Buttons", [cyl(.018, .03, MON @ T(.215, FRONT - .012, z) @ R(90, "X")) for z in (-.055, -.115)],
     "blue", "Monitor", .004, 3, .0015, 20, 0, 900)
clay("Monitor_Dial", [cyl(.026, .036, MON @ T(.215, FRONT - .014, .095) @ R(90, "X")),
                      box(.008, .02, .036, MON @ T(.215, FRONT - .032, .095), .003)],
     "white", "Monitor", .004, 2, .0015, 20, 0, 900)
clay("Monitor_Knobs", [cyl(.05, .06, MON @ T(s * .31, .02, -.02) @ R(90, "Y")) for s in (-1, 1)],
     "charcoal", "Monitor", .006, 3, .003, 12, 0, 1800)
clay("Monitor_Knob_Collars", [cyl(.075, .05, MON @ T(s * .285, .02, -.02) @ R(90, "Y")) for s in (-1, 1)],
     "white", "Monitor", .007, 3, .003, 10, 0, 1800)
clay("Monitor_Stand", [lathe([(0, 0), (.19, 0), (.20, .018), (.185, .035), (.11, .045), (.095, .14), (0, .14)],
                             T(.12, .15, TOP - .004))], "white", "Monitor", .008, 3, .004, 7, 4, 3000)

# screen: gently bulged, UVs run 0-1 across it so a page or canvas can be mapped on
nx, ny, bm = 28, 22, bmesh.new()
grid, rad = [], .034
for j in range(ny + 1):
    y = (j / ny - .5) * SH
    over = max(0, abs(y) - (SH / 2 - rad))
    hw = SW / 2 - rad + math.sqrt(max(rad * rad - over * over, 0))
    grid.append([bm.verts.new(((i / nx * 2 - 1) * hw, y,
                 .016 * (1 - (i / nx * 2 - 1) ** 2) * (1 - (2 * j / ny - 1) ** 2))) for i in range(nx + 1)])
uvl = bm.loops.layers.uv.new("UVMap")
for j in range(ny):
    for i in range(nx):
        f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])); f.smooth = True
        for l in f.loops: l[uvl].uv = (l.vert.co.x / SW + .5, l.vert.co.y / SH + .5)
SCREEN_M = MON @ T(SX, FRONT - .010, 0) @ R(90, "X")
me = bpy.data.meshes.new("Screen"); bm.to_mesh(me); bm.free()
me.materials.append(scr)
screen = bpy.data.objects.new("Screen", me); screen.matrix_world = SCREEN_M
col.objects.link(screen); screen.parent = group("Monitor")

# --- keyboard
KB = T(.06, -.255, TOP + .026) @ R(3, "Z") @ R(5, "X")
clay("Keyboard_Base", [box(.68, .255, .05, KB, .025, 5)], "white", "Keyboard", .007, 3, .0035, 8, 6, 3500)
clay("Keyboard_Deck", [box(.63, .205, .03, KB @ T(0, 0, .016), .013)], "navy", "Keyboard", .006, 2, .002, 10, 0, 1800)
keys, accents = [], []
def key(x, y, w, lst):
    j = lambda s: random.uniform(-s, s)
    lst.append(box(w, .0295, .026, KB @ T(x + j(.0012), y + j(.0012), .040 + j(.0012)) @ R(j(5), "Z") @ R(j(4), "X"), .009, 2))
for row in range(4):
    for c in range(12):
        key(-.29 + .006 * row + c * .0345, .078 - row * .0365, .0295, accents if (row, c) in ((0, 0), (3, 11)) else keys)
key(-.09, -.072, .21, keys)
for x in (-.255, .07): key(x, -.072, .06, keys)
for row in range(3):
    for c in range(3): key(.18 + c * .0345, .078 - row * .0365, .0295, keys)
clay("Keyboard_Keys", keys, "blue", "Keyboard", lump=.0012, scale=40, remesh=False, tris=11000)
clay("Keyboard_Keys_Accent", accents, "orange", "Keyboard", lump=.0012, scale=40, remesh=False, tris=600)
clay("Keyboard_Trackball", [ball(.034, KB @ T(.215, -.058, .034), 24)], "charcoal", "Keyboard", lump=.001, scale=20, remesh=False, tris=700)

# --- things on the desk
CUP = T(-.50, .20, TOP - .002)
clay("Pencil_Cup", [lathe([(0, 0), (.058, 0), (.062, .06), (.063, .125), (.050, .127), (.047, .03), (0, .03)], CUP)],
     "grey", "Props", .005, 2, .003, 12, 4, 2200)
for i, (c, ang, az) in enumerate((("orange", 13, 20), ("yellow", 11, 140), ("blue", 14, 250), ("red", 8, 320))):
    clay(f"Pencil_{i + 1}", [cyl(.0105, .20, CUP @ R(az, "Z") @ T(.012, 0, .03) @ R(ang, "Y") @ T(0, 0, .10)),
                             cyl(.0105, .03, CUP @ R(az, "Z") @ T(.012, 0, .03) @ R(ang, "Y") @ T(0, 0, .213), .003)],
         c, "Props", .004, 2, .0015, 20, 0, 450)
TAPE = T(.60, -.10, TOP) @ R(-24, "Z")
clay("Tape_Dispenser", [box(.145, .062, .04, TAPE @ T(0, 0, .02), .014), box(.05, .062, .06, TAPE @ T(.045, 0, .045), .014),
                        box(.022, .058, .05, TAPE @ T(-.058, 0, .04), .008)], "navy", "Props", .005, 3, .0025, 12, 2, 1600)
clay("Tape_Roll", [cyl(.036, .038, TAPE @ T(-.008, 0, .066) @ R(90, "X"))], "paper", "Props", .004, 2, .0015, 15, 0, 800)
TIS = T(.76, .13, TOP) @ R(-14, "Z")
clay("Tissue_Box", [box(.20, .135, .095, TIS @ T(0, 0, .046), .03, 5)], "sky", "Props", .006, 3, .0035, 9, 5, 2000)
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)   # crumpled tissue
for v in bm.verts:
    a = math.atan2(v.co.y, v.co.x); up = (v.co.z + 1) / 2
    k = 1 + .30 * math.sin(a * 5 + up * 3) * up + .10 * math.sin(a * 9 - up * 5)
    v.co = Vector((v.co.x * k * (.026 + .032 * up), v.co.y * k * (.018 + .022 * up),
                   v.co.z * .047 + .010 * math.sin(a * 3) * up))
bm.transform(TIS @ T(0, 0, .125) @ R(10, "Y"))
clay("Tissue", [bm], "paper", "Props", lump=.004, scale=26, remesh=False, tris=2200)
clay("Note", [box(.17, .014, .22, T(-.52, .449, 1.13) @ R(4, "Y"), .006)], "paper", "Props", .004, 1, .003, 9, 0, 1200)
clay("Note_Pin", [ball(.015, T(-.525, .436, 1.215), 16)], "red", "Props", lump=.001, scale=20, remesh=False, tris=300)

# --- chair, built facing +Y (toward the desk)
CH = T(-.24, -.80, .03) @ R(-24, "Z")
clay("Chair_Seat", [box(.48, .46, .075, CH @ T(0, .02, .46) @ R(3, "X"), .035, 4)], "charcoal", "Chair", .009, 5, .006, 6, 6, 3000)
clay("Chair_Back", [box(.46, .07, .33, CH @ T(0, -.245, .70) @ R(10, "X"), .034, 4)], "charcoal", "Chair", .009, 5, .006, 6, 6, 3000)
clay("Chair_Frame",
     [tube([(s * .16, -.10, .43), (s * .17, -.22, .45), (s * .17, -.265, .56), (s * .17, -.262, .68)], .017, CH) for s in (-1, 1)]
     + [tube([(s * .19, -.25, .70), (s * .275, -.20, .70), (s * .285, .0, .69), (s * .28, .13, .665), (s * .272, .17, .58),
              (s * .24, .14, .455)], .018, CH) for s in (-1, 1)]
     + [cyl(.035, .30, CH @ T(0, 0, .28)), cyl(.055, .07, CH @ T(0, 0, .13)), cyl(.075, .035, CH @ T(0, 0, .42))]
     + [tube([(0, 0, .14), (.15 * math.cos(a), .15 * math.sin(a), .135), (.25 * math.cos(a), .25 * math.sin(a), .105),
              (.275 * math.cos(a), .275 * math.sin(a), .06)], .020, CH) for a in np.radians(np.arange(5) * 72 + 18)],
     "charcoal", "Chair", .0075, 3, .003, 9, 0, 11000)
clay("Chair_Casters", [cyl(.036, .046, CH @ T(.278 * math.cos(a), .278 * math.sin(a), .037) @ R(math.degrees(a) + 60, "Z") @ R(90, "X"), seg=20)
                       for a in np.radians(np.arange(5) * 72 + 18)], "navy", "Chair", .006, 3, .002, 12, 0, 2200)

# --- ground
clay("Chair_Mat", [slab(1.02, .92, .30, .035, T(-.22, -.84, .012) @ R(-10, "Z"))], "charcoal", "Ground", .011, 2, .004, 5, 8, 3500)
clay("Carpet", [slab(3.1, 2.9, .28, .12, T(.05, -.25, -.06))], "carpet", "Ground", .022, 3, .010, 4, 90, 14000)

# ============================================== UVs, shading, tidy origins
TILE = .55                                                 # meters per texture repeat
bpy.context.view_layer.update()
vs, fs, base = [], [], 0
for ob in BUILT:
    vs += [v.co.copy() for v in ob.data.vertices]
    fs += [tuple(i + base for i in p.vertices) for p in ob.data.polygons]
    base = len(vs)
bvh = BVHTree.FromPolygons(vs, fs)
dirs = [Vector(d).normalized() for d in rng.standard_normal((40, 3))]
REACH = .22
for ob in BUILT:
    me = ob.data
    # box-projected UVs keep the fingerprints the same size on every piece
    nl = len(me.loops)
    vi = np.empty(nl, np.int32); me.loops.foreach_get("vertex_index", vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    pn = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get("normal", pn); pn = pn.reshape(-1, 3)
    lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", lt)
    ax = np.repeat(np.abs(pn).argmax(1), lt)
    p = co[vi]; o = rng.uniform(0, 1, 2)
    u = np.where(ax == 0, p[:, 1], p[:, 0]); v = np.where(ax == 2, p[:, 1], p[:, 2])
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", (np.stack([u, v], 1) / TILE + o).astype(np.float32).ravel())
    # vertex shading: soft contact darkening plus slightly uneven pigment
    shade = np.ones((len(co), 4), np.float32)
    for i, vt in enumerate(me.vertices):
        n = vt.normal; start = vt.co + n * .006; occ = tot = 0
        for d in dirs:
            c = d.dot(n)
            if c < 0: d = -d; c = -c
            tot += c
            hit = bvh.ray_cast(start, d, REACH)
            if hit[0] is not None: occ += c * (1 - hit[3] / REACH)
        shade[i, :3] = (1 - .40 * occ / tot) * (.965 + .06 * noise.noise(vt.co * 6))
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", np.clip(shade, 0, 1).ravel())
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    c = Vector((co.min(0) + co.max(0)) / 2)
    me.transform(Matrix.Translation(-c)); ob.location = c

# ========================================================= cameras + lights
def camera(name, pos, target, lens):
    c = bpy.data.cameras.new(name); c.lens = lens; c.clip_start = .01
    o = bpy.data.objects.new(name, c); o.location = pos
    o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o); return o
cam_start = camera("Cam_Start", (2.45, -3.55, 2.2), (.0, -.2, .60), 45)
sc = SCREEN_M.translation; sn = (SCREEN_M.to_3x3() @ Vector((0, 0, 1))).normalized()
cam_mon = camera("Cam_Monitor", sc + sn * .62, sc, 50)
scene.camera = cam_start

def area(name, pos, target, size, watts, color):
    l = bpy.data.lights.new(name, "AREA"); l.size = size; l.energy = watts; l.color = color
    o = bpy.data.objects.new(name, l); o.location = pos
    o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)
area("Light_Ceiling", (.3, -.4, 3.4), (0, -.1, 0), 2.2, 84, (1, .98, .93))
area("Light_Key", (-1.6, -3.4, 2.7), (0, 0, .7), 1.5, 84, (1, .91, .80))
area("Light_Fill", (3.6, -.6, 1.8), (0, 0, .7), 2.2, 30, (.84, .95, 1))
w = bpy.data.worlds.new("World"); scene.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = lin("E3EBDD"); bg.inputs[1].default_value = .75

scene.render.engine = "CYCLES"
scene.cycles.samples = 96; scene.cycles.use_denoising = True
scene.view_settings.view_transform = "Khronos PBR Neutral"  # = THREE.NeutralToneMapping
scene.render.resolution_x, scene.render.resolution_y = 1500, 1000
tri = 0
for ob in BUILT:
    ob.data.calc_loop_triangles(); tri += len(ob.data.loop_triangles)
print("TRIANGLES", tri, "OBJECTS", len(BUILT) + 1)
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", export_cameras=True, export_lights=False,
                          export_apply=True, export_yup=True, export_image_format="WEBP", export_image_quality=88,
                          export_draco_mesh_compression_enable=True)
print("GLB_KB", os.path.getsize(GLB) // 1024)
