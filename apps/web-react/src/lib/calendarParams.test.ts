import { describe, expect, it } from 'vitest';
import { parseDayParam, parseMonthParam, toDayParam, toMonthParam } from './calendarParams';

describe('toMonthParam / parseMonthParam', () => {
  it('round-trips as YYYY-MM', () => {
    expect(toMonthParam(new Date(2026, 0, 15))).toBe('2026-01');
    expect(toMonthParam(new Date(2026, 11, 1))).toBe('2026-12');
    expect(parseMonthParam('2026-01')).toEqual(new Date(2026, 0, 1));
    expect(parseMonthParam(toMonthParam(new Date(2031, 6, 20)))).toEqual(new Date(2031, 6, 1));
  });

  it('rejects malformed or out-of-range input', () => {
    expect(parseMonthParam('2026-13')).toBeNull();
    expect(parseMonthParam('2026-00')).toBeNull();
    expect(parseMonthParam('2026-1')).toBeNull();
    expect(parseMonthParam('202601')).toBeNull();
    expect(parseMonthParam('abc')).toBeNull();
    expect(parseMonthParam('')).toBeNull();
    expect(parseMonthParam(null)).toBeNull();
  });
});

describe('toDayParam / parseDayParam', () => {
  it('round-trips as YYYY-MM-DD', () => {
    expect(toDayParam(new Date(2026, 11, 5))).toBe('2026-12-05');
    expect(toDayParam(new Date(2026, 0, 9))).toBe('2026-01-09');
    expect(parseDayParam('2026-12-05')).toEqual(new Date(2026, 11, 5));
    expect(parseDayParam(toDayParam(new Date(2030, 2, 31)))).toEqual(new Date(2030, 2, 31));
  });

  it('accepts Feb 29 on leap years and rejects it otherwise', () => {
    expect(parseDayParam('2028-02-29')).toEqual(new Date(2028, 1, 29));
    expect(parseDayParam('2026-02-29')).toBeNull();
    expect(parseDayParam('2100-02-29')).toBeNull();
  });

  it('rejects malformed or out-of-range input', () => {
    expect(parseDayParam('2026-13-01')).toBeNull();
    expect(parseDayParam('2026-00-10')).toBeNull();
    expect(parseDayParam('2026-02-30')).toBeNull();
    expect(parseDayParam('2026-04-31')).toBeNull();
    expect(parseDayParam('2026-12-5')).toBeNull();
    expect(parseDayParam('abc')).toBeNull();
    expect(parseDayParam('')).toBeNull();
    expect(parseDayParam(null)).toBeNull();
  });
});
