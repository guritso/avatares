import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  constrain,
  dimensions,
  exportPng,
  initial,
  inks,
  prints,
  render,
  resolution,
} from '../app/studio/print.ts';

function drawingSurface() {
  const data = new Uint8ClampedArray(resolution * resolution * 4);
  const draws = [];
  const context = {
    clearRect() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage(...args) {
      draws.push(args);
    },
    getImageData() {
      return { data };
    },
    putImageData() {},
  };
  return { getContext: () => context, draws, data };
}

test('each print samples exactly one square on the contact sheet', () => {
  const image = { naturalWidth: 1536, naturalHeight: 1024 };
  const surface = drawingSurface();
  prints.forEach((name, frame) =>
    render(surface, { image, name, frame }, initial)
  );
  assert.deepEqual(
    surface.draws.map((draw) => draw.slice(1, 5)),
    [
      [0, 0, 512, 512],
      [512, 0, 512, 512],
      [1024, 0, 512, 512],
      [0, 512, 512, 512],
      [512, 512, 512, 512],
      [1024, 512, 512, 512],
    ]
  );
});

test('pan limits follow a rotated or mirrored wide photo', () => {
  const photo = { image: { naturalWidth: 1200, naturalHeight: 400 } };
  for (const turns of [0, 1, 2, 3]) {
    for (const mirrored of [true, false]) {
      const view = constrain(photo, {
        ...initial,
        turns,
        mirrored,
        x: 2,
        y: -2,
      });
      assert.equal(Math.abs(view.x), turns % 2 ? 0 : 1);
      assert.equal(Math.abs(view.y), turns % 2 ? 1 : 0);
    }
  }
});

test('zooming back out recenters the crop without exposing blank space', () => {
  const photo = { image: { naturalWidth: 350, naturalHeight: 700 } };
  const zoomed = constrain(photo, { ...initial, zoom: 2, x: -5, y: 5 });
  assert.equal(zoomed.x, -0.5);
  assert.equal(zoomed.y, 1.5);
  const restored = constrain(photo, { ...zoomed, zoom: 1 });
  assert.equal(Math.abs(restored.x), 0);
  assert.equal(restored.y, 0.5);
  assert.equal(dimensions(photo, restored).scale, 1 / 350);
});

test('the ink screen maps highlights and shadows while preserving opacity', () => {
  const surface = drawingSurface();
  surface.data.set([0, 0, 0, 64, 255, 255, 255, 255, 128, 128, 128, 0]);
  render(
    surface,
    { image: { naturalWidth: 512, naturalHeight: 512 } },
    { ...initial, ink: inks.findIndex((i) => i.name === 'Cobalt') }
  );
  assert.deepEqual(
    [...surface.data.slice(0, 8)],
    [38, 52, 190, 64, 245, 237, 218, 255]
  );
  assert.equal(surface.data[11], 0);
});

test('exports use the requested dimensions and clip only circular prints', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete globalThis.document;
  });
  const preview = drawingSurface();
  const draws = [];
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      let arc;
      let mask;
      const context = {
        beginPath() {},
        arc(...args) {
          arc = args;
        },
        clip() {
          mask = arc;
        },
        drawImage(...args) {
          draws.push({ args, mask });
        },
      };
      return {
        getContext: () => context,
        toDataURL(type) {
          assert.equal(type, 'image/png');
          return [this.width, this.height];
        },
      };
    },
  };
  for (const size of [128, 256, 512]) {
    for (const circle of [true, false]) {
      assert.deepEqual(exportPng(preview, size, circle), [size, size]);
      assert.deepEqual(draws.pop(), {
        args: [preview, 0, 0, size, size],
        mask: circle
          ? [size / 2, size / 2, size / 2, 0, Math.PI * 2]
          : undefined,
      });
    }
  }
});
