import { describe, expect, it } from 'vitest';
import { closesInLabel, STATUS_LABELS, turnoutLabel } from './format';

const NOW = new Date('2026-12-20T12:00:00.000Z');
const after = (ms: number) => new Date(NOW.getTime() + ms);
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('closesInLabel', () => {
  it.each([
    [2 * DAY + 3 * HOUR, 'fecha em 2 dias'],
    [DAY, 'fecha em 1 dia'],
    [5 * HOUR + 59 * MINUTE, 'fecha em 5 horas'],
    [HOUR, 'fecha em 1 hora'],
    [10 * MINUTE, 'fecha em 10 minutos'],
    [MINUTE, 'fecha em 1 minuto'],
    [30 * 1000, 'fecha em instantes'],
    [0, 'prazo encerrado'],
    [-HOUR, 'prazo encerrado']
  ])('%i ms left -> %s', (left, label) => {
    expect(closesInLabel(after(left), NOW)).toBe(label);
  });
});

describe('turnoutLabel', () => {
  it('uses the singular and the plural', () => {
    expect(turnoutLabel(1, 2)).toBe('1 de 2 membros já votou');
    expect(turnoutLabel(3, 10)).toBe('3 de 10 membros já votaram');
    expect(turnoutLabel(0, 1)).toBe('0 de 1 membro já votaram');
  });
});

describe('STATUS_LABELS', () => {
  it('names every status', () => {
    expect(Object.keys(STATUS_LABELS).sort()).toEqual(['APPROVED', 'EXPIRED', 'OPEN', 'REJECTED']);
  });
});
