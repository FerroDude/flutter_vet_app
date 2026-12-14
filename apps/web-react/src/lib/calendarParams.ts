import { startOfDay } from './format';
import { useUrlParams } from './useUrlParams';

const MONTH_RE = /^\d{4}-\d{2}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toMonthParam(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}`;
}

/** 'YYYY-MM' → the 1st of that month (local), or null when malformed. */
export function parseMonthParam(s: string | null): Date | null {
  if (!s || !MONTH_RE.test(s)) return null;
  const [ys, ms] = s.split('-');
  const y = Number(ys);
  const m = Number(ms);
  if (!y || m < 1 || m > 12) return null;
  return new Date(y, m - 1, 1);
}

export function toDayParam(d: Date): string {
  return `${toMonthParam(d)}-${`${d.getDate()}`.padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' → local midnight, or null when malformed/out-of-range. */
export function parseDayParam(s: string | null): Date | null {
  if (!s || !DAY_RE.test(s)) return null;
  const [ys, ms, ds] = s.split('-');
  const y = Number(ys);
  const m = Number(ms);
  const d = Number(ds);
  if (!y || !d || m < 1 || m > 12) return null;
  const date = new Date(y, m - 1, d);
  // new Date() rolls overflows forward (2026-02-30 → Mar 2): reject those.
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null;
  }
  return date;
}

/**
 * Calendar view state (month + selected day) kept in the URL so Back returns
 * to the same view. Params equal to the default (current month / today) are
 * omitted so the plain URL stays clean.
 */
export function useCalendarView(): {
  month: Date;
  day: Date;
  setMonth: (d: Date) => void;
  setDay: (d: Date) => void;
} {
  const [params, patch] = useUrlParams();
  const today = startOfDay(new Date());
  const parsedDay = parseDayParam(params.get('day'));
  const parsedMonth = parseMonthParam(params.get('month'));
  const day = parsedDay ?? today;
  const month =
    parsedMonth ??
    new Date(
      (parsedDay ?? today).getFullYear(),
      (parsedDay ?? today).getMonth(),
      1,
    );

  const setDay = (d: Date) =>
    patch({ day: toDayParam(d) === toDayParam(today) ? null : toDayParam(d) });
  const setMonth = (d: Date) =>
    patch({ month: toMonthParam(d) === toMonthParam(today) ? null : toMonthParam(d) });

  return { month, day, setMonth, setDay };
}
