import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FrameScheduler } from '../../src/editor/frame-scheduler.ts';

let frames: Map<number, () => void>;

beforeEach(() => {
  vi.useFakeTimers();
  frames = new Map();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    id += 1;
    frames.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function showFrame(): void {
  const due = [...frames.values()];
  frames.clear();
  for (const callback of due) callback();
}

test('combines requests into one call in the next frame', () => {
  const draw = vi.fn();
  const scheduler = new FrameScheduler(draw);
  scheduler.request();
  scheduler.request();
  showFrame();
  vi.runAllTimers();
  expect(draw).toHaveBeenCalledTimes(1);
  scheduler.request();
  showFrame();
  expect(draw).toHaveBeenCalledTimes(2);
});

test('draws once when the browser delivers no frame', () => {
  const draw = vi.fn();
  const scheduler = new FrameScheduler(draw);
  scheduler.request();
  vi.runAllTimers();
  showFrame();
  expect(draw).toHaveBeenCalledTimes(1);
});

test('draws nothing after it was cancelled', () => {
  const draw = vi.fn();
  const scheduler = new FrameScheduler(draw);
  scheduler.request();
  scheduler.cancel();
  showFrame();
  vi.runAllTimers();
  expect(draw).not.toHaveBeenCalled();
});
