"""Bind the original URJA clouds to the scroll poses in rig.ts.

Each 8-byte vertex is XY (little-endian int16), Z, brightness, packed parent
and child joint indices, and child weight. All masks are in bind-pose units.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from silhouettes import LAYERS

ROOT = Path(__file__).resolve().parents[1]
COUNT = 31_000
RIM = 5_400  # Final vertices, after the shuffled volume. See light.glsl.ts.
SCALE = 20600


def ramp(a, b, value):
    t = np.clip((value-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def curve(knots, closed):
    """Cubic Hermite interpolation with shared tangents and chord-length timing."""
    p = np.asarray(knots, dtype=float) / 1000
    if closed:
        p = np.vstack((p, p[0]))
    step = np.diff(p, axis=0)
    length = np.linalg.norm(step, axis=1, keepdims=True)
    direction = step / length
    ends = (direction[0]+direction[-1])/2
    tangent = np.vstack((ends if closed else direction[0],
                         (direction[1:]+direction[:-1])/2,
                         ends if closed else direction[-1]))
    u = np.arange(24)[:, None, None]/24
    xy = p[:-1] + u*u*(3-2*u)*step + length*u*(1-u)*((1-u)*tangent[:-1]-u*tangent[1:])
    return np.vstack((xy.transpose(1, 0, 2).reshape(-1, 2), p[-1]))


def skin(part, xy):
    """Use the same continuous skin weights for the edges, seams and interior."""
    x, y = xy.T
    anchored = part in ('push_arm', 'stick_arm', 'lower_glove', 'upper_glove', 'throw', 'guide')
    joint = np.full_like(x, 1 if anchored else 0)
    weight = np.ones_like(x)

    def blend(parent, child, amount):
        active = amount > 0
        joint[active] = parent*16 + child
        weight[active] = amount[active]

    if part == 'run':
        blend(0, 8, ramp(.16, -.13, y))
        blend(8, 9, ramp(-.135, -.34, y))
        blend(9, 10, ramp(.24, .36, x-.29*(y+.56))*ramp(-.34, -.42, y))
    elif part == 'stride':
        blend(0, 11, ramp(.14, -.17, y))
        blend(11, 12, ramp(.36, .57, x-.41*(y+.35)))
        blend(12, 13, ramp(.745, .898, x+1.45*np.maximum(0, -y-.584)))
    elif part == 'reach':
        reach = x+.33*(y-.147)
        blend(0, 2, ramp(-.33, -.552, reach))
        blend(2, 3, ramp(-.56, -.706, reach))
    elif part == 'swing':
        blend(0, 5, ramp(-.276, -.07, x))
        blend(5, 6, ramp(.085, .259, x))
    elif part == 'bow':
        blend(0, 2, ramp(-.055, -.205, x))
    elif part == 'draw':
        blend(0, 5, ramp(.213, .398, x))
    elif part == 'string':
        blend(0, 6, np.ones_like(x))
        blend(6, 7, ramp(.17, .083, x))
    elif part == 'hockey':
        blend(0, 1, ramp(-.03, .193, y))
    elif part == 'stick_arm':
        blend(1, 2, ramp(.254, .139, y))
        blend(2, 3, ramp(.044, -.209, y+.52*(x+.17)))
        blend(3, 4, ramp(-.343, -.422, x))
    elif part == 'push_arm':
        blend(1, 5, ramp(.3, .136, y))
        blend(5, 6, ramp(.02, -.149, y+.37*(x-.112)))
        blend(6, 7, ramp(-.177, -.241, y))
    elif part == 'batter':
        blend(0, 1, ramp(.02, .325, y))
    elif part == 'upper_glove':
        # Measure all three transitions along the bent arm. Using only
        # height for the wrist slices through the inside of the elbow.
        reach = x+.75*(y-.344)
        blend(1, 2, ramp(-.12, -.314, reach))
        blend(2, 3, ramp(-.328, -.508, reach))
        blend(3, 4, ramp(-.51, -.571, reach))
    elif part == 'lower_glove':
        blend(1, 5, ramp(.41, .299, y))
        blend(5, 6, ramp(-.147, -.277, x+.6*(y-.165)))
        blend(6, 7, ramp(-.414, -.524, x))
    elif part == 'blade':
        joint[:] = 8
    elif part == 'thrower':
        blend(0, 1, ramp(.012, .324, y))
        blend(1, 9, ramp(.43, .61, y))
    elif part == 'guide':
        blend(1, 2, ramp(-.339, -.488, x))
        blend(2, 3, ramp(-.596, -.733, x))
        blend(3, 4, ramp(-.827, -.936, x))
    elif part == 'throw':
        blend(1, 5, ramp(-.148, .072, x))
        blend(5, 6, ramp(.077, .237, x))
        blend(6, 7, ramp(.31, .406, x))
    elif part != 'archer':
        raise ValueError(part)
    return np.column_stack((joint, weight))


def sculpt(era, source, count, rng):
    # The maps are used only during export. Each layer gets its own interior
    # under overlaps, e.g. the hockey player's knee behind the moving wrist.
    layers = LAYERS[era]
    size = 2304
    def pixel(xy):
        return np.rint(xy*1000+size//2).astype(int)

    masks, paths = [], []
    for part, outline, *details in layers:
        for index, knots in enumerate([outline, *details]):
            line = curve(knots, index == 0)
            arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
            paths.append((part, line, arc, index == 0))
            if not index:
                mask = Image.new('L', (size, size))
                pen = ImageDraw.Draw(mask)
                route = list(map(tuple, pixel(line)))
                pen.polygon(route, fill=255)
                inside = np.asarray(mask) != 0
                # Taper the available depth near the surface. Even at maximum
                # camera parallax a point stays inside its limb.
                for depth in (200, 150, 100, 70, 45, 25, 12, 5):
                    pen.line(route, fill=depth, width=depth, joint='curve')
                masks.append(np.where(inside, np.asarray(mask), 0))

    # Preserve the photograph's light and shadows. Retire the old, ragged
    # edge samples and distribute the recovered vertices across thin spots.
    pool = []
    x, y = pixel(source[:, :2]).T
    coverage = sum(mask[y, x] > 0 for mask in masks)
    for (part, *_), mask in zip(layers, masks):
        depth = mask[y, x]
        take = (depth > 0) & (rng.random(len(depth))*coverage < .12+.88*ramp(0, 25, depth))
        points = source[take].copy()
        points[:, 2] *= depth[take]/255
        points[:, 3] *= .83+.17*ramp(0, 25, depth[take])
        pool.append(np.column_stack((points, skin(part, points[:, :2]))))
    volume = np.vstack(pool)
    target = count-RIM
    if len(volume) > target*.83:
        volume = volume[rng.choice(len(volume), int(target*.83), replace=False)]
    # Sample the new fingers, shoe tips and areas hidden in the bind pose
    # as real volume. Don't duplicate a particle at the same coordinates.
    missing = target-len(volume)
    areas = np.array([np.count_nonzero(mask) for mask in masks])
    fill = []
    for (part, *_), mask, n in zip(layers, masks, rng.multinomial(missing, areas/areas.sum())):
        y, x = np.unravel_index(rng.choice(np.flatnonzero(mask), n, replace=False), mask.shape)
        xy = (np.column_stack((x, y))-size//2)/1000
        z = rng.uniform(-.32, .32, n)*mask[y, x]/255
        fill.append(np.column_stack((xy, z, rng.uniform(.29, .73, n), skin(part, xy))))

    # Uniform arc-length samples prevent dark gaps at long spans and bright
    # clumps at bends. Details have a lighter touch than the outside rim.
    lengths = np.array([arc[-1]*(1 if outer else .58) for _, _, arc, outer in paths])
    counts = np.diff(np.r_[0, np.round(RIM*np.cumsum(lengths)/lengths.sum()).astype(int)])
    rim = []
    for (part, line, arc, outer), n in zip(paths, counts):
        d = (np.arange(n)+.5)*arc[-1]/n
        xy = np.column_stack([np.interp(d, arc, axis) for axis in line.T])
        x, y = pixel(xy).T
        overlap = sum(mask[y, x] > 0 for mask in masks) > 1
        power = rng.uniform(.67, .98, n) if outer else rng.uniform(.61, .79, n)
        power[overlap] *= .54
        rim.append(np.column_stack((xy, np.zeros(n), power, skin(part, xy))))
    return np.vstack([volume, *fill]), np.vstack(rim)


def prepare(era, file):
    rng = np.random.default_rng(2027 + era)
    extras = []

    def add(points, bone, power=1, parent=0, amount=1, depth=.005):
        n = len(points)
        extras.append(np.column_stack([points, rng.normal(0, depth, n),
                      rng.uniform(.32, .99, n)*power, np.full(n, parent*16+bone),
                      np.broadcast_to(amount, n)]))

    def stroke(n, path, bone, width=.003, power=1, **kwargs):
        # de Casteljau, including a straight segment for two control points.
        u = np.linspace(0, 1, n)[:, None, None]
        curve = np.array(path)[None, :, :]
        while curve.shape[1] > 1:
            curve = curve[:, :-1]*(1-u) + curve[:, 1:]*u
        points = curve[:, 0] + rng.normal(size=(n, 2))*np.asarray(width).reshape(-1, 1)
        add(points, bone, power, **kwargs)

    def oval(n, centre, rx, ry, bone, power=.9, rim=False):
        a = rng.uniform(0, 2*np.pi, n)
        r = rng.normal(1, .018, n) if rim else np.sqrt(rng.random(n))
        add(centre + np.column_stack([r*rx*np.cos(a), r*ry*np.sin(a)]), bone, power)

    if era == 1:
        # Limbs flex from the riser. Each string end has exactly the same
        # displacement as its tip. The middle follows the nock until release.
        stroke(420, [(-.528,.22),(-.506,.35),(-.528,.479)], 2, .011)
        for sign in (-1, 1):
            def bow(a, b):
                return (a, .36+sign*b)
            tip = bow(-.254,.594)
            # Tapered recurve with a raised outer ridge, gold collars and
            # hooked finials. Both ridges flex together, right up to the nock.
            for edge, n in [(0,860),(-.025,436)]:
                stroke(n, [bow(-.524+edge*.55,.111),bow(-.586+edge,.32),
                           bow(-.211+edge,.431),tip], 9,
                       np.linspace(.009,.004,n) if not edge else .003, .98,
                       parent=2, amount=ramp(.04,1,np.linspace(0,1,n)))
            for h in (.106,.132):
                stroke(62, [bow(-.561,h),bow(-.505,h)], 2, .003)
            stroke(143, [tip, bow(-.267,.641),bow(-.226,.653)], 9, np.linspace(.007,.002,143))
            oval(49, tip, .013, .009, 9)
            stroke(330, [tip,(.052,.417)], 10, .0015, .87, parent=9, amount=np.linspace(0,1,330))
        stroke(450, [(-.704,.417),(.052,.417)], 8, .0023)
        for sign in (-1,1):
            stroke(56, [(-.704,.417),(-.65,.417+sign*.023)], 8)
            stroke(52, [(-.045,.417),(.047,.417+sign*.013)], 8)
        # The boss stays on the arrow axis. Its stand is a separate rigid
        # joint so the feet stay on the courtyard when the face shudders.
        for r, n in [(1,446),(.76,318),(.51,220),(.27,116)]:
            oval(n, (-1.396,.417), .132*r, .267*r, 12, .96, True)
        oval(100, (-1.396,.417), .016, .032, 12)
        # The two front legs splay out under the rim. The rear foot sits
        # slightly higher in perspective, just behind the cross brace.
        for top, foot, power in [
            ((-1.415,.164),(-1.387,-.897),.52),
            ((-1.468,.204),(-1.558,-.930),.79),
            ((-1.329,.188),(-1.207,-.956),.83),
        ]:
            stroke(422, [top,foot], 13, .003, power)
            oval(34, foot, .017, .006, 13, power)
        stroke(129, [(-1.505,-.275),(-1.279,-.29)], 13, .0027, .72)
        stroke(108, [(-1.479,.17),(-1.31,.16)], 13, .004, .92)

    if era == 2:
        stroke(1010, [(-.017,-.243),(-.908,-.463)], 8, np.linspace(.005,.009,1010))
        for s in (-1, 1):
            stroke(488, [(-.017,-.243+s*.012),(-.908,-.463+s*.017)], 8, .0023)
        stroke(623, [(-.898,-.461),(-1.091,-.529),(-1.046,-.388),(-.975,-.383)],
               8, np.linspace(.009,.013,623))
        for n in range(9):
            a = -.154 - n*.026
            b = -.243+(a+.017)*.247
            stroke(19, [(a,b-.012),(a-.012,b+.012)], 8, .002)

    if era == 3:
        # Both gloves are already in the silhouette. Only fill the short
        # exposed part of the handle between them.
        stroke(45, [(-.528,.217),(-.553,.182)], 8, .004, .7)

    if era in (2, 3):
        ball = rng.normal(size=(270,3))
        ball *= .033 / np.linalg.norm(ball, axis=1)[:, None]
        centre = (-1.066,-.466) if era == 2 else (-1.032,-.251)
        add(ball[:,:2]+centre, 15)
        extras[-1][:,2] = ball[:,2]

    if era == 4:
        # One straight, double-tapered competition javelin. The short metal
        # point continues the shaft profile. No flared blade or separate barb.
        axis = np.array([1., -.45])
        normal = np.array([.45, 1.]) / np.linalg.norm(axis)
        grip = np.array([.454, .427])
        def shaft_points(s, radius, angle):
            pts = grip + (s[:,None] - grip[0])*axis + (radius*np.sin(angle))[:,None]*normal
            add(pts, 8, depth=0)
            extras[-1][:,2] = radius*np.cos(angle)

        # Keep the grip at the rig pivot. Foreshorten the trailing end a
        # little more so there's room for the wind-up on a portrait screen.
        s = np.linspace(-.596, 1.065, 1800)
        radius = np.interp(s, [-.596,-.556,-.41,.38,.53,.92,1.065],
                           [0,.004,.007,.010,.010,.005,.0015])
        shaft_points(s, radius, rng.uniform(0, 2*np.pi, len(s)))
        # A close-wound cord grip around the throwing hand.
        shaft_points(np.linspace(.371,.537,360), .014, np.linspace(0,32*np.pi,360))

    source = np.fromfile(file, dtype='<f4').reshape(-1, 4)
    body, rim = sculpt(era, source, COUNT-sum(map(len, extras)), rng)
    points = np.vstack([body, *extras])
    rng.shuffle(points)
    rng.shuffle(rim)
    points = np.vstack((points, rim))
    assert len(points) == COUNT
    xy = (points[:,:2]*SCALE).round()
    assert np.abs(xy).max() < 32768
    info = np.column_stack([points[:,2]+.5,points[:,3],points[:,4]/255,points[:,5]])
    packed = np.column_stack([xy.astype('<i2').view('u1'), np.uint8(np.round(info.clip(0,1)*255))])
    dst = ROOT/'media'/f'embers{era}.bin'
    packed.tofile(dst)
    print(file.name, dst.stat().st_size)


if __name__ == '__main__':
    for index, path in enumerate(sorted((ROOT.parent/'public/clouds').glob('0*.bin'))):
        prepare(index, path)
