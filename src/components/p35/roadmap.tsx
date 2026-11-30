import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPhases, getActiveBlockDetails, type PhaseDef } from "@/lib/project35";
import { getPlan } from "@/lib/planEngine";
import { getDeloadOffset } from "@/utils/dateUtils";
import { Calendar, Map, CheckCircle2 } from "lucide-react";
import { RecalibrateModal } from "@/components/p35/RecalibrateModal";

function getShiftedBlockDates(blockStart: string, blockEnd: string, offsetDays: number) {
  const [sy, sm, sd] = blockStart.split("-").map(Number);
  const [ey, em, ed] = blockEnd.split("-").map(Number);

  const start = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));

  // Shift both start and end dates forward by the deload offset
  start.setUTCDate(start.getUTCDate() + offsetDays);
  end.setUTCDate(end.getUTCDate() + offsetDays);

  return { start, end };
}

function formatBlockWindow(startIso: string, endIso: string, offsetDays: number): string {
  const { start, end } = getShiftedBlockDates(startIso, endIso, offsetDays);

  const startStr = start.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const endStr = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return `${startStr} – ${endStr}`;
}

function getPhaseWindow(phase: PhaseDef, offsetDays: number): string {
  if (!phase.blocks?.length) return "";

  const firstBlock = phase.blocks[0];
  const lastBlock = phase.blocks[phase.blocks.length - 1];

  const { start } = getShiftedBlockDates(firstBlock.start, firstBlock.end, offsetDays);
  const { end } = getShiftedBlockDates(lastBlock.start, lastBlock.end, offsetDays);

  const startStr = start.toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const endStr = end.toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return `${startStr} – ${endStr}`;
}

export function Roadmap() {
  const offsetDays = getDeloadOffset();
  const plan = getPlan();
  const phases = getPhases();

  // Fetch dynamic active phase and block from the engine
  const { activePhase, activeBlock } = getActiveBlockDetails();

  // Badge status is derived from the dates (via the engine), not the stored phase.status
  const activePhaseIdx = phases.findIndex((p) => p.id === activePhase?.id);

  const firstPhase = phases[0];
  const lastPhase = phases[phases.length - 1];
  const footerQuote = plan.footerQuote;

  if (!firstPhase || !lastPhase) {
    return (
      <section className="panel p-5 text-center">
        <Map className="size-5 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm font-semibold text-foreground">Roadmap Initializing</p>
        <p className="text-xs text-muted-foreground mt-1">Complete setup to generate your timeline.</p>
      </section>
    );
  }

  const blocksPerPhase = Math.max(0, ...phases.map((phase) => phase.blocks?.length ?? 0));
  const lastBlock = lastPhase.blocks?.[lastPhase.blocks.length - 1];

  let endMonthYear = "";
  if (lastBlock) {
    const { end } = getShiftedBlockDates(lastBlock.start, lastBlock.end, offsetDays);
    endMonthYear = end.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  }

  return (
    <section className="panel p-5">
      <div className="flex items-center gap-2">
        <Map className="size-5 text-primary" />
        <h2 className="text-lg font-bold">{plan.roadmapTitle || "Macro Roadmap"}</h2>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {phases.length} phases. {blocksPerPhase} blocks each.{" "}
        {endMonthYear ? `Culminating ${endMonthYear}.` : ""}
      </p>

      {/* Accordion defaults to the active phase's ID */}
      <Accordion type="single" collapsible defaultValue={`phase-${activePhase?.id ?? firstPhase.id}`} className="mt-4">
        {phases.map((phase, phaseIdx) => {
          const status =
            activePhaseIdx === -1
              ? phase.status
              : phaseIdx < activePhaseIdx
                ? "complete"
                : phaseIdx === activePhaseIdx
                  ? "active"
                  : "upcoming";

          // Default tab: the active block in the active phase, otherwise Block 1
          const activeIdx =
            phase.id === activePhase?.id
              ? phase.blocks.findIndex((b) => b.start === activeBlock?.start)
              : 0;
          const defaultBlockTab = `block-${Math.max(0, activeIdx)}`;

          return (
            <AccordionItem key={phase.id} value={`phase-${phase.id}`} className="border-border">
              <AccordionTrigger className="py-4 hover:no-underline">
                <div className="flex w-full flex-col items-start gap-1.5 pr-2 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold">
                      Phase {phase.id}: {phase.title}
                    </span>

                    {/* Status Badges */}
                    <Badge
                      className={
                        status === "active"
                          ? "bg-primary/20 text-primary hover:bg-primary/25"
                          : status === "complete"
                          ? "bg-surface-2 text-muted-foreground hover:bg-surface-2/80"
                          : "bg-muted text-muted-foreground hover:bg-muted"
                      }
                    >
                      {status === "active" && "Active"}
                      {status === "complete" && (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="size-3" />
                          Complete
                        </span>
                      )}
                      {status === "upcoming" && "Upcoming"}
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {getPhaseWindow(phase, offsetDays)} &mdash; {phase.summary}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {phase.badges.map((b) => (
                      <Badge key={b} variant="outline" className="border-primary/40 text-[11px] text-primary">
                        {b}
                      </Badge>
                    ))}
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <Tabs defaultValue={defaultBlockTab}>
                  <TabsList className="grid w-full grid-cols-2">
                    {phase.blocks.map((block, i) => (
                      <TabsTrigger key={block.name} value={`block-${i}`} className="text-xs">
                        Block {i + 1}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  {phase.blocks.map((block, i) => (
                    <TabsContent key={block.name} value={`block-${i}`} className="mt-3 space-y-3">
                      <div>
                        <p className="text-sm font-semibold">{block.name}</p>
                        <p className="stat-label mt-0.5">{block.window}</p>
                      </div>
                      <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
                        <Calendar className="size-3.5 shrink-0" />
                        {formatBlockWindow(block.start, block.end, offsetDays)}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {block.focus.map((f) => (
                          <Badge key={f} className="bg-surface-2 text-[11px] text-foreground hover:bg-surface-2">
                            {f}
                          </Badge>
                        ))}
                      </div>
                      <ul className="space-y-1.5">
                        {block.bullets.map((line) => (
                          <li key={line} className="flex gap-2 text-sm text-muted-foreground">
                            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                            {line}
                          </li>
                        ))}
                      </ul>
                    </TabsContent>
                  ))}
                </Tabs>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>

      <div className="mt-6 flex justify-center border-t border-border/40 pb-2 pt-4">
        <RecalibrateModal />
      </div>

      {footerQuote && (
        <div className="space-y-1.5 pt-4 text-center">
          <p className="text-sm font-bold italic text-primary">&ldquo;{footerQuote}&rdquo;</p>
        </div>
      )}
    </section>
  );
}
