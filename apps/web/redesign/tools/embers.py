"""Bind the original URJA clouds to the scroll poses in rig.ts.

Each 8-byte vertex is XY (little-endian int16), Z, brightness, packed parent
and child joint indices, and child weight. All masks are in bind-pose units.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

ROOT = Path(__file__).resolve().parents[1]
COUNT = 31_000
SCALE = 20600


def ramp(a, b, value):
    t = np.clip((value-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def refine(body, count, rng):
    """Smooth only the footprint of the existing cloud, in its original pose."""
    # Close gaps smaller than the spacing of the source embers. The resulting
    # field bounds the fill only. Nothing is drawn along its boundary.
    scale = 500
    grid = np.full((1152, 1152), -1, dtype=int)
    origin = len(grid)//2
    col, row = np.rint(body[:, :2]*scale+origin).astype(int).T
    grid[row, col] = np.arange(len(body))
    distance, nearest = distance_transform_edt(grid < 0, return_indices=True)
    inside = gaussian_filter(distance_transform_edt(distance < 12), 3.5) - 11.3

    # The old photo extraction sampled some bright edges many times. Scatter
    # those clusters into the material and fill the gaps with nearby samples.
    # Transfer both joint weights together so the original motion is preserved.
    xy = body[:, :2] + rng.normal(0, .008, (len(body), 2))
    col, row = np.rint(xy*scale+origin).astype(int).T
    keep = np.flatnonzero(inside[row, col] > 0)
    keep = rng.choice(keep, min(len(keep), int(.68*count)), replace=False)
    retained = body[keep].copy()
    retained[:, :2] = xy[keep]
    # Favour unoccupied patches of the same silhouette, including thin limbs.
    # This fills small holes without laying a brighter band along either side.
    vacant = np.ones_like(grid, dtype=bool)
    vacant[row[keep], col[keep]] = False
    area = np.flatnonzero(inside > 0)
    gaps = distance_transform_edt(vacant).ravel()[area].clip(0, 5)
    cells = rng.choice(area, count-len(keep), replace=False, p=gaps/gaps.sum())
    row, col = np.unravel_index(cells, grid.shape)
    fill = body[grid[tuple(nearest[:, row, col])]].copy()
    fill[:, :2] = (np.column_stack((col, row))-origin+rng.uniform(-.5, .5, (len(fill), 2)))/scale
    fill[:, 3] = .54*fill[:, 3]+.46*rng.uniform(.42, .94, len(fill))
    particles = np.vstack((retained, fill))
    col, row = np.rint(particles[:, :2]*scale+origin).astype(int).T
    # Give the camera less depth to displace near the silhouette.
    particles[:, 2] *= ramp(0, 33, inside[row, col])
    return particles


def profile(rng):
    # Left and right limits of the head and neck from 04-vijay-start.PNG.
    # Use the area between them, with soft light from the front of the face.
    height = [.53,.558,.576,.588,.596,.607,.62,.634,.642,.652,.665,
              .673,.682,.691,.709,.731,.755,.772,.785,.802,.816,.827,.832]
    left = [-.335,-.335,-.315,-.237,-.274,-.296,-.298,-.29,-.298,-.29,-.284,
            -.299,-.311,-.3,-.264,-.265,-.245,-.225,-.239,-.231,-.215,-.188,-.166]
    right = [-.086,-.105,-.111,-.113,-.107,-.097,-.085,-.073,-.066,-.059,-.05,
             -.045,-.041,-.037,-.035,-.039,-.047,-.058,-.071,-.093,-.121,-.148,-.166]
    x = rng.uniform(min(left), max(right), 4100)
    y = rng.uniform(height[0], height[-1], len(x))
    keep = (x > np.interp(y, height, left)) & (x < np.interp(y, height, right))
    x, y = x[keep], y[keep]
    z = rng.normal(0, .015, len(x))
    # Use just the broad light and shade of the source, sampled at each ember.
    source = ROOT.parents[2]/'assets/flow-keyframes/04-vijay-start.PNG'
    with Image.open(source) as frame:
        light = np.asarray(frame.convert('L').resize((1440, 804)), dtype=float)/255
    lit = gaussian_filter(light, 1.4)[np.rint(432-324*y).astype(int), np.rint(1098+324*x).astype(int)]
    power = rng.uniform(.22, .59, len(x)) + .52*np.sqrt(lit)
    return np.column_stack((x, y, z, power, np.full(len(x), 16+9), ramp(.49,.607,y)))


def prepare(era, file):
    rng = np.random.default_rng(2027 + era)
    x, y, z, value = np.fromfile(file, dtype='<f4').reshape(-1, 4).T
    joint = np.zeros_like(x)
    weight = np.ones_like(x)
    keep = np.ones(len(x), dtype=bool)
    extras = []
    limbs = []

    def bind(mask, child, parent=0, amount=1):
        joint[mask] = parent*16 + child
        weight[mask] = np.broadcast_to(amount, x.shape)[mask]

    def polygon(*vertices):
        inside = np.zeros_like(keep)
        a, b = vertices[-1]
        for c, d in vertices:
            if b != d:
                inside ^= ((y > b) != (y > d)) & (x < a + (c-a)*(y-b)/(d-b))
            a, b = c, d
        return inside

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

    if era == 0:
        # Separate the fingers and the point of the elbow from the head and hips.
        front = polygon((-1.2,.65),(-.76,.56),(-.57,.465),(-.38,.326),
                        (-.49,.032),(-.86,.072),(-1.2,.28))
        bind(front, 2, 0, ramp(.46, .31, y))
        bind(front & (x < -.565) & ((x < -.731) | (y < .28)), 3, 2, ramp(-.565, -.702, x))
        back = (y > .556 - .32*np.minimum(x, 0) - .05*(x > .44)) & ((x > -.275) | (y > .737))
        bind(back, 5, 0, ramp(-.276, -.07, x)*ramp(.568,.704,y))
        bind(back & (x > .085), 6, 5, ramp(.085, .259, x))
        # Follow the negative space between the legs instead of splitting on
        # a diagonal through the rear thigh. Blend at the hip, knee and ankle.
        lead = polygon((-.48,.17),(.165,.17),(.129,-.175),(.311,-.402),
                       (.504,-.523),(.52,-1),(-.48,-1))
        trail = (y < .17) & ~lead & (x > .10)
        bind(lead, 8, 0, ramp(.156, -.135, y)*ramp(.185, -.015, x))
        bind(lead & (y < -.135) & (x < .12), 9, 8, ramp(-.14, -.33, y))
        bind(lead & (x >= .12) & (y < -.286), 9)
        bind(lead & (y < -.42) & (x > .2), 10, 9, ramp(.24, .36, x-.29*(y+.56)))
        bind(trail, 11, 0, ramp(.148, -.187, y)*ramp(.114, .292, x))
        bind(trail & (x > .336) & (y < -.236), 12, 11, ramp(.36, .57, x-.41*(y+.35)))
        bind(trail & (x > .727), 13, 12, ramp(.745, .898, x))
        # Rebuild the trailing spike below the Achilles. Preserve the ankle
        # width, narrow the instep and round the toe.
        keep &= ~((x > .645) & (y < -.584))
        down = np.array([.584,.616,.655,.686,.737,.784,.823,.866,.907,.929,.941,.946])
        front = [.654,.72,.784,.806,.816,.808,.789,.765,.743,.746,.76,.788]
        back  = [.941,.977,.996,.992,.966,.953,.944,.922,.875,.836,.812,.788]
        h = rng.uniform(down[0], down[-1], 1160)
        px = rng.uniform(np.interp(h, down, front), np.interp(h, down, back))
        add(np.column_stack((px, -h)), 13, 1.08, parent=12, amount=ramp(.745,.898,px+1.45*(h-.584)))
        limbs, extras = extras, []

    if era == 1:
        # Replace every fragment of the traced bow, including the gaps in the
        # lower recurve and the stray arrow points between the string and face.
        keep &= (x > -.484) & ((x > -.135) | ((y < .362) & (y > .18)) | (y < -.31))
        keep &= ~((x < -.01) & (y > .4) & (y < .45))
        bind((x < -.055) & (y > .17), 2, 0, ramp(-.055, -.205, x))
        bind((x > .213) & (y > .269), 5, 0, ramp(.213, .398, x))
        oval(370, (-.508,.345), .056, .056, 2)
        oval(212, (.058,.412), .048, .032, 7)
        stroke(510, [(.063,.411),(.21,.406),(.477,.42)], 6, .018, .81)
        limbs, extras = extras, []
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
        # The old shaft was double-traced, including a gap at the heel.
        keep &= (x > -.12) | ((x > -.21) & (y < -.41)) | (y > -.244 + .258*(x+.1))
        keep &= (x > -.53) | (y > -.2)
        keep &= ~((x < -.127) & (x > -.287) & (y < -.196) & (y > -.391))
        keep &= ~((x < .044) & (x > -.24) & (y < -.238) & (y > -.37))
        # Soften the rectangular cut where the old stick met the far wrist.
        keep &= ~((y < -.19) & (y > -.315) & (x < -.26) & (x > -.213+1.26*(y+.19)))
        wrist = rng.uniform(-.255, -.185, 135)
        side = -.213+1.26*(wrist+.19)
        add(np.column_stack((side-rng.uniform(0, .056, len(side)), wrist)), 3, .86)
        bind(y > -.03, 1, 0, ramp(-.03,.193,y))
        far = polygon((-.32,.254),(-.105,.258),(-.041,.092),(-.19,-.205),
                      (-.332,-.368),(-.6,-.39),(-.55,-.16))
        near = polygon((.135,.091),(.253,.048),(.056,-.19),(.015,-.26),
                       (-.153,-.275),(-.127,-.054))
        bind(far, 2, 1, ramp(.254,.139,y))
        bind(far & (y < .018), 3, 2, ramp(.018,-.166,y-.52*(-x-.17)))
        bind(far & (x < -.343), 4, 3, ramp(-.343,-.422,x))
        bind(near, 5, 1, ramp(.17,.07,y))
        bind(near & (y < .03), 6, 5, ramp(.03,-.101,y))
        bind(near & (y < -.177), 7, 6, ramp(-.177,-.241,y))
        # Reconstruct the occluded contours behind the wrists and front knee.
        stroke(364, [(.147,.152),(.117,-.002),(.112,-.082)], 5, .026, .65)
        stroke(391, [(.112,-.082),(.002,-.18),(-.079,-.258)], 6, .024, .74)
        stroke(533, [(.123,-.1),(.129,.017),(.257,.11)], 0, .044, .68)
        stroke(350, [(.109,-.145),(.114,-.314)], 0, .034, .78)
        oval(325, (-.442,-.348), .061, .042, 4)
        oval(302, (-.079,-.258), .052, .049, 7)
        limbs, extras = extras, []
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
        # The edge of the source frame left a narrow spur behind the heel.
        keep &= (x < 1.004) | (y > -.43)
        bind(y > .02, 1, 0, ramp(.02,.325,y))
        far = polygon((-.33,.568),(-.188,.375),(-.425,.285),(-.475,.206),
                      (-.572,.183),(-.648,.308),(-.6,.435))
        near = polygon((-.711,.246),(-.357,.218),(-.23,.261),(-.062,.445),
                       (.067,.29),(-.131,.115),(-.292,.044),(-.62,.02))
        # Keep the lip of the lower glove with its own wrist. The contour
        # at the top of the forearm used to lift off into the gap on backlift.
        far |= (x < -.41) & (y > .212) & (y < .29)
        keep &= ~polygon((-.46,.211),(-.292,.348),(-.208,.362),
                         (-.173,.306),(-.22,.25),(-.357,.213))
        bind(far, 2, 1, ramp(-.213,-.351,x))
        # Blend along the elbow crease instead of a horizontal cut through
        # the inner contour, which left a row of disconnected dots.
        forearm = x+.29*(y-.344)
        bind(far & (forearm < -.386), 3, 2, ramp(-.386,-.501,forearm))
        bind(far & (forearm < -.501) & (y < .312), 4, 3, ramp(.312,.265,y))
        near |= (x < -.39) & (y < .212)
        bind(near, 5, 1, ramp(.41,.299,y))
        bind(near & (x < -.147), 6, 5, ramp(-.147,-.277,x+.6*(y-.165)))
        bind(near & (x < -.414), 7, 6, ramp(-.414,-.524,x))
        blade = (x < -.539) & (y < .157) & (x + .78*y < -.538)
        bind(blade, 8)
        # Both gloves are already in the source cloud. Only fill the short
        # exposed part of the handle between them.
        stroke(45, [(-.528,.217),(-.553,.182)], 8, .004, .7)

    if era in (2, 3):
        ball = rng.normal(size=(270,3))
        ball *= .033 / np.linalg.norm(ball, axis=1)[:, None]
        centre = (-1.066,-.466) if era == 2 else (-1.032,-.251)
        add(ball[:,:2]+centre, 15)
        extras[-1][:,2] = ball[:,2]

    if era == 4:
        # Discard the entire old spear, keeping the head behind it intact.
        shaft = (np.abs(y-(.649-.445*x)) < .069) & ((x < -.302) | (x > -.045))
        keep &= ~shaft & ~((x < -.251) & (x > -.36) & (y > .709))
        keep &= ~((x > -.048) & (y > .519) & (y < .685))
        # The original segmentation joined the shaft to the forehead.
        # Refill the profile separately, retaining the existing neck pivot.
        keep &= ~((x > -.335) & (x < .02) & (y > .53))
        keep &= ~((x > -.392) & (x <= -.335) & (y > .593-.64*(x+.335)))
        bind(y > .012, 1, 0, ramp(.012,.324,y))
        # Let the head tuck forward away from the raised throwing hand.
        neck = (x > -.326) & (x < -.023) & (y > .486)
        bind(neck, 9, 1, ramp(.49,.607,y))
        front = (x < -.339) & (y > .395)
        rear = (x > -.076) & (y > .286) & ~neck
        bind(front, 2, 1, ramp(-.339,-.488,x))
        bind(front & (x < -.596), 3, 2, ramp(-.596,-.733,x))
        bind(front & (x < -.827), 4, 3, ramp(-.827,-.936,x))
        bind(rear, 5, 1, ramp(-.076,.043,x))
        bind(rear & (x > .077), 6, 5, ramp(.077,.237,x))
        bind(rear & (x > .31), 7, 6, ramp(.31,.406,x))
        oval(257, (.454,.427), .056,.043, 7)
        stroke(415, [(.29,.371),(.414,.425)], 6, .018, .84)
        limbs, extras = extras, []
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

    body = np.vstack([np.column_stack([x,y,z,value,joint,weight])[keep], *limbs])
    if era == 4:
        extras.append(profile(rng))
    body = refine(body, COUNT-sum(map(len, extras)), rng)
    points = np.vstack([body, *extras])
    rng.shuffle(points)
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
