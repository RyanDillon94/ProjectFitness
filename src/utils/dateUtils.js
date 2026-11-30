/**
 * Date helpers for Project 35.
 *
 * Convention: every day key in the app (habit logs, journals, weeks) is a UTC
 * calendar date in YYYY-MM-DD form. Everything here follows that convention,
 * and weekdays are derived from the key itself so they can never disagree
 * with it (the old mix of local getDay() and UTC keys could, around midnight
 * in British Summer Time).
 */

export function getCurrentDate(): Date {
  if (typeof window !== "undefined") {
    try {
      const testDate = localStorage.getItem("p35_test_date");
      if (testDate) {
        const parsed = new Date(testDate);
        // A bad test date used to throw later in toISOString(); ignore it instead.
        if (!Number.isNaN(parsed.getTime())) return parsed;
      }
    } catch {
      // localStorage unavailable (private mode etc.): fall through to real time
    }
  }
  return new Date();
}

export function getCurrentDateString(): string {
  return todayKey(getCurrentDate());
}

export function getDeloadOffset(): number {
  if (typeof window !== "undefined") {
    try {
      const parsed = parseInt(localStorage.getItem("p35_deload_offset") ?? "", 10);
      // Guard against NaN, which would otherwise poison every date calculation.
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  }
  return 0;
}

export function toggleDeloadWeek() {
  const current = getDeloadOffset();
  const next = current === 0 ? 7 : 0;
  if (typeof window !== "undefined") {
    localStorage.setItem("p35_deload_offset", next.toString());
    window.location.reload();
  }
}

export function todayKey(now: Date = getCurrentDate()): string {
  return now.toISOString().slice(0, 10);
}

/** The Sunday on or before the given date, as a UTC day key. */
export function lastSundayKey(now: Date = getCurrentDate()): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** Weekday (0 = Sunday ... 6 = Saturday) of a YYYY-MM-DD key, independent of device timezone. */
export function weekdayOfKey(key: string): number {
  return new Date(`${key}T12:00:00Z`).getUTCDay();
}
