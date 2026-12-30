"""Models the laptop, mini PC and tower in Blender and renders the pictures the app shows.

Run it only to change the pictures. It needs Python 3.13 with `pip install bpy pillow`:

    python art/devices.py            all pictures, into public/devices
    python art/devices.py --draft    quick, grainy versions

One unit is 10 cm. x points right, y points away from the viewer, z points up.
"""

import math
import random
import sys
import tempfile
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector
from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = Path(__file__).parent.parent / "public" / "devices"
TMP = Path(tempfile.mkdtemp())
DRAFT = "--draft" in sys.argv
ONLY = [a for a in sys.argv[1:] if not a.startswith("--")]
SIZE = (1200, 900)

# What the screen looks like for each state. "asleep" is a screen that is switched off.
SCREENS = {"first": "#cf2338", "next": "#ffbd2e", "none": "#2b6be0", "asleep": None}


# ---------------------------------------------------------------- materials

def linear(hex_colour):
    parts = [int(hex_colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts], 1)


def material(name, colour, rough=0.45, metal=0.0, coat=0.0, glow=0.0, grain=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = linear(colour)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.08
    if glow:
        b.inputs["Emission Color"].default_value = linear(colour)
        b.inputs["Emission Strength"].default_value = glow
    if grain:  # the fine texture of moulded plastic
        noise, bump = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeBump")
        noise.inputs["Scale"].default_value = 90
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = 0.004
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def picture_material(name, path, glow):
    """A material that shows an image. With glow it also lights what is around it, as a screen does."""
    m = material(name, "#000000", rough=0.25)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    image = nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(path))
    if not glow:
        links.new(image.outputs["Color"], b.inputs["Base Color"])
        return m
    ray, strength = nodes.new("ShaderNodeLightPath"), nodes.new("ShaderNodeMapRange")
    strength.inputs["To Min"].default_value = glow  # for the light it throws
    strength.inputs["To Max"].default_value = 0.96  # as the camera sees it
    links.new(ray.outputs["Is Camera Ray"], strength.inputs["Value"])
    links.new(strength.outputs["Result"], b.inputs["Emission Strength"])
    links.new(image.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Specular IOR Level"].default_value = 0.25
    return m


def wallpaper(state, colour):
    """A plain desktop: soft folds of light and a taskbar. The app writes the number on top."""
    w, h = 1600, 1000
    rgb = tuple(int(colour[i : i + 2], 16) for i in (1, 3, 5))
    mix = lambda to, k: tuple(round(a + (b - a) * k) for a, b in zip(rgb, to))
    img = Image.new("RGB", (w, h), rgb)
    for i, (tone, k) in enumerate([((255, 255, 255), 0.07), ((0, 0, 0), 0.06), ((255, 255, 255), 0.05), ((0, 0, 0), 0.07)]):
        mask = Image.new("L", (w, h), 0)
        cx, cy, r = 1500 - i * 130, 1050 + i * 60, 1250 - i * 230
        ImageDraw.Draw(mask).ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
        img.paste(Image.new("RGB", (w, h), mix(tone, k)), mask=mask.filter(ImageFilter.GaussianBlur(5)))
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, h - 74, w, h), fill=mix((8, 12, 28), 0.72))
    for i in range(6):
        x = w / 2 - 190 + i * 66
        draw.rounded_rectangle((x, h - 57, x + 40, h - 17), 9, fill=mix((255, 255, 255), 0.86 if i == 0 else 0.45))
    draw.rounded_rectangle((w - 190, h - 47, w - 60, h - 41), 3, fill=mix((255, 255, 255), 0.7))
    draw.rounded_rectangle((w - 160, h - 33, w - 60, h - 27), 3, fill=mix((255, 255, 255), 0.7))
    path = TMP / f"{state}.png"
    img.save(path)
    return path


def asset_tag():
    """The inventory sticker that IT puts on a computer."""
    img = Image.new("RGB", (600, 260), "#f7f8fa")
    draw, rnd, x = ImageDraw.Draw(img), random.Random(4), 40
    draw.rectangle((0, 0, 600, 52), fill="#1f55b5")
    while x < 550:
        width = rnd.choice((5, 5, 9, 14))
        draw.rectangle((x, 78, x + width, 190), fill="#10141f")
        x += width + rnd.choice((6, 6, 11))
    for i in range(9):
        draw.rounded_rectangle((150 + i * 34, 208, 172 + i * 34, 236), 4, fill="#3b4254")
    path = TMP / "tag.png"
    img.save(path)
    return path


# ---------------------------------------------------------------- shapes

def slab(name, w, d, h, mat, at=(0, 0, 0), r=0.05, bevel=0.012, parent=None, cut=()):
    """A block with rounded corners and softened edges. `at` is the middle of its underside."""
    r = min(r, w / 2 - 1e-4, d / 2 - 1e-4)
    ring = []
    for cx, cy, start in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(9):
            a = math.radians(start + i * 90 / 8)
            ring.append((cx * (w / 2 - r) + r * math.cos(a), cy * (d / 2 - r) + r * math.sin(a)))
    n = len(ring)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(
        [(x, y, 0) for x, y in ring] + [(x, y, h) for x, y in ring], [],
        [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)],
    )
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.location, o.parent = at, parent
    if mat:
        mesh.materials.append(mat)
    for hole in cut:
        m = o.modifiers.new("cut", "BOOLEAN")
        m.object, m.operation, m.solver = hole, "DIFFERENCE", "EXACT"
        hole.hide_render = True
    if bevel:
        m = o.modifiers.new("soft", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, 3, "ANGLE", math.radians(40)
    for p in mesh.polygons:
        p.use_smooth = True
    m = o.modifiers.new("shade", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    return o


def rod(name, radius, length, mat, at, axis="Z", parent=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=length, vertices=40)
    o = bpy.context.object
    o.name, o.location, o.parent = name, at, parent
    o.rotation_euler = {"X": (0, math.pi / 2, 0), "Y": (math.pi / 2, 0, 0), "Z": (0, 0, 0)}[axis]
    o.data.materials.append(mat)
    m = o.modifiers.new("soft", "BEVEL")
    m.width, m.segments, m.limit_method = min(radius, length) * 0.18, 2, "ANGLE"
    for p in o.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o


def plane(name, w, d, mat, at, parent=None, turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.object
    o.name, o.location, o.scale, o.parent, o.rotation_euler = name, at, (w, d, 1), parent, turn
    o.data.materials.append(mat)
    return o


def group(name, at, turn=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location, o.rotation_euler, o.parent = at, turn, parent
    return o


def cable(points, mat, radius=0.035):
    curve = bpy.data.curves.new("cable", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = "3D", radius, 4
    line = curve.splines.new("BEZIER")
    line.bezier_points.add(len(points) - 1)
    for p, co in zip(line.bezier_points, points):
        p.co, p.handle_left_type, p.handle_right_type = co, "AUTO", "AUTO"
    o = bpy.data.objects.new("cable", curve)
    bpy.context.collection.objects.link(o)
    curve.materials.append(mat)


ROWS = [  # each key is (legend, width in key units)
    [("esc", 1)] + [(f"F{i}", 1) for i in range(1, 13)] + [("del", 1.5)],
    [(c, 1) for c in "`1234567890-="] + [("back", 1.5)],
    [("tab", 1.5)] + [(c, 1) for c in "QWERTYUIOP[]\\"],
    [("caps", 1.75)] + [(c, 1) for c in "ASDFGHJKL;'"] + [("enter", 1.75)],
    [("shift", 2.25)] + [(c, 1) for c in "ZXCVBNM,./"] + [("shift", 2.25)],
    [("ctrl", 1.25), ("fn", 1), ("win", 1), ("alt", 1), ("", 5.25), ("alt", 1), ("ctrl", 1), ("<", 1), ("^", 1), (">", 1)],
]


NUMBER_PAD = [[(c, 1) for c in row] for row in ("    ", "=/*-", "789+", "456+", "123=", "00.=")]


def keyboard(width, depth, mats, at, parent=None, height=0.035, keys=ROWS):
    """Every key is its own block, with its legend printed on top."""
    board = group("keyboard", at, parent=parent)
    unit = width / sum(wide for _, wide in keys[0])
    gap = unit * 0.095
    rows = [0.62] + [1] * (len(keys) - 1)
    step = depth / sum(rows)
    y = depth / 2
    for row, tall in zip(keys, rows):
        x = -width / 2
        for legend, wide in row:
            w, d = unit * wide - gap, step * tall - gap
            cx, cy = x + unit * wide / 2, y - step * tall / 2
            slab("key", w, d, height, mats["key"], (cx, cy, 0), r=0.022, bevel=0.008, parent=board)
            if legend:
                text = bpy.data.curves.new("legend", "FONT")
                text.body, text.size = legend, unit * (0.42 if len(legend) == 1 else 0.25)
                text.align_x, text.align_y = "CENTER", "CENTER"
                text.materials.append(mats["legend"])
                o = bpy.data.objects.new("legend", text)
                bpy.context.collection.objects.link(o)
                o.location, o.parent = (cx, cy, height + 0.0012), board
            x += unit * wide
        y -= step * tall


def display(w, h, thick, mats, screen, parent, chin=0.09, rim=0.055):
    """A panel lying on its back: case, black glass, picture, webcam. Returns the picture."""
    slab("shell", w, h, thick, mats["shell"], (0, h / 2, 0), r=0.09, bevel=0.018, parent=parent)
    slab("glass", w - 0.03, h - 0.03, 0.02, mats["glass"], (0, h / 2, thick - 0.012), r=0.08, bevel=0.005, parent=parent)
    sw, sh = w - 2 * rim, h - rim - 0.03 - chin
    return plane("picture", sw, sh, screen, (0, chin + sh / 2, thick + 0.0095), parent)


# ---------------------------------------------------------------- the three computers

def laptop(mats, screen, w=3.2, d=2.22, number_pad=False):
    h, top = 0.12, 0.15
    wide, deep = w - 0.36, d * 0.49  # the keyboard's recess
    mid = d / 2 - 0.23 - deep / 2
    pad = d * 0.32
    pad_y = -d / 2 + 0.1 + pad / 2
    pad_x = -0.3 if number_pad else 0
    holes = [
        slab("well", wide, deep, 0.2, None, (0, mid, top - 0.028), r=0.05, bevel=0),
        slab("pad hole", 1.22, pad + 0.02, 0.2, None, (pad_x, pad_y, top - 0.012), r=0.05, bevel=0),
        slab("notch", 0.5, 0.1, 0.1, None, (0, -d / 2, top - 0.03), r=0.04, bevel=0),
    ]
    slab("base", w, d, h, mats["shell"], (0, 0, 0.03), r=0.13, bevel=0.022, cut=holes)
    slab("well floor", wide - 0.01, deep - 0.01, 0.004, mats["dark"], (0, mid, top - 0.027), r=0.05, bevel=0)
    letters = wide - 0.08 - (0.74 if number_pad else 0)
    left = -wide / 2 + 0.04
    keyboard(letters, deep - 0.08, mats, (left + letters / 2, mid, top - 0.024))
    if number_pad:
        keyboard(0.68, deep - 0.08, mats, (wide / 2 - 0.38, mid, top - 0.024), keys=NUMBER_PAD)
    slab("trackpad", 1.2, pad, 0.01, mats["pad"], (pad_x, pad_y, top - 0.012), r=0.045, bevel=0.003)
    for side in (-1, 1):  # speakers, rubber feet
        for i in range(24):
            for j in range(2):
                spot = (side * (w / 2 - 0.1 + j * 0.034), mid - deep / 2 + 0.05 + i * (deep - 0.1) / 23, top + 0.0005)
                rod("speaker", 0.0085, 0.004, mats["hole"], spot)
        for y in (-d / 2 + 0.19, d / 2 - 0.19):
            slab("foot", 0.42, 0.08, 0.04, mats["dark"], (side * (w / 2 - 0.4), y, 0), r=0.04, bevel=0.01)
    # ports along the left side
    edge = -w / 2 + 0.004
    for y, long, tall in ((0.80, 0.15, 0.05), (0.52, 0.10, 0.036), (0.34, 0.10, 0.036), (0.06, 0.16, 0.055)):
        slab("port", 0.02, long, tall, mats["hole"], (edge, y, 0.095 - tall / 2), r=0.009, bevel=0.004)
        slab("tongue", 0.024, long * 0.7, tall * 0.22, mats["usb"], (edge, y, 0.095 - tall * 0.11), r=0.004, bevel=0)
    rod("jack", 0.022, 0.02, mats["hole"], (edge, -0.2, 0.095), "X")
    rod("status light", 0.012, 0.012, mats["light"], (edge - 0.002, -0.36, 0.095), "X")
    plane("tag", 0.42, 0.182, mats["tag"], (w / 2 - 0.34, -d / 2 + 0.24, top + 0.0015))
    # lid
    hinge = group("hinge", (0, d / 2 - 0.05, top + 0.015), (math.radians(72), 0, 0))
    rod("hinge bar", 0.045, w * 0.73, mats["dark"], (0, d / 2 - 0.045, top - 0.005), "X")
    tall = d - 0.1
    picture = display(w, tall, 0.065, mats, screen, hinge, chin=0.13, rim=0.06)
    rod("webcam", 0.016, 0.004, mats["lens"], (0, tall - 0.044, 0.0745), parent=hinge)
    rod("webcam light", 0.006, 0.004, mats["light"], (0.07, tall - 0.044, 0.0745), parent=hinge)
    return picture, (0.03, 0.1, 0.45 * d), 1.625 * w


def monitor_set(mats, screen):
    """Monitor, keyboard and mouse, shared by the mini PC and the tower."""
    arm = slab("arm", 0.62, 2.3, 0.13, mats["shell"], (0, 0.62, 0.05), r=0.06, bevel=0.02)
    arm.rotation_euler = (math.radians(86), 0, 0)
    slab("stand", 2.3, 1.75, 0.075, mats["shell"], (0, 0.28, 0), r=0.16, bevel=0.022)
    slab("stand inlay", 1.5, 0.5, 0.004, mats["dark"], (0, -0.22, 0.074), r=0.08, bevel=0)
    back = slab("housing", 2.6, 1.7, 0.2, mats["shell"], (0, 0.52, 2.15), r=0.2, bevel=0.06)
    back.rotation_euler = (math.radians(86), 0, 0)
    back.location = (0, 0.5, 1.5)
    head = group("head", (0, 0.2, 0.98), (math.radians(86), 0, 0))
    picture = display(5.3, 3.12, 0.12, mats, screen, head, chin=0.15, rim=0.055)
    slab("chin", 5.24, 0.12, 0.012, mats["shell"], (0, 0.066, 0.119), r=0.03, bevel=0.004, parent=head)
    rod("power light", 0.014, 0.006, mats["light"], (2.4, 0.066, 0.133), parent=head)
    for i in range(4):
        slab("menu button", 0.1, 0.022, 0.008, mats["pad"], (1.7 + i * 0.15, 0.056, 0.129), r=0.01, bevel=0.003, parent=head)
    plate = slab("keyboard case", 3.35, 1.18, 0.07, mats["shell"], (-0.35, -1.55, 0.02), r=0.09, bevel=0.018)
    plate.rotation_euler = (math.radians(3), 0, 0)
    tilt = group("tilt", (-0.35, -1.55, 0.092), (math.radians(3), 0, 0))
    slab("key bed", 3.2, 1.04, 0.004, mats["dark"], (0, 0, -0.002), r=0.05, bevel=0, parent=tilt)
    keyboard(3.12, 0.98, mats, (0, 0, 0.002), tilt, height=0.055)
    # mouse: a ball, squashed, with a wheel
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1)
    mouse = bpy.context.object
    mouse.scale, mouse.location = (0.3, 0.5, 0.24), (1.95, -1.55, 0.03)
    mouse.data.materials.append(mats["shell"])
    bpy.ops.object.shade_smooth()
    rod("wheel", 0.07, 0.05, mats["dark"], (1.95, -1.74, 0.2), "X")
    return picture


def front_ports(mats, x, y, z, across=True):
    """Two USB-A, one USB-C and a headset jack on a front that faces the viewer."""
    for i, (long, tall) in enumerate(((0.17, 0.075), (0.17, 0.075), (0.11, 0.045))):
        dx, dz = (i * 0.26, 0) if across else (0, -i * 0.17)
        slab("port", long, 0.02, tall, mats["hole"], (x + dx, y, z + dz - tall / 2), r=0.009, bevel=0.004)
        slab("tongue", long * 0.75, 0.026, tall * 0.25, mats["usb"], (x + dx, y - 0.001, z + dz), r=0.004, bevel=0)
    dx, dz = (0.72, 0) if across else (0, -0.49)
    rod("jack", 0.034, 0.02, mats["hole"], (x + dx, y, z + dz), "Y")


def mini(mats, screen):
    picture = monitor_set(mats, screen)
    x, y, size, h = 3.55, 0.0, 1.8, 0.38
    front = y - size / 2
    slab("case", size, size, h, mats["shell"], (x, y, 0.04), r=0.1, bevel=0.025)
    slab("front", size - 0.12, 0.03, h - 0.09, mats["dark"], (x, front - 0.004, 0.085), r=0.012, bevel=0.008)
    front_ports(mats, x - 0.62, front - 0.016, 0.235)
    rod("power button", 0.075, 0.03, mats["pad"], (x + 0.62, front - 0.022, 0.235), "Y")
    rod("power light", 0.02, 0.034, mats["light"], (x + 0.62, front - 0.024, 0.235), "Y")
    for i in range(15):  # vents in the lid and in the left side
        slab("vent", 0.035, 0.62, 0.004, mats["hole"], (x - 0.56 + i * 0.08, y + 0.4, 0.4185), r=0.017, bevel=0)
        slab("side vent", 0.004, 0.04, 0.19, mats["hole"], (x - size / 2 - 0.0005, y - 0.56 + i * 0.08, 0.135), r=0.001, bevel=0)
    plane("tag", 0.52, 0.225, mats["tag"], (x + 0.48, y - 0.62, 0.4215))
    for dx in (-0.65, 0.65):
        for dy in (-0.65, 0.65):
            rod("foot", 0.1, 0.05, mats["dark"], (x + dx, y + dy, 0.025))
    cable([(0.2, 0.75, 1.2), (0.6, 1.2, 0.35), (1.7, 1.25, 0.04), (3.0, 1.35, 0.1), (3.4, 0.9, 0.2)], mats["cable"])
    return picture, (0.62, 0, 1.62), 8.7


def tower(mats, screen):
    picture = monitor_set(mats, screen)
    x, y, w, d, h = 3.6, 0.55, 1.4, 2.6, 3.05
    front = y - d / 2
    slab("case", w, d, h, mats["shell"], (x, y, 0.05), r=0.07, bevel=0.025)
    slab("front", w - 0.1, 0.05, h - 0.12, mats["dark"], (x, front - 0.012, 0.11), r=0.02, bevel=0.015)
    face = front - 0.038
    slab("drive", w - 0.32, 0.012, 0.13, mats["key"], (x, face, h - 0.3), r=0.005, bevel=0.004)
    slab("drive button", 0.12, 0.018, 0.035, mats["pad"], (x + 0.44, face - 0.002, h - 0.275), r=0.005, bevel=0.003)
    rod("power button", 0.11, 0.03, mats["pad"], (x + 0.42, face, h - 0.57), "Y")
    rod("power light", 0.03, 0.036, mats["light"], (x + 0.42, face, h - 0.57), "Y")
    front_ports(mats, x - 0.5, face + 0.004, h - 0.57)
    for row in range(21):  # the air intake
        slab("slot", w - 0.34, 0.012, 0.04, mats["hole"], (x, face + 0.002, 0.42 + row * 0.083), r=0.004, bevel=0)
    seam = x - w / 2 - 0.0005
    slab("panel seam", 0.004, 0.014, h - 0.2, mats["hole"], (seam, front + 0.3, 0.15), r=0.001, bevel=0)
    for i in range(9):
        for j in range(9):
            rod("side vent", 0.034, 0.004, mats["hole"], (seam, y - 0.35 + i * 0.1, 1.05 + j * 0.1), "X")
    plane("tag", 0.6, 0.26, mats["tag"], (x - 0.3, face - 0.0012, 0.27), turn=(math.pi / 2, 0, 0))
    for dx in (-0.55, 0.55):
        slab("foot", 0.2, 0.3, 0.06, mats["dark"], (x + dx, front + 0.3, 0), r=0.05, bevel=0.01)
    cable([(0.2, 0.75, 1.2), (0.6, 1.2, 0.35), (1.7, 1.7, 0.04), (2.9, 2.2, 0.2)], mats["cable"])
    return picture, (0.62, 0, 1.62), 8.7


# ---------------------------------------------------------------- the studio

def light(name, at, size, power, aim=(0, 0, 0.6), colour="#ffffff"):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.size_y = "RECTANGLE", *size
    data.energy, data.color = power, linear(colour)[:3]
    o = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()


KINDS = {  # the case colour and how to build it
    "laptop": ("#c3cad6", laptop),
    "laptop-small": ("#4a5468", lambda mats, screen: laptop(mats, screen, w=2.95, d=2.06)),
    "laptop-large": ("#c3cad6", lambda mats, screen: laptop(mats, screen, w=3.62, d=2.42, number_pad=True)),
    "mini": ("#c3cad6", mini),
    "tower": ("#c3cad6", tower),
}


def soften(img):
    """Fades the shadow into the page in an oval, so it never shows the picture's straight border."""
    w, h = img.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).ellipse((w * 0.13, h * 0.2, w * 0.87, h * 0.9), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w * 0.045))
    r, g, b, a = img.split()
    solid = a.point(lambda v: 255 if v > 235 else 0).filter(ImageFilter.MaxFilter(5))  # the computer itself
    return Image.merge("RGBA", (r, g, b, ImageChops.multiply(a, ImageChops.lighter(mask, solid))))


def render(kind, state):
    shell, build = KINDS[kind]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    mats = {
        "shell": material("shell", shell, rough=0.42, metal=0.25, grain=0.12),
        "dark": material("dark", "#1c2230", rough=0.5, grain=0.2),
        "key": material("key", "#262d3d", rough=0.55),
        "legend": material("legend", "#d5dcea", rough=0.6),
        "pad": material("pad", "#6a7690" if kind == "laptop-small" else "#aeb7c6", rough=0.3, metal=0.3),
        "glass": material("glass", "#07090e", rough=0.12, coat=0.6),
        "hole": material("hole", "#05070b", rough=0.9),
        "lens": material("lens", "#1b2c55", rough=0.05, coat=1),
        "usb": material("usb", "#3f7ff0", rough=0.5),
        "cable": material("cable", "#141925", rough=0.6),
        "light": material("light", "#8fd0ff", glow=3 if state != "asleep" else 0),
        "tag": picture_material("tag", asset_tag(), glow=0),
    }
    colour = SCREENS[state]
    if colour:
        screen = picture_material("screen", wallpaper(state, colour), glow=1.6)
    else:
        screen = material("screen", "#0b0f18", rough=0.16, coat=0.5)
    picture, target, width = build(mats, screen)

    ground = material("ground", "#19479b", rough=0.8)
    plane("ground", 60, 60, ground, (0, 0, 0)).is_shadow_catcher = True

    s = width / 4
    light("key", (-4.5 * s, -4 * s, 6.5 * s), (4 * s, 3 * s), 290 * s * s)
    light("fill", (5.5 * s, -5 * s, 3 * s), (4 * s, 4 * s), 75 * s * s, colour="#dfe9ff")
    light("rim", (3 * s, 5.5 * s, 5 * s), (6 * s, 1.5 * s), 260 * s * s, colour="#e8f0ff")
    scene.world = bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    back = scene.world.node_tree.nodes["Background"]
    back.inputs[0].default_value, back.inputs[1].default_value = linear("#8fa9dd"), 0.45

    # A camera without perspective, so the app can lay the number on the screen with one simple transform.
    data = bpy.data.cameras.new("camera")
    data.type, data.ortho_scale, data.clip_end = "ORTHO", width, 200
    camera = bpy.data.objects.new("camera", data)
    bpy.context.collection.objects.link(camera)
    side, up = math.radians(-24), math.radians(21)
    away = Vector((math.sin(side) * math.cos(up), -math.cos(side) * math.cos(up), math.sin(up)))
    camera.location = Vector(target) + away * 40
    camera.rotation_euler = (-away).to_track_quat("-Z", "Y").to_euler()
    scene.camera = camera

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24 if DRAFT else 64
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 60 if DRAFT else 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    raw = TMP / f"{kind}-{state}.png"
    scene.render.filepath = str(raw)
    bpy.ops.render.render(write_still=True)
    OUT.mkdir(parents=True, exist_ok=True)
    picture_file = soften(Image.open(raw))
    for width in (1200, 480):
        small = picture_file.resize((width, width * 3 // 4), Image.LANCZOS)
        small.save(OUT / f"{kind}-{state}-{width}.webp", quality=86, alpha_quality=90, method=6)

    # Where the picture's corners land, in a 160 by 120 drawing: what the app needs to place the number.
    bpy.context.view_layer.update()
    corner = lambda x, y: world_to_camera_view(scene, camera, picture.matrix_world @ Vector((x, y, 0)))
    o, r, u = (corner(*c) for c in ((-0.5, 0.5), (0.5, 0.5), (-0.5, -0.5)))
    at = lambda p: (p.x * 160, (1 - p.y) * 120)
    (ox, oy), (rx, ry), (ux, uy) = at(o), at(r), at(u)
    # The matrix maps a 100 by 60 box onto the screen.
    print("MATRIX", kind, [round(v, 4) for v in ((rx - ox) / 100, (ry - oy) / 100, (ux - ox) / 60, (uy - oy) / 60, ox, oy)], flush=True)


for kind in KINDS:
    for state in SCREENS:
        if not ONLY or kind in ONLY or f"{kind}-{state}" in ONLY:
            render(kind, state)
