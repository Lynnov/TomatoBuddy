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
  // After checking Suki on a fresh profile, choose the built-in blue and
  // white cat from the same list a user sees. A fallback calico must fail.
  async function checkTutu() {
    const until = async (label, condition) => {
      const limit = performance.now() + 10000;
      do {
        const hit = condition();
        if (hit) return hit;
        await new Promise(resolve => setTimeout(resolve, 100));
      } while (performance.now() < limit);
      throw Error('Timed out waiting for ' + label);
    };
    const waitFor = selector => until(selector, () => document.querySelector(selector));
    const painted = (target, pose) => until('painted Tutu ' + target + ' ' + (pose || ''), () => {
      const c = document.querySelector(target + ' canvas[data-companion="tutu"][data-renderer="cpu"]');
      if (!c || (pose && c.dataset.pose !== pose) || c.width < 50 || c.height < 50) return;
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let grey = 0, white = 0, clear = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) { clear++; continue; }
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
        if (g > 42 && g < 155 && Math.max(r,g,b) - Math.min(r,g,b) < 46) grey++;
        if (g > 182 && r > 192 && b > 170) white++;
      }
      const area = pixels.length / 4;
      return grey > area * .04 && white > area * .012 && clear > area * .10 && c;
    });
    (await waitFor('.app-header [aria-label="返回"]')).click();
    (await waitFor('.pet-launcher')).click();
    const option = await waitFor('.pet-cards button[aria-label="切换到图图"]:not(:disabled)');
    const cards = Array.from(document.querySelectorAll('.pet-cards button'));
    if (cards.length !== 8 || cards[1] !== option) throw Error('Expected Tutu second among eight built-in companions');
    const img = option.querySelector('img');
    await until('Tutu avatar', () => img.complete && img.naturalWidth > 0);
    option.click();
    await painted('.pixel-cat[aria-label="摸摸图图"]');
    (await waitFor('.cursor-switch[aria-checked="false"]')).click();
    await waitFor('.cursor-buddy canvas[data-companion="tutu"]');
    await new Promise(resolve => setTimeout(resolve, 180));
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, clientY: 450 }));
    await painted('.cursor-buddy:not([hidden])');
    (await waitFor('.cursor-switch[aria-checked="true"]')).click();
    (await waitFor('.gallery-link')).click();
    await painted('.turntable', 'sit');
    const poses = new Set();
    for (const index of [5, 9]) {
      const pose = window.sukiCheck.select(index);
      await until(pose + ' selection', () => buttons()[index].getAttribute('aria-pressed') === 'true');
      await new Promise(resolve => setTimeout(resolve, 650));
      const canvas = await painted('.turntable', pose);
      poses.add(canvas.toDataURL('image/png'));
    }
    if (poses.size !== 2) throw Error('Both Tutu poses showed the same pixels');
  }
  window.sukiCheck = {
    tutuStatus: 'pending',
    startTutu() {
      checkTutu().then(() => this.tutuStatus = 'passed', e => this.tutuStatus = 'failed: ' + e.message);
      return true;
    },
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
