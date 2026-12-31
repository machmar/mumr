# The crossing's own hands that make the boulders (giant_hand.py has the shared part: arms, bones, bending; this file only what is the crossing's).
#   py -3 desk.py --name gh-crossing blender giant_hand_crossing.py --get tmp/giant-hand-crossing/limb-crossing.blend giant_hand_crossing.glb -- limb export      the arm with its bones, light and baked, and the game's file
#   py -3 desk.py --name gh-crossing blender giant_hand_crossing.py --file tmp/giant-hand-crossing/limb-crossing.blend --get giant_hand_crossing.glb -- export      only the game's file (its notes: the grips)
# The hand is the one that lies loose in the middle of the table (land.js: the part 'reach'; its other piece, the lump at the foot of the arch, stays). Units are build.py's (1 = 10 cm).
import os, sys, math, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import giant_hand as gh
from giant_hand import V, unit, on
gh.TMP = TMP = os.path.join(HERE, 'tmp', 'giant-hand-crossing')
O = V(7.2, 0, 0)                                                                                         # where build.py shapes it (ARM['reach']): the part's own frame begins there
def arm():
    """giant_hand.py's arm_crossing(), with a longer forearm: all that is added lies under the grass while it sleeps, and lets it reach over the walls of a high course"""
    a = gh.arm_crossing(); m = O + V(.60, -.58, .10); E = a.E + unit(a.E - m) * .62; S = E + V(-.10, -.15, -1.0)
    b = gh.Arm(S, E, a.W, a.f, a.p, a.t); b.cap('fore', E, a.E, .41, .40, .2); b.cap('fore', a.E, m, .40, .34, .2); b.cap('fore', m, a.W, .34, .24, .2); b.cap('upper', S, E, .42, .41, .2); b.open(O + V(1.24, -.10, .20), (1, .08)); b.root = 'ground'; return b
gh.ARMS['crossing'] = (arm, tuple(O), 'reach')

RADII = (.06, .075, .09, .105, .12, .15)                                                                             # (the boulder is .107 to .15 here: this hand is 1 to 1.4 times as big as it was made)
LOOSE = .003      # (the fingers stay this far off the boulder: between two of these sizes they would press in)

# the forearm's middle as the stone really lies round its bones (from the elbow to the wrist; it is a little crooked), and how thick it may be where it lies in the ground asleep
MIDDLE = ((-.023, -1.255, -.852, .40), (.075, -1.155, -.620, .37), (.174, -1.023, -.428, .36), (.317, -.888, -.289, .35), (.437, -.748, -.129, .32), (.558, -.625, .050, .30), (.710, -.478, .164, .30), (.805, -.395, .188, .30), (.980, -.240, .150, .26))
def slim(a):
    """between the roads there is little room for a forearm 8 cm thick: what of it lies under the grass while it sleeps, and only that, is made slimmer"""
    import bpy
    o = bpy.data.objects['arm_crossing']; e = unit(a.W - a.E); own = {o.vertex_groups[n].index for n in ('upper', 'fore', 'twist')}; M = np.array(MIDDLE); at = [(O + m[:3] - a.E) @ e for m in M]; n = 0
    for v in o.data.vertices:
        p = np.array(v.co); s = (p - a.E) @ e; k = min(1, max(0, (-p[2] - .04) / .12))
        if k <= 0 or sum(g.weight for g in v.groups if g.group in own) < .9 or s < at[0]: continue
        c, r = np.array([np.interp(s, at, M[:, i]) for i in range(3)]) + O, np.interp(s, at, M[:, 3]); d = p - c; d -= e * (d @ e); l = np.linalg.norm(d)
        if l > r: v.co = p - d * (k * (1 - r / l)); n += 1
    print('slimmer under the grass:', n, 'points')

# and how it lies and how thick it is then: what the tests and the search for free room use
ROUND = ((.007, -1.300, -.827, .52), (.078, -1.153, -.626, .385), (.167, -1.043, -.397, .395), (.296, -.908, -.241, .39), (.424, -.768, -.090, .37), (.527, -.660, .070, .375), (.621, -.560, .132, .38), (.701, -.483, .180, .375), (.797, -.395, .197, .36), (.980, -.240, .150, .26))
def rounds(a): a.shapes = [s for s in a.shapes if s[0] != 'fore'] + [('twist' if i > 3 else 'fore', 'cap', O + V(*p[:3]), O + V(*q[:3]), p[3], q[3]) for i, (p, q) in enumerate(zip(ROUND, ROUND[1:]))]; return a

def off_ground(b):
    """bakes the arm without the shade of the ground it lies on: it leaves it (`ground` in giant-hand-crossing.js: the page gives it that shade while it lies there). As in giant_hand_s.py"""
    folds, texels = b.folds, b.texels
    def up():
        b.Z0 += 9; b.texels = lambda: (lambda P, *q: (P + V(0, 0, 9), *q))(*texels())
        try: return folds()
        finally: b.Z0 -= 9; b.texels = texels
    b.folds = up

if __name__ == '__main__' and '--' in sys.argv:
    what = [x for x in sys.argv[sys.argv.index('--') + 1:] if not x.startswith('desk:')]
    import build as b
    if 'limb' in what: off_ground(b); gh.limb('crossing')
    if 'export' in what: b.use('crossing'); a = arm(); g = gh.grip_set(a, [r + LOOSE for r in RADII]); g['R'] = list(RADII); slim(a); gh.export_arm('crossing', rounds(a), g)
