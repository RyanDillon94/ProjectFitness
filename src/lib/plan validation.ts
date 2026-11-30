import type { PlanState } from "./planTypes";
import { todayKey } from "../utils/dateUtils";

/**
 * Checks a plan proposed by the coach before it can be applied, and builds a
 * readable before/after list of what would change.
 *
 * Only NEW problems are reported: anything already wrong in the current plan is
 * ignored, so an old quirk can never block an unrelated change.
 */

const DAY_MS = 86_400_000;
const PHASE_STATUSES = ["active", "upcoming", "complete"];
const HABIT_LABEL_KEYS = ["workoutWeekday", "workoutWeekend", "timeWeekday", "timeWeekend"];

/** Keys the app generates itself, so a block must not define them again. ("steps" is allowed: it overrides the default.) */
const BUILT_IN_HABIT_KEYS = new Set([
  "workout_complete",
  "weekend_workout_complete",
  "early_morning",
  "weekend_early_start",
  "protein",
  "calories",
]);

export type PlanChange = { path: string; before: string; after: string };
export type PlanReview = { changes: PlanChange[]; errors: string[]; warnings: string[] };

type AnyRecord = Record<string, any>;

function isRecord(v: unknown): v is AnyRecord {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isPositiveNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/** Milliseconds for a valid YYYY-MM-DD key, otherwise null. */
function dateKeyMs(v: unknown): number | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const ms = new Date(`${v}T00:00:00Z`).getTime();
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10) === v ? ms : null;
}

function checkHabitList(list: unknown[], where: string, errors: string[], blockLevel: boolean) {
  const seen = new Set<string>();
  list.forEach((h, i) => {
    if (!isRecord(h) || !isNonEmptyString(h.key) || !isNonEmptyString(h.label)) {
      errors.push(`${where} #${i + 1} needs a key and a label.`);
      return;
    }
    if (seen.has(h.key)) errors.push(`${where} has the habit key "${h.key}" twice.`);
    seen.add(h.key);
    if (blockLevel && BUILT_IN_HABIT_KEYS.has(h.key)) {
      errors.push(`${where}: key "${h.key}" clashes with a habit the app already generates.`);
    }
  });
}

function collectIssues(plan: AnyRecord): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPositiveNumber(plan.startingWeight)) errors.push("startingWeight must be a positive number.");
  if (!isPositiveNumber(plan.goalWeight)) errors.push("goalWeight must be a positive number.");
  if (dateKeyMs(String(plan.programStart ?? "").slice(0, 10)) === null) {
    errors.push("programStart must be a valid YYYY-MM-DD date.");
  }
  if (Number.isNaN(new Date(plan.targetDate).getTime())) errors.push("targetDate must be a valid date.");

  const t = plan.dailyTargets;
  if (!isRecord(t)) {
    errors.push("dailyTargets is missing.");
  } else {
    for (const k of ["caloriesMin", "caloriesMax", "protein", "steps"]) {
      if (!isPositiveNumber(t[k])) errors.push(`dailyTargets.${k} must be a positive number.`);
    }
    if (isPositiveNumber(t.caloriesMin) && isPositiveNumber(t.caloriesMax) && t.caloriesMin > t.caloriesMax) {
      errors.push("dailyTargets.caloriesMin is higher than caloriesMax.");
    }
    if (!isNonEmptyString(t.routine)) errors.push("dailyTargets.routine must not be empty.");
  }

  const labels = plan.habitLabels;
  if (!isRecord(labels)) {
    errors.push("habitLabels is missing.");
  } else {
    for (const k of HABIT_LABEL_KEYS) {
      if (!isRecord(labels[k]) || !isNonEmptyString(labels[k].label)) {
        errors.push(`habitLabels.${k} needs a label.`);
      }
    }
    if (typeof labels.caloriesSublabel !== "string") errors.push("habitLabels.caloriesSublabel is missing.");
  }

  if (!Array.isArray(plan.habits)) {
    errors.push("habits must be an array (use [] to keep habits block-driven).");
  } else {
    checkHabitList(plan.habits, "habits", errors, false);
    if (plan.habits.length > 0) {
      warnings.push('"habits" is not empty, so it overrides block-specific habits for every block.');
    }
  }

  const phases = plan.phases;
  if (!Array.isArray(phases) || phases.length === 0) {
    errors.push("phases is missing or empty.");
    return { errors, warnings };
  }

  const ids = new Set<number>();
  const flat: { label: string; start: number; end: number }[] = [];

  phases.forEach((phase: unknown, pi: number) => {
    const pl = `Phase ${isRecord(phase) && typeof phase.id === "number" ? phase.id : pi + 1}`;
    if (!isRecord(phase)) {
      errors.push(`${pl} is not an object.`);
      return;
    }
    if (typeof phase.id !== "number") errors.push(`${pl} needs a numeric id.`);
    else if (ids.has(phase.id)) errors.push(`${pl}: duplicate phase id.`);
    else ids.add(phase.id);
    if (!isNonEmptyString(phase.title)) errors.push(`${pl} needs a title.`);
    if (!PHASE_STATUSES.includes(phase.status)) errors.push(`${pl} has an invalid status.`);
    if (!Array.isArray(phase.blocks) || phase.blocks.length === 0) {
      errors.push(`${pl} has no blocks.`);
      return;
    }

    phase.blocks.forEach((block: unknown, bi: number) => {
      const bl = `${pl} › Block ${bi + 1}`;
      if (!isRecord(block)) {
        errors.push(`${bl} is not an object.`);
        return;
      }
      if (!isNonEmptyString(block.name)) errors.push(`${bl} needs a name.`);
      if (!Array.isArray(block.bullets) || block.bullets.length === 0) {
        errors.push(`${bl} needs at least one bullet (the first is shown as the block goal).`);
      }
      if (!Array.isArray(block.focus)) errors.push(`${bl} needs a focus list.`);
      if (block.blockHabits !== undefined) {
        if (!Array.isArray(block.blockHabits)) errors.push(`${bl}: blockHabits must be a list.`);
        else checkHabitList(block.blockHabits, `${bl} blockHabits`, errors, true);
      }

      const startMs = dateKeyMs(block.start);
      const endMs = dateKeyMs(block.end);
      if (startMs === null || endMs === null) {
        errors.push(`${bl} needs valid YYYY-MM-DD start and end dates.`);
        return;
      }
      if (endMs < startMs) {
        errors.push(`${bl} ends before it starts.`);
        return;
      }
      flat.push({ label: bl, start: startMs, end: endMs });

      // "Weeks 13–24" style text should match the real length of the block.
      const m = typeof block.window === "string" ? block.window.match(/(\d+)\s*[–-]\s*(\d+)/) : null;
      if (m) {
        const stated = Number(m[2]) - Number(m[1]) + 1;
        const actual = Math.round(((endMs - startMs) / DAY_MS + 1) / 7);
        if (Math.abs(stated - actual) > 1) {
          warnings.push(`${bl} says "${block.window}" but its dates cover about ${actual} weeks.`);
        }
      }
    });
  });

  for (let i = 1; i < flat.length; i++) {
    const prev = flat[i - 1];
    const cur = flat[i];
    const gapDays = Math.round((cur.start - prev.end) / DAY_MS) - 1;
    if (gapDays < 0) errors.push(`${cur.label} overlaps or starts before ${prev.label} ends.`);
    else if (gapDays > 0) warnings.push(`${gapDays}-day gap between ${prev.label} and ${cur.label}.`);
  }

  return { errors, warnings };
}

function allHabitKeys(plan: AnyRecord): Set<string> {
  const keys = new Set<string>();
  const add = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const h of list) if (isRecord(h) && typeof h.key === "string") keys.add(h.key);
  };
  add(plan.habits);
  if (Array.isArray(plan.phases)) {
    for (const p of plan.phases) {
      if (isRecord(p) && Array.isArray(p.blocks)) for (const b of p.blocks) add(isRecord(b) ? b.blockHabits : undefined);
    }
  }
  return keys;
}

// ---------------------------------------------------------------------------
// Diff
// ---------------------------------------------------------------------------

type RawChange = { path: (string | number)[]; before: unknown; after: unknown };

function walk(a: unknown, b: unknown, path: (string | number)[], out: RawChange[]) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;

  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const x = a[i];
      const y = b[i];
      // A habit swapped for a different one reads better as one replacement than as three field edits.
      if (isRecord(x) && isRecord(y) && "key" in x && "key" in y && x.key !== y.key) {
        out.push({ path: [...path, i], before: x, after: y });
      } else {
        walk(x, y, [...path, i], out);
      }
    }
    return;
  }

  if (isRecord(a) && isRecord(b)) {
    for (const k of Array.from(new Set([...Object.keys(a), ...Object.keys(b)]))) {
      if (path.length === 0 && k === "targets") continue; // legacy alias of dailyTargets
      walk(a[k], b[k], [...path, k], out);
    }
    return;
  }

  out.push({ path, before: a, after: b });
}

function truncate(s: string, max = 90): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function describe(v: unknown): string {
  if (v === undefined) return "(none)";
  if (typeof v === "string") return truncate(v);
  if (isRecord(v) && typeof v.label === "string") {
    return truncate(typeof v.key === "string" ? `${v.label} (${v.key})` : v.label);
  }
  return truncate(JSON.stringify(v) ?? "(none)");
}

function labelPath(path: (string | number)[], root: AnyRecord): string {
  const parts: string[] = [];
  let cursor: any = root;
  let prevKey = "";
  for (const seg of path) {
    if (typeof seg === "number") {
      if (prevKey === "phases") parts.push(`Phase ${cursor?.[seg]?.id ?? seg + 1}`);
      else if (prevKey === "blocks") parts.push(`Block ${seg + 1}`);
      else if (parts.length > 0) parts[parts.length - 1] = `${parts[parts.length - 1]} #${seg + 1}`;
    } else {
      parts.push(seg);
      prevKey = seg;
    }
    cursor = cursor?.[seg];
  }
  return parts.filter((p) => p !== "phases" && p !== "blocks").join(" › ");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Review a coach-proposed plan against the current one. `next` is what the modal
 * will shallow-merge over the current plan, so the merged result is what gets checked.
 */
export function reviewPlanUpdate(current: PlanState, next: AnyRecord): PlanReview {
  const merged: AnyRecord = { ...current, ...next };

  const before = collectIssues(current as AnyRecord);
  const after = collectIssues(merged);
  const errors = after.errors.filter((e) => !before.errors.includes(e));
  const warnings = after.warnings.filter((w) => !before.warnings.includes(w));

  // Phase count changed (a truncated or padded phases list is the classic AI slip).
  const currentCount = current.phases?.length ?? 0;
  const nextCount = Array.isArray(merged.phases) ? merged.phases.length : 0;
  if (currentCount !== nextCount) {
    warnings.push(`Phase count changes from ${currentCount} to ${nextCount}.`);
  }

  // Dates changed on a block that has already started.
  const today = todayKey();
  const nextPhases: AnyRecord[] = Array.isArray(merged.phases) ? merged.phases : [];
  for (const phase of current.phases ?? []) {
    const nextPhase = nextPhases.find((p) => p?.id === phase.id);
    phase.blocks?.forEach((block, bi) => {
      if (block.start > today) return;
      const nb = nextPhase?.blocks?.[bi];
      if (!nb || nb.start !== block.start || nb.end !== block.end) {
        warnings.push(`Dates change for Phase ${phase.id} › Block ${bi + 1}, which has already started.`);
      }
    });
  }

  // Habits removed (their logged history is kept but no longer shown).
  const keysBefore = allHabitKeys(current as AnyRecord);
  const keysAfter = allHabitKeys(merged);
  for (const key of Array.from(keysBefore)) {
    if (!keysAfter.has(key)) warnings.push(`Habit "${key}" is removed; its logged history stays saved but is hidden.`);
  }

  // Readable before/after list.
  const raw: RawChange[] = [];
  walk(current, merged, [], raw);
  const changes: PlanChange[] = raw.map((c) => ({
    path: labelPath(c.path, merged),
    before: describe(c.before),
    after: describe(c.after),
  }));

  return { changes, errors, warnings };
}
