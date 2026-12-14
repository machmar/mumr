// Run an app by name, or list the apps.
//   node tools/run.js                         the apps in apps/ and their titles
//   node tools/run.js cube                    headsets: https://<PC>:8443/
//   node tools/run.js cube --http             this PC only, port 8766 (two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40)
//   node tools/run.js cube 8770 --http --no-browser --log=none      everything after the name goes to engine/server/serve.py
//   node tools/run.js webcam                  only the webcam calibration: the browser opens it, the camera starts, the mode opens (apps/webcam)
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..'), APPS = path.join(ROOT, 'apps');
const apps = () => fs.readdirSync(APPS).filter((d) => fs.existsSync(path.join(APPS, d, 'mumr.json')));

function main(argv) {
  const [name, ...rest] = argv;
  if (!name) {
    for (const d of apps()) console.log(`${d.padEnd(20)} ${JSON.parse(fs.readFileSync(path.join(APPS, d, 'mumr.json'), 'utf8')).title || ''}`);
    return;
  }
  if (!apps().includes(name)) { console.error(`No app "${name}" in apps/. The apps: ${apps().join(', ')}`); process.exit(2); }
  if (rest.includes('--http') && !rest.some((a) => /^\d+$/.test(a))) rest.unshift('8766');
  const [cmd, pre] = process.platform === 'win32' ? ['py', ['-3']] : ['python3', []];
  // an app with its own start script (it calls the engine's serve with routes of its own, as apps/lookout/start.py) is started by that
  const own = path.join(APPS, name, 'start.py');
  const child = spawn(cmd, [...pre, ...(fs.existsSync(own) ? [own, ...rest] : [path.join(ROOT, 'engine', 'server', 'serve.py'), path.join(APPS, name), ...rest])], { stdio: 'inherit' });
  // the webcam calibration (apps/webcam): where a phone opens the calibration screen, for a laptop's own webcam
  if (name === 'webcam') {
    // (a home network's address first: a VPN's (100.64.0.0/10 and the like) is not where the phone is)
    const v4 = Object.values(os.networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal);
    const ip = v4.find((a) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) || v4[0], port = rest.find((a) => /^\d+$/.test(a)) || '8443';
    setTimeout(() => console.log(`\n  Webcam calibration. A laptop's own webcam: on the page choose "Marks and flashes on: another screen", and on a phone open\n    ${rest.includes('--http') ? 'http' : 'https'}://${ip ? ip.address : '<this PC>'}:${port}/mumr/webcam/calscreen.html\n`), 1500);
  }
  child.on('exit', (code) => process.exit(code === null ? 1 : code));
  process.on('SIGINT', () => child.kill('SIGINT'));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { apps };
