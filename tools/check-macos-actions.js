// Loaded by the isolated macOS test process. Never imported by the app.
// Inspect the actual graphics buffer, not just button labels or pose names.
(() => {
  const stage = () => document.querySelector('.turntable canvas.cat-model');
  const buttons = () => Array.from(document.querySelectorAll('.action-grid button'));
  const keys = ['sit', 'walk', 'run', 'paw', 'other-paw', 'both',
    'drag', 'dizzy', 'pet', 'sleep', 'stretch', 'fish'];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const images = new Set();
  const read = () => {
    const c = stage();
    if (!c || c.dataset.renderer !== 'cpu' || c.width < 300) throw Error('No software 3D stage');
    const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let dark = 0, ginger = 0, clear = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) { clear++; continue; }
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r < 143 && g < 123 && b < 117) dark++;
      if (r > 157 && r - g > 36 && g - b > 26 && b < 174) ginger++;
    }
    if (dark < 500 || ginger < 100 || clear < 500) throw Error('Missing calico pixels');
    return c.toDataURL('image/png');
  };
  let firstRun;
  window.sukiCheck = {
    select(index) {
      const choices = buttons();
      if (choices.length !== keys.length || !choices[index]) throw Error('Missing action controls');
      choices[index].click();
      return keys[index];
    },
    verify(index) {
      const canvas = stage();
      const pose = keys[index];
      if (!canvas || canvas.dataset.pose !== pose || buttons()[index].getAttribute('aria-pressed') !== 'true') {
        throw Error('Selection did not reach the 3D stage: ' + pose);
      }
      const picture = read();
      if (images.has(picture)) throw Error('Duplicate pose: ' + pose);
      images.add(picture);
      if (pose === 'run') firstRun = picture;
      return pose;
    },
    verifyRun() {
      if (!firstRun) throw Error('Missing first run sample');
      const changed = read() !== firstRun;
      if (!changed && !reduced()) throw Error('Static running pose with motion enabled');
      return JSON.stringify({ changed, reduced: reduced(), visibility: document.visibilityState });
    },
    count: () => images.size,
  };
  document.querySelector('.gallery-link').click();
  return JSON.stringify({ reduced: reduced(), visibility: document.visibilityState, poses: keys.length });
})()
