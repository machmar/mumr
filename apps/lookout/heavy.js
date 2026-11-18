// The page's slow jobs (the phone's and the instrument board's rasters, the console face's redraw) each stall a headset for tens of milliseconds:
// never two in a row, so that each costs one late frame instead of a run of them. ok(now): may one start now; mark(now): one has started.
export const heavy = {
  at: -1e9,
  ok(now, gap = 200) { return now - this.at >= gap; },
  mark(now) { this.at = now; },
};
