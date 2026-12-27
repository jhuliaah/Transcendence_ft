import { expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';

it('keeps separators, quotes and line breaks through a round trip', () => {
  const rows = [['a,b', 'diz "oi"', 'linha 1\nlinha 2', '']];
  expect(parseCsv(toCsv(['w', 'x', 'y', 'z'], rows))).toEqual([['w', 'x', 'y', 'z'], ...rows]);
});

it('writes a formula as text and reads it back unchanged', () => {
  const csv = toCsv(['a'], [['=1+1'], ['@x'], ['-2']]);
  expect(csv).toContain("'=1+1");
  expect(parseCsv(csv)).toEqual([['a'], ['=1+1'], ['@x'], ['-2']]);
});

it('accepts the semicolon of spreadsheets and refuses an open quote', () => {
  expect(parseCsv('a;b\r\n1;2\r\n\r\n')).toEqual([
    ['a', 'b'],
    ['1', '2']
  ]);
  expect(parseCsv('a,b\n"1,2')).toBeNull();
});
