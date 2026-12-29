import { expect, it } from 'vitest';
import { detectImageType } from './rules';

const bytes = (...values: number[]) => new Uint8Array(values);

it('recognises PNG, JPEG and WebP by their first bytes', () => {
  expect(detectImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
  expect(detectImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
  expect(detectImageType(new TextEncoder().encode('RIFF0000WEBPVP8 '))).toBe('image/webp');
});

it.each(['<svg xmlns="http://www.w3.org/2000/svg"/>', '<html>', 'RIFF0000WAVE', 'GIF89a', ''])(
  'refuses anything else: %s',
  (text) => {
    expect(detectImageType(new TextEncoder().encode(text))).toBeNull();
  }
);
