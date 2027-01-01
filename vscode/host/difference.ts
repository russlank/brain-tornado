export interface Difference {
  readonly start: number;
  readonly end: number;
  /** Comes in the place of everything from `start` to `end`. */
  readonly replacement: string;
}

/** What to replace to get from one text to the other: from the first to the last line that differs. */
export function differenceOf(before: string, after: string): Difference {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start += 1;
  // At the start of a line, so that no character or line break is ever cut into halves.
  start = before.slice(0, start).lastIndexOf('\n') + 1;
  let same = 0;
  while (same < shorter - start && before.at(-1 - same) === after.at(-1 - same)) same += 1;
  const lineEnd = before.indexOf('\n', before.length - same);
  same = lineEnd < 0 ? 0 : before.length - lineEnd - 1;
  return {
    start,
    end: before.length - same,
    replacement: after.slice(start, after.length - same),
  };
}
