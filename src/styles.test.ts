import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

const getRuleBlock = (selector: string) => {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`));

  expect(match, `Expected CSS rule for ${selector}`).not.toBeNull();

  return match?.[1] ?? '';
};

describe('mini widget styles', () => {
  it('keeps mini mode transparent and visually minimal', () => {
    const miniBodyBlock = getRuleBlock('.is-mini-mode body');
    const miniWidgetBlock = getRuleBlock('.is-mini-mode .mini-widget');
    const baseMiniWidgetBlock = getRuleBlock('.mini-widget');

    expect(miniBodyBlock).toContain('background: transparent');
    expect(baseMiniWidgetBlock).toContain('position: relative');
    expect(miniWidgetBlock).toContain('border: 0');
    expect(miniWidgetBlock).toContain('box-shadow: none');
    expect(miniWidgetBlock).toContain('padding: 4px');
    expect(miniWidgetBlock).not.toContain('background: rgba(255, 244, 215, 0.94)');
    expect(miniWidgetBlock).not.toContain('box-shadow: 6px 6px 0 #c77738');
  });

  it('keeps mini time readable on light and dark backgrounds', () => {
    const miniTimeBlock = getRuleBlock('.is-mini-mode .mini-time');

    expect(miniTimeBlock).toContain('color: #fff4d7');
    expect(miniTimeBlock).toContain('text-shadow:');
    expect(miniTimeBlock).toContain('#3a2a1c');
    expect(miniTimeBlock).toContain('#ffffff');
  });

  it('keeps the model interactive and speech above the mini timer', () => {
    const cat = getRuleBlock('.pixel-cat');
    const frame = getRuleBlock('.is-mini-mode .mini-widget');
    const bubble = getRuleBlock('.is-mini-mode .mini-widget .cat-bubble');
    expect(cat).toContain('background: transparent');
    expect(cat).toContain('cursor: pointer');
    expect(frame).toContain('cursor: grab');
    expect(frame).toContain('height: 150px');
    expect(bubble).toContain('top: 0');
    expect(bubble).toContain('left: 50%');
    expect(getRuleBlock('.cat-model')).toContain('width: 100%');
    expect(getRuleBlock('.cat-svg')).toContain('width: 100%');
  });

  it('never captures clicks on the cursor companion or creates scrollbars', () => {
    expect(getRuleBlock('.cursor-buddy')).toContain('pointer-events: none');
    expect(getRuleBlock('.cursor-buddy')).toContain('width: 100vmin');
    expect(getRuleBlock('.cursor-buddy')).toContain('height: 100vmin');
    expect(getRuleBlock('.is-cursor-mode body')).toContain('overflow: hidden');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });
});
