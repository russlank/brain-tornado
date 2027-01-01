import { inflateRawSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { zip } from '../../scripts/zip.ts';

const files = [
  ['first.txt', Buffer.from('one '.repeat(100))],
  ['folder/zweite-äöü.txt', Buffer.from('two')],
  ['empty', Buffer.alloc(0)],
] as const;

/** Reads an archive as other programs do: from the directory at its end. */
function unzip(archive: Buffer): [string, string][] {
  const end = archive.length - 22;
  expect(archive.readUInt32LE(end)).toBe(0x06054b50);
  const entries: [string, string][] = [];
  let at = archive.readUInt32LE(end + 16);
  for (let count = archive.readUInt16LE(end + 10); count > 0; count -= 1) {
    expect(archive.readUInt32LE(at)).toBe(0x02014b50);
    const size = archive.readUInt32LE(at + 20);
    const nameLength = archive.readUInt16LE(at + 28);
    const name = archive.toString('utf8', at + 46, at + 46 + nameLength);
    const start = archive.readUInt32LE(at + 42) + 30 + nameLength;
    entries.push([name, inflateRawSync(archive.subarray(start, start + size)).toString()]);
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return entries;
}

test('packs files that can be read again', () => {
  expect(unzip(zip(files))).toEqual(files.map(([name, content]) => [name, content.toString()]));
});

test('makes the same archive from the same files', () => {
  expect(zip(files).equals(zip(files))).toBe(true);
});
