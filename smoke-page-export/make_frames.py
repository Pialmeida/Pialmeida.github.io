"""Clean 1920x1080 Mirage frames (decals on, nothing drawn on top) + 16-bit depth + cameras.json.
Run from cs-lineups:  .venv/bin/python ~/smoke-page-export/make_frames.py
Reads cs-lineups (renderer, sim, confirmed.csv); writes only to ~/smoke-page-export."""
import json, math
from pathlib import Path
import numpy as np, pandas as pd
from PIL import Image
from cs_lineups import solve as S, block as B
from cs_lineups.render import Renderer, VFOV_43
from cs_lineups.sim import Sim, ROOT

OUT = Path.home() / "smoke-page-export"; W, H = 1920, 1080
DEPTH_STEP = 0.25          # game units per 16-bit step -> max 16383.5 units
SKY16 = 65535
R = Renderer(W, H, ssaa=2); sim = Sim(); sp = B.load_spots()
conf = pd.read_csv(ROOT / "data/visual/window/confirmed.csv")
f = R.focal(VFOV_43); hfov = 2*math.degrees(math.atan(W/2/f))
uu, vv = np.meshgrid(np.arange(W) + 0.5 - W/2, np.arange(H) + 0.5 - H/2)
cosang = f/np.sqrt(f*f + uu*uu + vv*vv)     # euclidean distance -> forward (view-axis) distance

def look(eye, tgt):
    d = np.asarray(tgt, float) - eye
    return -math.degrees(math.atan2(d[2], math.hypot(d[0], d[1]))), math.degrees(math.atan2(d[1], d[0]))

cams = {"_notes": {"units": "Source/CS2 world units (inches), z up",
                   "angles": "pitch > 0 looks down; yaw counter-clockwise from +x (as setang)",
                   "fov": "vertical FOV in degrees for 16:9 (CS2: 90 deg horizontal at 4:3); hfov also given",
                   "depth_png": f"16-bit PNG, linear forward (view-axis) distance, {DEPTH_STEP} units per step; sky = {SKY16}",
                   "flight_path": "release point then one position per 1/64 s tick: [t_s, x, y, z]"},
        "frames": {}, "lineups": {}}

def render(name, eye, pitch, yaw):
    d = R.view(eye, pitch, yaw, buffers=True)
    Image.fromarray(d["rgb"]).save(OUT / f"{name}.png")
    fwd = d["depth"]*cosang
    q = np.where(d["sky"], SKY16, np.clip(np.round(fwd/DEPTH_STEP), 0, SKY16 - 1)).astype(np.uint16)
    Image.fromarray(q).save(OUT / f"{name}_depth.png")
    cams["frames"][name] = dict(image=f"{name}.png", depth=f"{name}_depth.png", position=[float(x) for x in eye],
                                pitch=float(pitch), yaw=float(yaw), vfov=VFOV_43, hfov=hfov, width=W, height=H,
                                sky_fraction=float(d["sky"].mean()))

rest = conf[["rest_x", "rest_y", "rest_z"]].mean().to_numpy()
# window_view: standing in the mid window room just behind the opening (floor z = -129), eye height,
# looking out of the window down mid toward top of mid
feet = np.array([-1205.0, -675.0, -129.0]); eye = feet + [0, 0, 64.06]
top = conf.set_index("area").loc["TopofMid"]
p, y = look(eye, [top.feet_x, top.feet_y, top.feet_z + 40]); render("window_view", eye, p, y + 14)
# mid_view: from top of mid (the TopofMid lineup's stand spot) toward the window, landing spot in frame
e2 = np.array([top.feet_x, top.feet_y, top.feet_z + 64.06]); p, y = look(e2, rest)
render("mid_view", e2, p - 4, y)
# window_front(_2): close-ups of the mid window from the mid floor outside it (standable spots with a clear
# line to the whole opening), aimed at the centre of the opening; _2 is nearer and almost head-on
win = np.array([-1088.0, -625.0, -95.0])
for nm, ft in [("window_front", [-752.0, -784.0, -264.0]), ("window_front_2", [-800.0, -688.0, -267.44])]:
    e3 = np.array(ft) + [0, 0, 64.06]; p, y = look(e3, win); render(nm, e3, p, y)
    cams["frames"][nm].update(feet=ft, target=[float(x) for x in win])
for r in conf.itertuples():
    v = S.VARIANT[r.variant]; eye = np.array([r.feet_x, r.feet_y, r.feet_z + 64.06])
    nm = f"lineup_{r.area}"; render(nm, eye, r.pitch, r.yaw)
    fl = sim.throw(eye, r.pitch, r.yaw, v.type, v.strength, v.keys, path=True)
    pth = fl.path.reshape(-1, 3)
    cams["lineups"][r.area] = dict(label=r.label, frame=nm, technique=r.variant, landmark=r.landmark,
        stand_feet=[r.feet_x, r.feet_y, r.feet_z], eye=[float(x) for x in eye], pitch=r.pitch, yaw=r.yaw,
        setpos=r.setpos, setang=r.setang,
        flight_path=[[round(k/64, 5), *map(lambda x: round(float(x), 2), p)] for k, p in enumerate(pth)],
        rest=[r.rest_x, r.rest_y, r.rest_z], rest_sim=[float(x) for x in fl.rest], flight_time_s=r.flight)
cams["frames"]["window_view"]["feet"] = [float(x) for x in feet]
json.dump(cams, open(OUT / "cameras.json", "w"), indent=1)
print("done")
