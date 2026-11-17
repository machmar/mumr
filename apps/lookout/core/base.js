/* Lookout simulator core: shared basics. Plain script, no DOM; loads in the browser (window.Lookout) and in Node.
   rng: seeded PRNG. sky: sun position, sunrise and sunset for the site. weather: scenario days -> conditions at any time. */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});

  /* ---------------- random ---------------- */
  L.rng = function (seed) {
    let s = seed >>> 0 || 1;
    const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.gauss = () => { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.weighted = (items, w) => { let t = 0; for (const x of items) t += w(x); let k = r() * t; for (const x of items) { k -= w(x); if (k <= 0) return x; } return items[items.length - 1]; };
    r.getState = () => s; r.setState = (v) => { s = v >>> 0; };   // so a saved world goes on with the same numbers (persist.js)
    r.poisson = (lam) => { if (lam <= 0) return 0; if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * r.gauss())); let k = 0, p = 1; const e = Math.exp(-lam); do { k++; p *= r(); } while (p > e); return k - 1; };
    return r;
  };
  L.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  L.lerp = (a, b, t) => a + (b - a) * t;
  L.smooth = (t) => t * t * (3 - 2 * t);

  /* ---------------- sky (NOAA-style low-precision solar position) ---------------- */
  const rad = Math.PI / 180;
  L.sky = {
    /* t: sim seconds since 00:00 local of day 0; doy0: day of year of day 0 */
    sun(site, doy, hourLocal) {
      const gam = 2 * Math.PI / 365 * (doy - 1 + (hourLocal - 12) / 24);
      const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(gam) - 0.032077 * Math.sin(gam) - 0.014615 * Math.cos(2 * gam) - 0.040849 * Math.sin(2 * gam));
      const decl = 0.006918 - 0.399912 * Math.cos(gam) + 0.070257 * Math.sin(gam) - 0.006758 * Math.cos(2 * gam) + 0.000907 * Math.sin(2 * gam) - 0.002697 * Math.cos(3 * gam) + 0.00148 * Math.sin(3 * gam);
      const tst = hourLocal * 60 + eqt + 4 * site.lon - 60 * site.tz_hours;
      const ha = (tst / 4 - 180) * rad;
      const lat = site.lat * rad;
      const cz = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
      const elev = Math.asin(L.clamp(cz, -1, 1)) / rad;
      const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / rad + 180) % 360;
      return { elev, az };
    },
    /* sunrise / sunset in local hours (sun centre at -0.833 deg) */
    riseSet(site, doy) {
      let rise = 6, set = 18;
      for (let h = 0; h < 24; h += 0.05) {
        const a = L.sky.sun(site, doy, h).elev, b = L.sky.sun(site, doy, h + 0.05).elev;
        if (a < -0.833 && b >= -0.833) rise = h + 0.05 * (-0.833 - a) / (b - a);
        if (a >= -0.833 && b < -0.833) set = h + 0.05 * (a + 0.833) / (a - b);
      }
      return { rise, set };
    },
    /* outdoor illuminance, lux, under a cloud fraction 0..1 */
    lux(elev, cloud) {
      if (elev < -6) return 0.1;
      if (elev < 0) return 3 + 400 * (elev + 6) / 6 * (1 - 0.6 * cloud);
      const clear = 120000 * Math.pow(Math.sin(elev * rad), 1.15) + 400;
      return clear * (1 - 0.75 * cloud);
    },
    /* direct sun on a surface, W/m2 (for the roof) */
    irradiance(elev, cloud) { return elev <= 0 ? 0 : 1000 * Math.sin(elev * rad) * (1 - 0.8 * cloud); },
  };

  /* ---------------- weather scenarios ---------------- */
  // each day: tmin (at sunrise), tmax (14:00), cloud 0..1, wind m/s mean, gust factor, rain/snow windows [h0, h1, kind, intensity 0..1]
  L.SCENARIOS = {
    winter: { name: 'Winter week (January)', start: { y: 2027, m: 1, d: 11 }, season: 'winter', ground: 'snow',
      days: [
        { tmin: -3, tmax: 2, cloud: 0.7, wind: 3, gust: 1.6, precip: [[13, 15.5, 'snow', 0.4]] },
        { tmin: -5, tmax: 0, cloud: 0.4, wind: 2, gust: 1.5, precip: [] },
        { tmin: -12, tmax: -4, cloud: 0.1, wind: 1.5, gust: 1.4, precip: [] },
        { tmin: -8, tmax: -2, cloud: 0.3, wind: 4, gust: 1.8, precip: [] },
        { tmin: -2, tmax: 3, cloud: 0.9, wind: 6, gust: 2.0, precip: [[9, 12, 'snow', 0.6]] },
        { tmin: 0, tmax: 4, cloud: 0.95, wind: 5, gust: 1.8, precip: [[7, 10, 'rain', 0.5], [15, 17, 'rain', 0.3]] },
        { tmin: -6, tmax: -1, cloud: 0.2, wind: 2, gust: 1.5, precip: [] },
      ] },
    spring: { name: 'Spring week (April)', start: { y: 2027, m: 4, d: 19 }, season: 'spring', ground: 'grass',
      days: [
        { tmin: 4, tmax: 15, cloud: 0.4, wind: 3, gust: 1.6, precip: [] },
        { tmin: 6, tmax: 13, cloud: 0.8, wind: 4, gust: 1.7, precip: [[11, 14, 'rain', 0.5]] },
        { tmin: 2, tmax: 17, cloud: 0.2, wind: 2, gust: 1.5, precip: [] },
        { tmin: 7, tmax: 19, cloud: 0.3, wind: 2, gust: 1.5, precip: [] },
        { tmin: 8, tmax: 14, cloud: 0.9, wind: 6, gust: 2.0, precip: [[6, 9, 'rain', 0.7]] },
        { tmin: 5, tmax: 16, cloud: 0.5, wind: 3, gust: 1.6, precip: [] },
        { tmin: 3, tmax: 18, cloud: 0.1, wind: 2, gust: 1.4, precip: [] },
      ] },
    summer: { name: 'Heat wave (July)', start: { y: 2027, m: 7, d: 12 }, season: 'summer', ground: 'grass',
      days: [
        { tmin: 17, tmax: 30, cloud: 0.2, wind: 2, gust: 1.5, precip: [] },
        { tmin: 19, tmax: 34, cloud: 0.05, wind: 1.5, gust: 1.4, precip: [] },
        { tmin: 21, tmax: 37, cloud: 0.0, wind: 1, gust: 1.3, precip: [] },
        { tmin: 22, tmax: 38, cloud: 0.1, wind: 1.5, gust: 1.4, precip: [[17, 18.5, 'rain', 0.9]] },
        { tmin: 18, tmax: 29, cloud: 0.5, wind: 4, gust: 1.8, precip: [] },
        { tmin: 15, tmax: 26, cloud: 0.4, wind: 3, gust: 1.6, precip: [] },
        { tmin: 16, tmax: 31, cloud: 0.1, wind: 2, gust: 1.5, precip: [] },
      ] },
    autumn: { name: 'Wet autumn week (October)', start: { y: 2027, m: 10, d: 18 }, season: 'autumn', ground: 'leaves',
      days: [
        { tmin: 6, tmax: 12, cloud: 0.9, wind: 5, gust: 1.9, precip: [[8, 13, 'rain', 0.6]] },
        { tmin: 4, tmax: 11, cloud: 0.7, wind: 4, gust: 1.7, precip: [[16, 19, 'rain', 0.4]] },
        { tmin: 2, tmax: 13, cloud: 0.3, wind: 2, gust: 1.5, precip: [] },
        { tmin: 3, tmax: 10, cloud: 0.95, wind: 8, gust: 2.2, precip: [[0, 24, 'rain', 0.5]] },
        { tmin: 5, tmax: 12, cloud: 0.8, wind: 5, gust: 1.8, precip: [[10, 12, 'rain', 0.3]] },
        { tmin: 1, tmax: 9, cloud: 0.2, wind: 2, gust: 1.5, precip: [] },
        { tmin: -1, tmax: 8, cloud: 0.1, wind: 1.5, gust: 1.4, precip: [] },
      ] },
  };

  L.dayOfYear = (y, m, d) => { const t0 = Date.UTC(y, 0, 1), t = Date.UTC(y, m - 1, d); return Math.round((t - t0) / 86400000) + 1; };

  L.Weather = class {
    constructor(scn, site, rnd) {
      this.scn = scn; this.site = site; this.rnd = rnd;
      this.doy0 = L.dayOfYear(scn.start.y, scn.start.m, scn.start.d);
      this.gustState = 0; this.manual = null; // manual: { kind, intensity, until }
      this.rs = scn.days.map((_, i) => L.sky.riseSet(site, this.doy0 + i));
    }
    day(i) { return this.scn.days[((i % this.scn.days.length) + this.scn.days.length) % this.scn.days.length]; }
    riseSet(i) { const k = ((i % this.rs.length) + this.rs.length) % this.rs.length; return this.rs[k]; }
    /* air temperature: min at sunrise, max at 14:00, cosine between, cooling to the next day's min */
    temp(t) {
      const di = Math.floor(t / 86400), h = (t / 3600) % 24;
      const d = this.day(di), dn = this.day(di + 1), dp = this.day(di - 1), rs = this.riseSet(di);
      if (h < rs.rise) { const a = (h + 24 - 14) / (rs.rise + 24 - 14); return L.lerp(dp.tmax, d.tmin, L.smooth(a)); }
      if (h < 14) return L.lerp(d.tmin, d.tmax, L.smooth((h - rs.rise) / (14 - rs.rise)));
      const a = (h - 14) / (24 + this.riseSet(di + 1).rise - 14);
      return L.lerp(d.tmax, dn.tmin, L.smooth(a));
    }
    /* step the gust process (Ornstein-Uhlenbeck, tau 4 s) */
    step(dt) {
      const a = Math.exp(-dt / 4);
      this.gustState = this.gustState * a + Math.sqrt(1 - a * a) * this.rnd.gauss();
    }
    at(t) {
      const di = Math.floor(t / 86400), h = (t / 3600) % 24;
      const d = this.day(di), rs = this.riseSet(di);
      let precip = null, intensity = 0;
      for (const [h0, h1, kind, k] of d.precip) if (h >= h0 && h < h1) { precip = kind; intensity = k; }
      if (this.manual && t < this.manual.until) { precip = this.manual.kind; intensity = this.manual.intensity; }
      const cloud = precip ? Math.max(d.cloud, 0.9) : d.cloud;
      const sun = L.sky.sun(this.site, this.doy0 + di, h);
      const wind = Math.max(0, d.wind * (1 + 0.35 * Math.sin(t / 3600 * 0.7 + di)) + d.wind * (d.gust - 1) * Math.max(0, this.gustState));
      return { day: di, hour: h, temp: this.temp(t), cloud, wind, precip, intensity, sunElev: sun.elev, sunAz: sun.az,
               lux: L.sky.lux(sun.elev, cloud), irradiance: L.sky.irradiance(sun.elev, cloud), rise: rs.rise, set: rs.set,
               tmin: d.tmin, tmax: d.tmax, tminNext: this.day(di + 1).tmin, ground: this.scn.ground, season: this.scn.season };
    }
    dateOf(t) {
      const di = Math.floor(t / 86400);
      const dt = new Date(Date.UTC(this.scn.start.y, this.scn.start.m - 1, this.scn.start.d + di));
      return dt;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
