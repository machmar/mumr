# Runs the heavy work (building, baking, pictures, long simulations) on a faster computer over ssh, and brings the results back.
# This computer only shows them: keep Blender open here for looking and for shaping by hand, never for a bake or a render.
#   py -3 desk.py blender <script.py> [--file kit-full.blend] [--get a.png b.glb ...] [-- args for the script]
#   py -3 desk.py node <script.js> [args]          py -3 desk.py test          (every Tumblekeep test)
#   py -3 desk.py get <file> ...                    py -3 desk.py ps            (what runs there now)          py -3 desk.py stop
#   py -3 desk.py show <file.blend>                 (on that computer's own screen, so Marek can watch there; a window that is open takes the new file by itself)
#   --name <word>: a folder of its own over there, so two chats never touch each other's files (default: main); its files stay between runs
# Paths are relative to this folder (tmp/a.py), or to the repo when they start with apps/. Every run first sends what changed here (about 2 s). A script runs with the
# repo as its folder; `import desk_blender` in it gives the graphics card, bakes and pictures. Files it makes come back only with --get.
# Needs an ssh host called "desktop" (~/.ssh/config; another name: set DESK_HOST) running Windows, with Blender 5.3 and Node.
import os, sys, subprocess, argparse, tarfile, io, json, time
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
HOST = os.environ.get('DESK_HOST', 'desktop'); BASE = 'C:/tumblekeep'
BLENDER = r'"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"'
SSH = ['ssh', '-o', 'BatchMode=yes', '-o', 'LogLevel=ERROR', '-o', 'ConnectTimeout=8', '-o', 'ServerAliveInterval=15', HOST]
SKIP = {'refs', '__pycache__', 'state', '.cert'}

def there(cmd, **kw): return subprocess.run(SSH + [cmd], **kw)
def rel(p):
    """a file as the repo knows it: from this folder, unless it starts with one of the repo's own (apps/...)"""
    full = os.path.join(REPO if p.startswith('apps/') else HERE, p)
    r = os.path.relpath(full, REPO).replace('\\', '/')
    if r.startswith('..'): sys.exit(f'{p} is outside the repo')
    return r
def files():
    for top in ('apps/tumblekeep', 'engine', 'node_modules', 'package.json', 'package-lock.json'):
        full = os.path.join(REPO, top)
        if os.path.isfile(full): yield top
        for d, ds, fs in os.walk(full):
            ds[:] = [x for x in ds if x not in SKIP]
            for f in fs:
                if not f.endswith(('.blend1', '.log')): yield os.path.relpath(os.path.join(d, f), REPO).replace('\\', '/')
def push(name):
    """sends the files that changed here since the last time (what the other side made itself is left alone)"""
    root = f'{BASE}/{name}'; note = os.path.join(os.environ.get('LOCALAPPDATA', HERE), 'Temp', f'tumblekeep-desk-{name}.json')
    if there(f'if exist "{root}\\apps" (exit 0) else (mkdir "{root}" & exit 3)'.replace('/', '\\')).returncode == 3 and os.path.exists(note): os.remove(note)
    old = json.load(open(note)) if os.path.exists(note) else {}
    now = {f: [os.path.getmtime(os.path.join(REPO, f)), os.path.getsize(os.path.join(REPO, f))] for f in files()}; new = [f for f in now if old.get(f) != now[f]]
    if not new: return
    p = subprocess.Popen(SSH + [f'C:\\Windows\\System32\\tar.exe -xf - -C "{root}"'], stdin=subprocess.PIPE)
    with tarfile.open(fileobj=p.stdin, mode='w|', format=tarfile.PAX_FORMAT) as t:
        for f in new: t.add(os.path.join(REPO, f), f, recursive=False)
    p.stdin.close()
    if p.wait(): sys.exit('desk: could not send the files')
    json.dump(now, open(note, 'w')); print(f'desk: sent {len(new)} files', flush=True)
def get(name, what):
    for f in map(rel, what):
        out = os.path.join(REPO, f); os.makedirs(os.path.dirname(out), exist_ok=True)
        if subprocess.run(['scp', '-q', '-o', 'BatchMode=yes', '-o', 'LogLevel=ERROR', f'{HOST}:{BASE}/{name}/{f}', out]).returncode: sys.exit(f'desk: {f} is not there')
        print('desk: got', f, flush=True)
        note = os.path.join(os.environ.get('LOCALAPPDATA', HERE), 'Temp', f'tumblekeep-desk-{name}.json')      # (so it is not sent straight back)
        if os.path.exists(note): n = json.load(open(note)); n[f] = [os.path.getmtime(out), os.path.getsize(out)]; json.dump(n, open(note, 'w'))
def stop(name):
    """ends this name's Blender over there, if one still runs (cutting the connection does not): only ever its own, known by the word desk:<name> in its command"""
    there(f'powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name=\'blender.exe\'\\" | ? {{ $_.CommandLine -match \'desk:{name}(\\s|$)\' }} | % {{ Stop-Process -Id $_.ProcessId -Force; \'desk: ended a run left over from before\' }}"')
def show(name, f):
    """puts a .blend that lies over there on that computer's own screen: in the window that is open there, or a new one"""
    src, base = f'{BASE}/{name}/{rel(f)}'.replace('/', '\\'), BASE.replace('/', '\\'); py = f'{BASE}/{name}/apps/tumblekeep/models/desk_show.py'.replace('/', '\\')
    if there(f'copy /y "{src}" "{base}\\show.tmp" >nul && move /y "{base}\\show.tmp" "{base}\\show.blend" >nul').returncode: sys.exit(f'desk: {f} is not there')
    if b'desk_show' in there('powershell -NoProfile -Command "(Get-CimInstance Win32_Process -Filter \\"name=\'blender.exe\'\\").CommandLine"', capture_output=True).stdout: return print('desk: the window there takes it by itself')
    # (a program started over ssh has no screen: a task of the signed-in user has, and is taken away again at once)
    there(f'(echo @start "" /max {BLENDER} --python "{py}")> "{base}\\show.cmd" & schtasks /create /tn tumblekeep-show /tr "{base}\\show.cmd" /sc once /st 00:00 /it /f >nul 2>&1 & schtasks /run /tn tumblekeep-show & ping -n 4 127.0.0.1 >nul & schtasks /delete /tn tumblekeep-show /f >nul')
def main():
    sys.stdout.reconfigure(encoding='utf8')
    argv = sys.argv[1:]; extra = []
    if '--' in argv: i = argv.index('--'); argv, extra = argv[:i], argv[i + 1:]
    a = argparse.ArgumentParser(); a.add_argument('do', choices=['blender', 'node', 'test', 'get', 'ps', 'stop', 'show']); a.add_argument('what', nargs='*'); a.add_argument('--file'); a.add_argument('--get', nargs='*', default=[]); a.add_argument('--name', default='main')
    o = a.parse_args(argv); root = f'{BASE}/{o.name}'.replace('/', '\\'); t = time.time()
    if o.do == 'ps': return there('tasklist | findstr /i "blender.exe node.exe" & nvidia-smi --query-gpu=name,utilization.gpu,memory.used --format=csv,noheader').returncode
    if o.do == 'get': return get(o.name, o.what)
    if o.do == 'stop': return stop(o.name)
    if o.do == 'show': push(o.name); return show(o.name, o.what[0])
    push(o.name)
    if o.do == 'blender': stop(o.name); cmd = f'{BLENDER} -b {rel(o.file) if o.file else "--factory-startup"} --python-exit-code 1 --python-use-system-env -P {rel(o.what[0])} -- ' + ' '.join(extra + [f'desk:{o.name}'])
    elif o.do == 'node': cmd = f'node {rel(o.what[0])} ' + ' '.join(o.what[1:] + extra)
    else: cmd = 'powershell -NoProfile -Command "node --test --test-reporter=spec (Get-ChildItem apps\\tumblekeep\\*.test.js).FullName | Select-String \'ℹ (pass|fail)|✖|Error\'"'
    r = subprocess.Popen(SSH + [f'chcp 65001 >nul & cd /d {root} && set PYTHONUNBUFFERED=1&& {cmd}'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding='utf8', errors='replace')
    for l in r.stdout:
        if not any(x in l for x in ('HIPEW', 'Saved: ', 'Fra:', '| Rendering', '| Sample')): print(l, end='', flush=True)
    code = r.wait(); print(f'desk: {"done" if not code else f"FAILED ({code})"} in {time.time() - t:.0f} s', flush=True)
    if not code and o.get: get(o.name, o.get)
    return code
if __name__ == '__main__': sys.exit(main())
