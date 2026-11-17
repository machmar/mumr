// The phone's sizes, shared by the drawing (appui/canvas.js), the page (draw/phone3d.js) and the touch logic: ONE place. Layout units are 360 x 780 (the app's CSS px in a phone
// 360 wide); the texture is 3x. The numbers are the simulator app's own (simulator/app.html): the header is 34 px of top padding (the embedded look) + the title line 19 x 1.1 + 3 + the
// sub line 12 x 1.42 + 12; the tab bar is 1 + 7 + the 22 px icon + 2 + the label 10.5 x 1.42 + 8.
export const LW = 360, LH = 780, TEX = [1080, 2340];
export const TOP = 34 + 19 * 1.1 + 3 + 12 * 1.42 + 12;           // 86.94: where the app's scrolling area begins
export const TAB_H = 1 + 7 + 22 + 2 + 10.5 * 1.42 + 8;           // 54.91
export const VIEW_H = LH - TOP - TAB_H;                          // 638.15: the scrolling area
export const TABS = [['live', 'Live'], ['feed', 'Feed'], ['birds', 'Birds'], ['insights', 'Insights'], ['device', 'Device']];
export const FANS = [['-1', 'Auto'], ['1', 'On'], ['0', 'Off']];
