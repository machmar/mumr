"""Lookout's start script: the engine's server (engine/server/serve.py) plus the simulator's own gallery.

The phone app in the iframe asks api/photos and api/photo/<scenario>/<file>, and the page that makes the camera picture posts api/photo (draw/camshot.js). Those are answered by
Project4's simulator/serve.py itself, imported as a module (its save_photo, photo_index, photo_dir, PHOTOS_PER_SPECIES, and the do_GET / do_POST branches of its handler), with its STATE
pointed at apps/lookout/state/. Nothing of it is copied. The app's phone page is at appui/ref/, so the same routes are also answered under /appui/ref/.

    py -3 apps/lookout/start.py [port] [--http] [--no-browser] [--log=PATH]      (tools/run.js lookout does this)
"""
import importlib.util
import json
import os
import sys

APP = os.path.dirname(os.path.abspath(__file__))
SIM = os.environ.get("LOOKOUT_SIM_SERVE") or os.path.normpath(os.path.join(APP, "..", "..", "..", "SchoolShit", "Semestr9", "KTE", "Project4", "simulator", "serve.py"))
sys.path.insert(0, os.path.join(APP, "..", "..", "engine", "server"))
import serve  # the engine's

argv, sys.argv = sys.argv, ["serve.py"]                    # (the simulator's module reads its port from argv at import)
spec = importlib.util.spec_from_file_location("lookout_sim_serve", SIM)
S = importlib.util.module_from_spec(spec)
spec.loader.exec_module(S)
sys.argv = argv
S.STATE = os.environ.get("LOOKOUT_STATE") or os.path.join(APP, "state")
try:                                                        # the photos of the world that is saved there (its host keeps the scenario in settings.json)
    with open(os.path.join(S.STATE, "settings.json"), encoding="utf-8") as f:
        S.photo_scn["key"] = json.load(f).get("scenario") or "winter"
except (OSError, ValueError):
    S.photo_scn["key"] = "winter"

PREFIXES = ("", "/appui/ref")


def sim_handler(h, path):
    """The simulator's handler class running on the engine's request: the same instance state, the path as the simulator names it."""
    a = object.__new__(S.H)
    a.__dict__ = h.__dict__
    a.path = "/api/" + h.path.split("/api/", 1)[1]
    return a


class Routes(dict):
    """The engine matches a route by its exact path; the gallery's file URLs have the scenario and the file name in them."""
    def get(self, key, default=None):
        method, _, path = key.partition(" ")
        for pre in PREFIXES:
            if path in (pre + "/api/photos", pre + "/api/photo") or path.startswith(pre + "/api/photo/"):
                return (lambda h, p: S.H.do_GET(sim_handler(h, p))) if method == "GET" else (lambda h, p: S.H.do_POST(sim_handler(h, p))) if method == "POST" else default
        return super().get(key, default)


def lan(h, path):
    h.send_json({"ips": S.lan_ips()})


make = serve.make_server
def make_server(*a, **k):
    httpd = make(*a, **k)
    httpd.routes = Routes(httpd.routes)
    httpd.routes["GET /lan.json"] = lan                  # the laptop's addresses, for the phone link and its QR code (the simulator's own lan_ips)
    return httpd
serve.make_server = make_server

if __name__ == "__main__":
    serve.main([APP] + sys.argv[1:])
