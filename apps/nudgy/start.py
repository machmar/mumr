"""Nudgy's start script: the engine's server (engine/server/serve.py) plus GET /networks.json, the trained networks the page offers
(the files in apps/nudgy/networks/, copied from Project2 by tools/sync-core.js; the page fetches networks/<name> itself).

    py -3 apps/nudgy/start.py [port] [--http] [--no-browser] [--log=PATH]      (tools/run.js nudgy does this)
"""
import os
import sys

APP = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(APP, "..", "..", "engine", "server"))
import serve  # the engine's


def networks(h, path):
    d = os.path.join(APP, "networks")
    h.send_json(sorted(f for f in os.listdir(d) if f.endswith(".json")) if os.path.isdir(d) else [])


make = serve.make_server
def make_server(*a, **k):
    httpd = make(*a, **k)
    httpd.routes["GET /networks.json"] = networks
    return httpd
serve.make_server = make_server

if __name__ == "__main__":
    serve.main([APP] + sys.argv[1:])
