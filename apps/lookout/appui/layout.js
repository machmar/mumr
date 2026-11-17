// The phone's sizes and strings, shared by every tab (appui/canvas.js) and by the touch logic: ONE place (DESIGN.md 7). Layout units are 360 x 780; the texture is 3x.
export const LW = 360, LH = 780, TAB_H = 58, TOP = 72, TEX = [1080, 2340];
export const TABS = [['live', 'Live'], ['feed', 'Feed'], ['birds', 'Birds'], ['insights', 'Insights'], ['device', 'Device']];
export const LIVE_H = 860;                                  // how far the Live list reaches (px of layout) before the tab bar
export const LEVELS = { all: null, food: ['food'], alarm: ['alarm'], sound: ['sound'], device: ['device', 'info'] };
export const FILTERS = [['all', 'All'], ['food', 'Food'], ['alarm', 'Alarms'], ['sound', 'Sounds'], ['device', 'Device']];
export const FANS = [['-1', 'Auto'], ['1', 'On'], ['0', 'Off']];
export const STR = {
  feedEmpty: ['Nothing yet', 'Notifications from the feeder appear here.'], caughtUp: ['All caught up', 'New notifications from the feeder appear here.'], noneOfKind: ['Nothing of this kind', 'Try another filter.'],
  batteryCare: 'Keeps the phone between 40 and 80 % so its battery lasts longer in the warm bay.', footer: 'Lookout L1 · school project (KTE). Everything stays on your Wi-Fi: no account, no cloud.',
  sending: 'Sending to the feeder…', confirmed: '✓  Feeder confirmed', noAnswer: 'No answer from the feeder',
};
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
