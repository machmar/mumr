// (step 2 fills this in) the phone app's iframe
export function createPhoneApp() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 8, height: 16 });
  return { canvas, lay: { w: 360, h: 780, buttons: [] }, drawn: 0, update() {}, press() {}, scroll() {}, wheel() {} };
}
