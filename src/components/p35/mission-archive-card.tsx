import { useState, useEffect, useMemo } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  Archive,
  Trophy,
  CheckCircle2,
  XCircle,
  BrainCircuit,
  Trash2,
  ChevronDown,
  AlertTriangle,
  X,
  Palmtree,
  Layers,
} from "lucide-react";
import { getActiveBlockCountdown } from "@/lib/project35";
import { APP_NAME } from "@/lib/config";

type ArchivedWeek = {
  date: string;
  dateRange?: string;
  phaseTitle?: string;
  blockName?: string;
  overallPercentage: number;
  weeklyProtocolGoals: any[];
  aiSynthesis: string;
  breakdown?: { label: string; completed: number; total: number }[];
  holidayMode?: {
    periods: {
      title: string;
      start: string;
      end: string;
      days: number;
      summary?: string;
      habits: string[];
    }[];
  };
};

type BlockGroup = {
  key: string;
  phaseTitle: string;
  blockName: string;
  weeks: ArchivedWeek[];
  avgCompliance: number;
  standardWeeksCount: number;
  holidayWeeksCount: number;
  dateSpan: string;
  aggregatedHabits: {
    label: string;
    completed: number;
    total: number;
    weeklyTarget: number;
    pct: number;
  }[];
  protocolStats: { completed: number; total: number };
};

function formatHolidayDay(key: string) {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function FormattedSynthesis({ text }: { text: string }) {
  return (
    <div className="space-y-2 text-xs text-muted-foreground leading-relaxed not-italic">
      {text.split("\n").map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return null;

        if (
          trimmed.startsWith("**") &&
          trimmed.endsWith("**") &&
          !trimmed.slice(2, -2).includes("**")
        ) {
          return (
            <p key={i} className="font-bold text-primary pt-3 first:pt-0 text-sm">
              {trimmed.slice(2, -2)}
            </p>
          );
        }

        const formattedLine = trimmed.replace(/\*\*(.*?)\*\*/g, "$1");
        const isBullet = formattedLine.startsWith("*") || formattedLine.startsWith("-");
        const cleanText = isBullet ? formattedLine.replace(/^[*-\s]+/, "• ") : formattedLine;

        return (
          <p key={i} className={isBullet ? "pl-2 font-medium text-foreground/90" : ""}>
            {cleanText}
          </p>
        );
      })}
    </div>
  );
}

export function MissionArchiveCard() {
  const [isOpen, setIsOpen] = useState(false);
  const [archives, setArchives] = useState<ArchivedWeek[]>([]);

  // Controls whether each block accordion is expanded.
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});

  // Controls whether each individual week is expanded.
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({});

  // Controls whether each week's AI synthesis is expanded.
  const [expandedAI, setExpandedAI] = useState<Record<string, boolean>>({});

  // Controls whether individual protocol-goal notes are expanded.
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});

  // Controls the first stage of the two-step delete confirmation.
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    return d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const getWeekRange = (dateString: string) => {
    const end = new Date(dateString);
    const start = new Date(end);
    start.setDate(end.getDate() - 6);

    const formatStr = (d: Date) =>
      d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });

    return `${formatStr(start)} - ${formatStr(end)}`;
  };

  // Group weeks into blocks and calculate high-level block compliance stats
  const blockGroups = useMemo<BlockGroup[]>(() => {
    const map = new Map<
      string,
      { phaseTitle: string; blockName: string; weeks: ArchivedWeek[] }
    >();

    // archives are sorted newest -> oldest
    archives.forEach((archive) => {
      const targetDate = new Date(archive.date);
      const fallbackBlock = getActiveBlockCountdown(targetDate);
      const phaseTitle = archive.phaseTitle || fallbackBlock.phaseTitle || APP_NAME;
      const blockName = archive.blockName || fallbackBlock.blockName || "Execution Phase";
      const key = `${phaseTitle}::${blockName}`;

      if (!map.has(key)) {
        map.set(key, { phaseTitle, blockName, weeks: [] });
      }
      map.get(key)!.weeks.push(archive);
    });

    return Array.from(map.entries()).map(([key, group]) => {
      const { phaseTitle, blockName, weeks } = group;

      // Separate standard weeks from holiday weeks for accurate compliance averaging
      const standardWeeks = weeks.filter(
        (w) => !(w.holidayMode?.periods && w.holidayMode.periods.length > 0)
      );
      const holidayWeeksCount = weeks.length - standardWeeks.length;

      const scoringWeeks = standardWeeks.length > 0 ? standardWeeks : weeks;
      const avgCompliance =
        scoringWeeks.length > 0
          ? Math.round(
              scoringWeeks.reduce((sum, w) => sum + (w.overallPercentage || 0), 0) /
                scoringWeeks.length
            )
          : 0;

      // Calculate overall date span (oldest start -> newest end)
      const newest = weeks[0];
      const oldest = weeks[weeks.length - 1];
      const oldestRange = oldest.dateRange || getWeekRange(oldest.date);
      const newestRange = newest.dateRange || getWeekRange(newest.date);
      const startLabel = oldestRange.split("-")[0]?.trim();
      const endLabel = newestRange.split("-")[1]?.trim() || newestRange;
      const dateSpan =
        weeks.length === 1 ? newestRange : `${startLabel} – ${endLabel}`;

      // Aggregate habit breakdown across all non-holiday weeks in this block
      const habitTotals = new Map<
        string,
        { completed: number; total: number; weeklyTarget: number }
      >();

      standardWeeks.forEach((w) => {
        (w.breakdown ?? []).forEach((b) => {
          const prev = habitTotals.get(b.label) || {
            completed: 0,
            total: 0,
            weeklyTarget: b.total,
          };
          habitTotals.set(b.label, {
            completed: prev.completed + (b.completed || 0),
            total: prev.total + (b.total || 0),
            weeklyTarget: b.total || prev.weeklyTarget,
          });
        });
      });

      const aggregatedHabits = Array.from(habitTotals.entries()).map(
        ([label, stats]) => ({
          label,
          completed: stats.completed,
          total: stats.total,
          weeklyTarget: stats.weeklyTarget,
          pct: stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0,
        })
      );

      // Aggregate weekly protocol goals
      let protocolCompleted = 0;
      let protocolTotal = 0;
      weeks.forEach((w) => {
        (w.weeklyProtocolGoals ?? []).forEach((g) => {
          protocolTotal += 1;
          if (g.completed || g.status === "completed") {
            protocolCompleted += 1;
          }
        });
      });

      return {
        key,
        phaseTitle,
        blockName,
        weeks,
        avgCompliance,
        standardWeeksCount: standardWeeks.length,
        holidayWeeksCount,
        dateSpan,
        aggregatedHabits,
        protocolStats: { completed: protocolCompleted, total: protocolTotal },
      };
    });
  }, [archives]);

  useEffect(() => {
    if (!isOpen) return;

    const loaded: ArchivedWeek[] = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);

      if (key?.startsWith("p35_finalised_week_")) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || "{}");
          if (parsed.date) {
            loaded.push(parsed);
          }
        } catch (e) {
          console.error("Failed to parse archived week", e);
        }
      }
    }

    loaded.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    setArchives(loaded);

    // Auto-expand the most recent block so your latest weeks are immediately accessible
    if (loaded.length > 0) {
      const latest = loaded[0];
      const fallback = getActiveBlockCountdown(new Date(latest.date));
      const pTitle = latest.phaseTitle || fallback.phaseTitle || APP_NAME;
      const bName = latest.blockName || fallback.blockName || "Execution Phase";
      setExpandedBlocks({ [`${pTitle}::${bName}`]: true });
    } else {
      setExpandedBlocks({});
    }

    setExpandedWeeks({});
    setExpandedAI({});
    setExpandedNotes({});
    setDeleteConfirm(null);
  }, [isOpen]);

  const toggleBlock = (blockKey: string) => {
    setExpandedBlocks((prev) => ({
      ...prev,
      [blockKey]: !prev[blockKey],
    }));
  };

  const toggleWeek = (date: string) => {
    if (deleteConfirm === date) return;
    setExpandedWeeks((prev) => ({
      ...prev,
      [date]: !prev[date],
    }));
  };

  const toggleAI = (date: string) => {
    setExpandedAI((prev) => ({
      ...prev,
      [date]: !prev[date],
    }));
  };

  const toggleNote = (weekDate: string, goalId: string | number) => {
    const noteKey = `${weekDate}-${goalId}`;
    setExpandedNotes((prev) => ({
      ...prev,
      [noteKey]: !prev[noteKey],
    }));
  };

  const startDelete = (date: string) => {
    setDeleteConfirm(date);
  };

  const cancelDelete = () => {
    setDeleteConfirm(null);
  };

  const confirmDelete = (dateKey: string) => {
    const confirmed = window.confirm(
      `FINAL CONFIRMATION\n\nAre you absolutely sure you want to permanently delete the archive for the week ending ${formatDate(
        dateKey
      )}?\n\nThis cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    localStorage.removeItem(`p35_finalised_week_${dateKey}`);

    setArchives((prev) => prev.filter((a) => a.date !== dateKey));

    setExpandedWeeks((prev) => {
      const next = { ...prev };
      delete next[dateKey];
      return next;
    });

    setExpandedAI((prev) => {
      const next = { ...prev };
      delete next[dateKey];
      return next;
    });

    setExpandedNotes((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        if (key.startsWith(`${dateKey}-`)) {
          delete next[key];
        }
      });
      return next;
    });

    setDeleteConfirm(null);
  };

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <div className="panel flex items-center justify-between p-4 cursor-pointer hover:border-primary/50 transition-colors w-full gap-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Archive className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 w-full text-left">
              <p className="text-sm font-bold truncate text-foreground">
                Mission Archive
              </p>
              <p className="text-xs text-muted-foreground truncate w-full">
                Historical weekly reviews & protocols
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="pointer-events-none gap-1.5 h-8 text-xs shrink-0 min-w-[84px] justify-center"
          >
            <Archive className="size-3.5" />
            <span>View</span>
          </Button>
        </div>
      </SheetTrigger>

      <SheetContent
        side="bottom"
        className="flex h-[85vh] flex-col gap-0 p-0"
      >
        <SheetHeader className="border-b border-border px-5 py-4 text-left">
          <div className="flex items-center gap-2">
            <Trophy className="size-5 text-primary" />
            <SheetTitle>Mission Archive</SheetTitle>
          </div>

          <SheetDescription>
            Your complete history of locked-in blocks, weekly execution, and AI
            debriefs.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 bg-background">
          {blockGroups.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-surface-2/20 p-6 text-center">
              <p className="text-sm font-semibold text-muted-foreground">
                No Archives Found
              </p>

              <p className="text-xs text-muted-foreground/80 mt-1">
                Your historical weeks will appear here once you finalise them on
                Sundays.
              </p>
            </div>
          ) : (
            blockGroups.map((group) => {
              const isBlockExpanded = !!expandedBlocks[group.key];

              return (
                <div
                  key={group.key}
                  className="rounded-2xl border border-border bg-surface-2/20 overflow-hidden"
                >
                  {/* MAIN BLOCK ACCORDION HEADER */}
                  <button
                    type="button"
                    onClick={() => toggleBlock(group.key)}
                    className="w-full px-4 py-4 flex items-center justify-between gap-3 text-left hover:bg-surface-2/50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                        <Layers className="size-3 shrink-0" />
                        <span className="truncate">{group.phaseTitle}</span>
                      </div>

                      <p className="font-bold text-base text-foreground leading-tight mt-0.5 truncate">
                        {group.blockName}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground mt-1">
                        <span>{group.dateSpan}</span>
                        <span>•</span>
                        <span>
                          {group.weeks.length}{" "}
                          {group.weeks.length === 1 ? "week" : "weeks"}
                        </span>
                        {group.holidayWeeksCount > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-amber-500 font-medium">
                              {group.holidayWeeksCount} holiday
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div
                          className={`min-w-[54px] h-7 px-2.5 flex items-center justify-center rounded-full text-xs font-bold ${
                            group.avgCompliance >= 80
                              ? "bg-emerald-500/20 text-emerald-400"
                              : group.avgCompliance >= 50
                              ? "bg-amber-500/20 text-amber-400"
                              : "bg-rose-500/20 text-rose-400"
                          }`}
                        >
                          {group.avgCompliance}%
                        </div>
                        <span className="block text-[9px] uppercase tracking-wider text-muted-foreground mt-0.5 text-center">
                          Block Avg
                        </span>
                      </div>

                      <div className="size-7 flex items-center justify-center rounded-md bg-surface-2/60">
                        <ChevronDown
                          className={`size-4 text-muted-foreground transition-transform duration-200 ${
                            isBlockExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </div>
                  </button>

                  {/* EXPANDED BLOCK CONTENT (HIGH-LEVEL STATS + NESTED WEEKS) */}
                  {isBlockExpanded && (
                    <div className="border-t border-border/60 bg-background/50 p-3.5 space-y-3.5">
                      {/* HIGH-LEVEL BLOCK COMPLIANCE SUMMARY */}
                      {(group.aggregatedHabits.length > 0 ||
                        group.protocolStats.total > 0) && (
                        <div className="rounded-xl border border-border/60 bg-surface-2/40 p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                              Block Compliance Summary
                            </p>
                            {group.protocolStats.total > 0 && (
                              <span className="text-[11px] font-semibold text-foreground/90">
                                Protocols:{" "}
                                <span className="text-primary font-bold">
                                  {group.protocolStats.completed}/
                                  {group.protocolStats.total}
                                </span>
                              </span>
                            )}
                          </div>

                          {group.aggregatedHabits.length > 0 && (
                            <div className="grid grid-cols-1 gap-2">
                              {group.aggregatedHabits.map((h) => (
                                <div key={h.label} className="space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-foreground/90 truncate">
                                        {h.label}
                                      </span>
                                      <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        {h.weeklyTarget === 5
                                          ? "Weekdays"
                                          : `${h.weeklyTarget}d/wk`}
                                      </span>
                                    </div>
                                    <span
                                      className={`font-semibold shrink-0 ${
                                        h.pct >= 80
                                          ? "text-emerald-400"
                                          : h.pct >= 50
                                          ? "text-amber-400"
                                          : "text-rose-400"
                                      }`}
                                    >
                                      {h.completed}/{h.total} ({h.pct}%)
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-surface-2">
                                    <div
                                      className={`h-1.5 rounded-full ${
                                        h.pct >= 80
                                          ? "bg-emerald-500"
                                          : h.pct >= 50
                                          ? "bg-amber-500"
                                          : "bg-rose-500"
                                      }`}
                                      style={{ width: `${h.pct}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* NESTED WEEKS LIST */}
                      <div className="space-y-2.5">
                        {group.weeks.map((archive) => {
                          const hasValidSynthesis =
                            archive.aiSynthesis &&
                            !archive.aiSynthesis.includes(
                              "Tap below to generate"
                            );

                          const dateRange =
                            archive.dateRange || getWeekRange(archive.date);

                          const isExpanded = !!expandedWeeks[archive.date];
                          const isAIExpanded = !!expandedAI[archive.date];
                          const isDeleting = deleteConfirm === archive.date;
                          const holidayPeriods =
                            archive.holidayMode?.periods ?? [];
                          const isHolidayWeek = holidayPeriods.length > 0;

                          const holidayHabits = new Set(
                            holidayPeriods.flatMap((p) => p.habits)
                          );
                          const adherenceRows = (
                            archive.breakdown ?? []
                          ).filter((b) => !holidayHabits.has(b.label));

                          return (
                            <div
                              key={archive.date}
                              className={`rounded-xl border overflow-hidden relative group transition-colors ${
                                isDeleting
                                  ? "border-rose-500/60 bg-rose-500/5"
                                  : isHolidayWeek
                                  ? "border-amber-500/50 bg-amber-500/5"
                                  : "border-border bg-surface-2/40"
                              }`}
                            >
                              {/* WEEK HEADER */}
                              <div
                                className={`px-3.5 py-3 transition-colors ${
                                  !isDeleting ? "hover:bg-surface-2/60" : ""
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => toggleWeek(archive.date)}
                                    disabled={isDeleting}
                                    className="min-w-0 flex-1 text-left"
                                  >
                                    <div className="flex flex-col">
                                      {isHolidayWeek && (
                                        <span className="mb-1 inline-flex w-fit items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-500">
                                          <Palmtree className="size-3" />
                                          Holiday Mode · Off Plan
                                        </span>
                                      )}
                                      <span className="font-bold text-sm leading-tight text-foreground truncate">
                                        {dateRange}
                                      </span>
                                      <span className="text-[11px] text-muted-foreground/80 leading-tight mt-0.5">
                                        Locked {formatDate(archive.date)}
                                      </span>
                                    </div>
                                  </button>

                                  {!isDeleting ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <div
                                        className={`min-w-[52px] h-7 px-2 flex items-center justify-center rounded-full text-[11px] font-bold ${
                                          archive.overallPercentage >= 80
                                            ? "bg-emerald-500/20 text-emerald-400"
                                            : archive.overallPercentage >= 50
                                            ? "bg-amber-500/20 text-amber-400"
                                            : "bg-rose-500/20 text-rose-400"
                                        }`}
                                      >
                                        {archive.overallPercentage}%
                                      </div>

                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-7 text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10"
                                        onClick={() =>
                                          startDelete(archive.date)
                                        }
                                        title="Delete Archive"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </Button>

                                      <button
                                        type="button"
                                        onClick={() => toggleWeek(archive.date)}
                                        className="size-7 flex items-center justify-center rounded-md hover:bg-surface-2 transition-colors"
                                        title={
                                          isExpanded
                                            ? "Collapse week"
                                            : "Expand week"
                                        }
                                      >
                                        <ChevronDown
                                          className={`size-4 text-muted-foreground transition-transform duration-200 ${
                                            isExpanded ? "rotate-180" : ""
                                          }`}
                                        />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 shrink-0">
                                      <div className="flex items-center gap-1.5 text-rose-400 mr-1">
                                        <AlertTriangle className="size-4" />
                                        <span className="text-xs font-bold whitespace-nowrap">
                                          Are you sure?
                                        </span>
                                      </div>

                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 px-3 text-xs font-bold bg-rose-500 text-white hover:bg-rose-600 hover:text-white"
                                        onClick={() =>
                                          confirmDelete(archive.date)
                                        }
                                      >
                                        Delete
                                      </Button>

                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-8 text-muted-foreground hover:text-foreground"
                                        onClick={cancelDelete}
                                        title="Cancel"
                                      >
                                        <X className="size-4" />
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* EXPANDED WEEK CONTENT */}
                              {isExpanded && !isDeleting && (
                                <div className="border-t border-border/50 px-4 py-4 space-y-4">
                                  {isHolidayWeek && (
                                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                                      <p className="text-[10px] uppercase tracking-wider text-amber-500 font-bold flex items-center gap-1.5">
                                        <Palmtree className="size-3.5" />
                                        Holiday Week · Not a normal plan week
                                      </p>
                                      {holidayPeriods.map((period, idx) => (
                                        <div
                                          key={`${period.start}-${idx}`}
                                          className="space-y-1"
                                        >
                                          <p className="text-xs font-semibold text-foreground">
                                            {period.title}{" "}
                                            <span className="font-normal text-muted-foreground">
                                              ({formatHolidayDay(period.start)}{" "}
                                              – {formatHolidayDay(period.end)},{" "}
                                              {period.days}{" "}
                                              {period.days === 1
                                                ? "day"
                                                : "days"}
                                              )
                                            </span>
                                          </p>
                                          {period.summary && (
                                            <p className="text-[11px] italic text-muted-foreground">
                                              {period.summary}
                                            </p>
                                          )}
                                          <ul className="space-y-0.5">
                                            {period.habits.map((label) => {
                                              const stat =
                                                archive.breakdown?.find(
                                                  (b) => b.label === label
                                                );
                                              return (
                                                <li
                                                  key={label}
                                                  className="flex items-center justify-between gap-2 text-xs"
                                                >
                                                  <span className="text-foreground/90">
                                                    • {label}
                                                  </span>
                                                  {stat && (
                                                    <span className="font-semibold text-amber-500">
                                                      {stat.completed}/
                                                      {stat.total}
                                                    </span>
                                                  )}
                                                </li>
                                              );
                                            })}
                                          </ul>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {!isHolidayWeek &&
                                    adherenceRows.length > 0 && (
                                      <div className="space-y-2">
                                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                          Habit Adherence
                                        </p>

                                        <ul className="space-y-1.5">
                                          {adherenceRows.map((b) => {
                                            const pct =
                                              b.total > 0
                                                ? Math.round(
                                                    (b.completed / b.total) *
                                                      100
                                                  )
                                                : 0;

                                            return (
                                              <li
                                                key={b.label}
                                                className="space-y-1"
                                              >
                                                <div className="flex items-center justify-between gap-2 text-xs">
                                                  <span className="text-foreground/90">
                                                    {b.label}
                                                  </span>
                                                  <span
                                                    className={`font-semibold ${
                                                      pct >= 80
                                                        ? "text-emerald-400"
                                                        : pct >= 50
                                                        ? "text-amber-400"
                                                        : "text-rose-400"
                                                    }`}
                                                  >
                                                    {b.completed}/{b.total}
                                                  </span>
                                                </div>

                                                <div className="h-1 w-full rounded-full bg-surface-2">
                                                  <div
                                                    className={`h-1 rounded-full ${
                                                      pct >= 80
                                                        ? "bg-emerald-500"
                                                        : pct >= 50
                                                        ? "bg-amber-500"
                                                        : "bg-rose-500"
                                                    }`}
                                                    style={{ width: `${pct}%` }}
                                                  />
                                                </div>
                                              </li>
                                            );
                                          })}
                                        </ul>
                                      </div>
                                    )}

                                  {archive.weeklyProtocolGoals?.length > 0 && (
                                    <div className="space-y-2">
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                                        Protocol Execution
                                      </p>

                                      <div className="space-y-1.5">
                                        {archive.weeklyProtocolGoals.map(
                                          (g) => {
                                            const isDone =
                                              g.completed ||
                                              g.status === "completed";

                                            const countText =
                                              g.targetCount &&
                                              g.targetCount > 0
                                                ? ` (${
                                                    g.completedCount || 0
                                                  }/${g.targetCount})`
                                                : "";

                                            const hasNotes =
                                              !!g.notes &&
                                              g.notes.trim().length > 0;

                                            const noteKey = `${archive.date}-${g.id}`;
                                            const isNoteExpanded =
                                              !!expandedNotes[noteKey];

                                            return (
                                              <div
                                                key={g.id}
                                                className="flex items-start gap-2.5 text-xs"
                                              >
                                                {isDone ? (
                                                  <CheckCircle2 className="size-4 text-emerald-500 shrink-0 mt-0.5" />
                                                ) : (
                                                  <XCircle className="size-4 text-rose-500 shrink-0 mt-0.5" />
                                                )}

                                                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                                                  <div className="flex items-start gap-1.5">
                                                    <span
                                                      className={`font-medium flex-1 ${
                                                        isDone
                                                          ? "text-foreground"
                                                          : "text-muted-foreground line-through opacity-80"
                                                      }`}
                                                    >
                                                      {g.text}
                                                      {countText}
                                                    </span>

                                                    {hasNotes && (
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          toggleNote(
                                                            archive.date,
                                                            g.id
                                                          )
                                                        }
                                                        className="size-5 shrink-0 flex items-center justify-center rounded hover:bg-surface-2 transition-colors text-muted-foreground"
                                                        title={
                                                          isNoteExpanded
                                                            ? "Hide note"
                                                            : "Show note"
                                                        }
                                                      >
                                                        <ChevronDown
                                                          className={`size-3.5 transition-transform duration-200 ${
                                                            isNoteExpanded
                                                              ? "rotate-180"
                                                              : ""
                                                          }`}
                                                        />
                                                      </button>
                                                    )}
                                                  </div>

                                                  {hasNotes &&
                                                    isNoteExpanded && (
                                                      <div className="mt-1 mr-1 text-[10px] italic text-muted-foreground/70 bg-surface-2/40 border border-border/40 rounded-md px-2.5 py-2 leading-relaxed">
                                                        {g.notes}
                                                      </div>
                                                    )}
                                                </div>
                                              </div>
                                            );
                                          }
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  {hasValidSynthesis && (
                                    <div className="border-t border-border/30 pt-3">
                                      <button
                                        type="button"
                                        onClick={() => toggleAI(archive.date)}
                                        className="w-full flex items-center justify-between gap-2 text-left hover:text-foreground transition-colors"
                                      >
                                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5">
                                          <BrainCircuit className="size-3.5 text-primary" />
                                          AI Coach Synthesis
                                        </p>

                                        <ChevronDown
                                          className={`size-3.5 text-muted-foreground transition-transform duration-200 ${
                                            isAIExpanded ? "rotate-180" : ""
                                          }`}
                                        />
                                      </button>

                                      {isAIExpanded && (
                                        <div className="mt-2 bg-surface-2/60 p-3 rounded-lg border border-border/50">
                                          <FormattedSynthesis
                                            text={archive.aiSynthesis}
                                          />
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
