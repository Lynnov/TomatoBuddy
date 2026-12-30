import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import tauriConfig from '../../src-tauri/tauri.conf.json';
import macConfig from '../../src-tauri/tauri.macos.conf.json';

const tauriRoot = join(process.cwd(), 'src-tauri');

function readCapability(identifier: string) {
  const capabilityPath = join(tauriRoot, 'capabilities', `${identifier}.json`);
  return JSON.parse(readFileSync(capabilityPath, 'utf8')) as { permissions: string[]; windows: string[] };
}

describe('tauri config', () => {
  it('reserves one stable Windows class for the timer across builds and install directories', () => {
    const windows = tauriConfig.app.windows;
    const timer = windows.find(window => window.label === 'main');
    const className = `${tauriConfig.identifier}.timer`;
    expect(timer).toHaveProperty('windowClassname', className);
    expect(windows.filter(window => window.windowClassname === className)).toHaveLength(1);
  });

  it('ships the macOS icons and enables transparent desktop companions', () => {
    expect(tauriConfig.app.macOSPrivateApi).toBe(true);
    expect(macConfig.bundle.macOS.minimumSystemVersion).toBe('13.0');
    for (const icon of macConfig.bundle.icon) {
      const data = readFileSync(join(tauriRoot, icon));
      expect(data.subarray(0, 4).toString('hex')).toBe(icon.endsWith('.icns') ? '69636e73' : '89504e47');
    }
  });

  it('allows a transparent undecorated mini widget window', () => {
    const window = tauriConfig.app.windows[0];

    expect(window.transparent).toBe(true);
    expect(window.decorations).toBe(false);
    expect('minWidth' in window).toBe(false);
    expect('minHeight' in window).toBe(false);
  });

  it('allows window commands needed by full and mini modes', () => {
    const capability = readCapability('main');

    expect(capability.windows).toContain('main');
    expect(capability.permissions).toEqual(
      expect.arrayContaining([
        'core:window:default',
        'core:window:allow-set-always-on-top',
        'core:window:allow-set-decorations',
        'core:window:allow-set-shadow',
        'core:window:allow-set-size',
        'core:window:allow-start-dragging',
      ]),
    );
  });
});
