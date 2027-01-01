// Entering mixed reality (or VR: mode), and the XR calls the plain modules need (an ES module; the page gives it THREE's renderer).
//
//   const xr = await enterXR({ renderer, life, onReset, onEnd, onVisibility, features, mode, rate, hands })   hands: false = controllers only (?hands=off); mode: 'immersive-ar' (default) or 'immersive-vr' (blind.js mode); rate: pictures a second to ask for (the headset's own choice without it)
//   xr.mode, xr.blind         blind: this player cannot see the room (the session is opaque), whatever was asked for
//   xr.session, xr.refSpace, xr.features (what the browser granted), xr.select (inputSource -> pinching, from select events)
//   xr.anchorIO(storageKey)   the io for anchor.js Keeper (persistent anchor by its handle in localStorage; on a PC headset the Guardian area: blind.js)
//   xr.frame                  the current XRFrame: set it at the start of every frame callback (anchors can only be made inside one)
//   xr.shared                 the probe of the 'shared' reference space: { state, uuid } (see docs/NOTES.md, Answers 4)
//   xr.sharedFrame()          the shared space as an align.js frame in this headset's floor plan (null until it has a UUID)
//
// Every step goes to the life log, so a run on the headset says what the browser offered.
const M = () => globalThis.MUMR;
const OPTIONAL = ['hand-tracking', 'anchors', 'plane-detection', 'mesh-detection', 'body-tracking', 'shared'];

export async function enterXR({ renderer, life = () => {}, onReset = () => {}, onEnd = () => {}, onVisibility = () => {}, features = OPTIONAL, mode = 'immersive-ar', rate = 0, hands = true } = {}) {
  // (hands off: a headset that guesses fingers while its controllers are held, as the Steam Frame does, then gives the controllers)
  const want = (mode === 'immersive-vr' ? features.concat('bounded-floor') : features).filter((f) => hands || f !== 'hand-tracking');       // (the Guardian area: what a line-up is kept against without anchors)
  const tries = [
    { requiredFeatures: ['local-floor'], optionalFeatures: want },
    { requiredFeatures: ['local-floor'], optionalFeatures: want.filter((f) => f !== 'shared' && f !== 'mesh-detection' && f !== 'body-tracking') },
    { requiredFeatures: ['local-floor'], optionalFeatures: hands ? ['hand-tracking'] : [] },
  ];
  let session = null, err = null;
  for (const init of tries) { try { session = await navigator.xr.requestSession(mode, init); break; } catch (e) { err = e; life(`xr: refused with ${init.optionalFeatures.join(', ')}: ${e && e.message ? e.message : e}`); } }
  if (!session) throw err || new Error(`no ${mode} session`);
  // VR on a PC draws into the plain base layer. THREE takes a projection layer wherever the browser has them (renderState.layers), and on the Rift S in
  // Edge not one picture came (Tumblekeep, 2026-12-31); the plain layer is what the WebXR samples use there. It only asks renderState this one thing.
  const layers = !!(session.renderState && session.renderState.layers !== undefined);
  if (mode === 'immersive-vr' && layers) Object.defineProperty(session, 'renderState', { configurable: true, value: { layers: undefined } });
  life(`xr: ${mode}, the browser ${layers ? 'has' : 'has no'} projection layers${mode === 'immersive-vr' && layers ? ': the plain layer is used' : ''}`);
  renderer.xr.setReferenceSpaceType('local-floor');
  try { await renderer.xr.setSession(session); } catch (e) { session.end().catch(() => {}); throw e; }       // (left open, the browser would refuse every later one)
  if (rate && session.updateTargetFrameRate && Array.from(session.supportedFrameRates || []).includes(rate)) session.updateTargetFrameRate(rate).catch((e) => life(`xr: ${rate} pictures a second refused: ${e && e.message ? e.message : e}`));
  const xr = { session, refSpace: renderer.xr.getReferenceSpace(), features: Array.from(session.enabledFeatures || []), select: new Map(), frame: null,
    mode, blind: session.environmentBlendMode === 'opaque', shared: { state: 'not asked', uuid: null }, sharedSpace: null };
  life(`xr: ${mode} session started, blend mode ${session.environmentBlendMode || 'unknown'}${xr.blind ? ' (this player cannot see the room)' : ''}; features ${xr.features.join(', ') || '(the browser does not say)'}`);
  session.addEventListener('selectstart', (e) => xr.select.set(e.inputSource, true));
  session.addEventListener('selectend', (e) => xr.select.set(e.inputSource, false));
  session.addEventListener('visibilitychange', () => { life(`xr: ${session.visibilityState}`); onVisibility(session.visibilityState); });
  session.addEventListener('end', () => { life(`xr: session ended (${session.visibilityState || 'visibility unknown'})`); onEnd(); });
  if (xr.refSpace && xr.refSpace.addEventListener) {
    xr.refSpace.addEventListener('reset', (ev) => {
      const t = ev && ev.transform;
      if (t) life(`xr: reset height ${Math.round(t.position.y * 100)} cm (up), position ${Math.round(t.position.x * 100)}, ${Math.round(t.position.z * 100)} cm`);
      onReset(t ? M().align.frameFromPose(t.position, t.orientation) : null);
    });
  }
  probeShared(xr, life);

  const poseOf = (space) => {
    const p = xr.frame && space ? xr.frame.getPose(space, xr.refSpace) : null;
    if (!p) return null;
    const m = p.transform.matrix;
    return { x: m[12], y: -m[14], yaw: Math.atan2(-m[2], m[0]) };
  };
  // (a headset with no camera view and no lasting anchors, i.e. on a PC: the Guardian area is what stays where it is between sessions)
  const lasting = xr.features.includes('anchors') && !!session.restorePersistentAnchor, areaOnly = xr.blind && !lasting;
  if (areaOnly) session.requestReferenceSpace('bounded-floor').then((s) => { xr.area = s; life(`xr: play area with ${s.boundsGeometry ? s.boundsGeometry.length : 0} corners`); }, (e) => life(`xr: no play area (${e && e.message ? e.message : e}): the line-up is not kept`));
  xr.anchorIO = (key = 'mumr.anchor') => (areaOnly ? M().blind.areaIO({
    space: () => { const id = xr.area ? M().blind.areaId(xr.area.boundsGeometry) : null; return id ? { id } : null; },
    pose: () => poseOf(xr.area), store: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }, key: `${key}.area`,
    visible: () => !session.visibilityState || session.visibilityState === 'visible', now: () => performance.now(), life,
  }) : {
    supported: lasting,
    stored: () => { try { return localStorage.getItem(key); } catch (e) { return null; } },
    store: (uuid) => { try { localStorage.setItem(key, uuid); } catch (e) { /* not kept */ } },
    restore: (uuid) => session.restorePersistentAnchor(uuid),
    create: () => (xr.frame && xr.frame.createAnchor ? xr.frame.createAnchor(new XRRigidTransform(), xr.refSpace) : Promise.reject(new Error('no frame'))),
    persist: (a) => (a.requestPersistentHandle ? a.requestPersistentHandle() : Promise.resolve(null)),
    pose: (a) => poseOf(a && a.anchorSpace),
    visible: () => !session.visibilityState || session.visibilityState === 'visible',
    now: () => performance.now(),
    life,
  });
  // The headset's own room setup (Quest: Space Setup), as Nudgy's Room setup button did. The browser allows it once in a session; after that the
  // way is to leave mixed reality and come back. -> 'started' | 'used' (once already: leave and come back) | 'none' (this browser has none)
  xr.roomUsed = false;
  xr.roomSetup = () => {
    if (!session.initiateRoomCapture) return 'none';
    if (xr.roomUsed) return 'used';
    xr.roomUsed = true;
    try { Promise.resolve(session.initiateRoomCapture()).then(() => life('xr: room setup done'), (e) => life(`xr: room setup: ${e && e.message ? e.message : e}`)); } catch (e) { life(`xr: room setup: ${e && e.message ? e.message : e}`); }
    life('xr: room setup started');
    return 'started';
  };
  xr.sharedFrame = () => {
    if (!xr.sharedSpace || !xr.shared.uuid || !xr.frame) return null;
    const p = xr.frame.getPose(xr.sharedSpace, xr.refSpace);
    return p ? M().align.fromPose(p.transform.position, p.transform.orientation) : null;
  };
  return xr;
}

// Does this browser offer a space that headsets in one room share? (Quest Browser: behind the flag "WebXR experiments")
function probeShared(xr, life) {
  const S = xr.shared;
  if (!xr.features.includes('shared')) { S.state = 'not granted (not in enabledFeatures)'; life(`xr: shared space: ${S.state}`); return; }
  S.state = 'asked';
  let req;
  try { req = xr.session.requestReferenceSpace('shared'); } catch (e) { S.state = `refused: ${e && e.name ? e.name : e}`; life(`xr: shared space: ${S.state}`); return; }
  req.then((space) => {
    xr.sharedSpace = space; S.state = 'granted';
    life(`xr: shared space granted (uuid ${space.uuid || 'not yet'})`);
    if (space.addEventListener) space.addEventListener('reset', () => life(`xr: shared space reset (uuid ${space.uuid || 'none'})`));
    const t0 = performance.now(), poll = setInterval(() => {
      if (space.uuid) { S.uuid = space.uuid; life(`xr: shared space uuid ${space.uuid} after ${Math.round(performance.now() - t0)} ms`); clearInterval(poll); }
      else if (performance.now() - t0 > 15000) { life('xr: shared space has no uuid after 15 s'); clearInterval(poll); }
    }, 500);
  }, (e) => { S.state = `refused: ${e && e.name ? e.name : e}`; life(`xr: shared space: ${S.state}`); });
}
