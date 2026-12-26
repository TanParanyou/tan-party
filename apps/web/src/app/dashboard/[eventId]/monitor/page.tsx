"use client";

import { wonPrizeSchema } from "@tan-party/contracts";
import { Eye, EyeOff, TriangleAlert, VolumeX } from "lucide-react";
import { z } from "zod";
import { Dot } from "@/components/admin/EventShell";
import { useEvent, useStageStatus } from "@/components/admin/EventContext";
import { usePending } from "@/components/admin/usePending";
import { AnnouncementButton } from "@/components/live/Announcement";
import { ApprovalQueue } from "@/components/monitor/ApprovalQueue";
import { CheckinPanel } from "@/components/monitor/CheckinPanel";
import { EventLog } from "@/components/monitor/EventLog";
import { OnStage } from "@/components/monitor/OnStage";
import { ShowSteps } from "@/components/monitor/ShowSteps";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Stats } from "@/components/ui/Stats";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

const winnersSchema = z.array(wonPrizeSchema);
/** Winners are not pushed; a draw happens every few minutes. */
const WINNERS_POLL_MS = 15_000;

export default function MonitorPage() {
  const { t } = useI18n();
  const { event, path, room } = useEvent();
  const stage = useStageStatus();
  const pending = usePending(event.id);
  const winners = useApi(`${path}/winners`, winnersSchema, { refetchInterval: WINNERS_POLL_MS });
  const panic = useAction((hidden: boolean) => api("POST", `${livePath(event.id)}/wall/panic`, { hidden }));
  const { state, stats, status } = room;
  const isLive = status === "live";

  if (status === "denied") return <p role="alert">{t.common.denied}</p>;
  if (!state || !stats) return <QueryGate error={null} onRetry={room.reconnect} />;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">{t.admin.monitor}</h1>
        <AnnouncementButton announcement={state.announcement} isLive={isLive} send={room.send} />
        <Button
          disabled={!isLive}
          onClick={() => {
            if (room.send({ type: "soundboard_stop" })) toast(t.admin.soundStopped);
          }}
        >
          <VolumeX size={18} aria-hidden />
          {t.admin.stopSound}
        </Button>
        <Button
          variant={state.wallHidden ? "primary" : "ember"}
          isLoading={panic.isPending}
          onClick={() => panic.mutate(!state.wallHidden)}
        >
          {panic.isPending ? null : state.wallHidden ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}
          {state.wallHidden ? t.wall.restore : t.admin.hideWall}
        </Button>
      </div>
      <ErrorText error={panic.error ?? winners.error} />
      {!isLive ? (
        <Alert>{t.admin.offlineAlert}</Alert>
      ) : stage === "lost" ? (
        <Alert>
          {t.admin.stageAlert}
          <a href={`/stage/${event.id}`} target="_blank" className={buttonClass("outline", "ml-auto")}>
            {t.admin.reopenStage}
          </a>
        </Alert>
      ) : null}
      <Stats
        items={[
          { label: t.admin.online, value: stats.online, unit: t.admin.devices },
          { label: t.admin.checkedIn, value: stats.checkedIn, unit: fill(t.admin.ofPeople, { n: stats.total }) },
          { label: t.admin.pending, value: pending.isReady ? pending.items.length : "-", unit: t.admin.items },
          {
            label: t.admin.toHandOver,
            value: winners.data?.filter((winner) => winner.status === "WON" && !winner.claimedAt).length ?? "-",
            unit: t.admin.prizes
          },
          {
            label: t.admin.stage,
            value: (
              <span className="inline-flex items-center gap-2 font-sans text-base">
                <Dot tone={{ on: "on", lost: "bad", off: "off" }[stage] as "on" | "bad" | "off"} />
                {{ on: t.admin.connected, lost: t.admin.lost, off: t.admin.notOpen }[stage]}
              </span>
            )
          }
        ]}
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* One column below xl: the wrappers dissolve so the next step and the queue can go first */}
        <div className="grid min-w-0 gap-5 max-xl:contents">
          <OnStage state={state} pendingPosts={pending.items.filter(({ kind }) => kind === "wall").length} />
          <CheckinPanel checkedIn={stats.checkedIn} total={stats.total} />
        </div>
        <div className="grid min-w-0 gap-5 max-xl:contents">
          <div className="min-w-0 max-xl:-order-1">
            <ShowSteps cueId={state.cueId} />
          </div>
          <div className="min-w-0 max-xl:-order-1">
            <ApprovalQueue pending={pending} />
          </div>
          <EventLog />
        </div>
      </div>
    </>
  );
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card bg-bad-bg px-4 py-2.5 font-medium text-bad">
      <TriangleAlert size={18} aria-hidden className="shrink-0" />
      {children}
    </div>
  );
}
