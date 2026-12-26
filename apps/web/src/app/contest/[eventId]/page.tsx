"use client";

import { can, type EventRole, type PublicEvent } from "@tan-party/contracts";
import { Eye, EyeOff, UserCheck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { PageHead } from "@/components/admin/PageHead";
import { StaffBar } from "@/components/admin/StaffBar";
import { usePending } from "@/components/admin/usePending";
import { CrewGate } from "@/components/CrewGate";
import { RoomStatus } from "@/components/RoomStatus";
import { Entries } from "@/components/contest/Entries";
import { SongPanel } from "@/components/live/SongQueue";
import { WallPanel } from "@/components/live/Wall";
import { ApprovalQueue } from "@/components/monitor/ApprovalQueue";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { api, useAction } from "@/lib/api";
import { fill, useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";
import { useRoom } from "@/lib/use-room";

type ModTab = "queue" | "wall" | "songs" | "entries";

export default function ContestPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { t, loc } = useI18n();
  return (
    <CrewGate eventId={eventId} permission="contest:entries_read">
      {(event, role) =>
        !can(role, "wall:moderate") ? (
          <>
            <AppHeader title={loc(event.name)}>
              <StaffBar event={event} role={role} />
              <Link href={`/desk/${event.id}`} className={buttonClass()}>
                <UserCheck size={18} aria-hidden />
                {t.desk.backToDesk}
              </Link>
            </AppHeader>
            <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
              <Entries eventId={event.id} canReview={false} />
            </main>
          </>
        ) : (
          <ModerationConsole event={event} role={role} />
        )
      }
    </CrewGate>
  );
}

function ModerationConsole({ event, role }: { event: PublicEvent; role: EventRole }) {
  const { t, loc } = useI18n();
  const [tab, setTab] = useState<ModTab>("queue");
  const { status, state } = useRoom(event.id, "console");
  const pending = usePending(event.id);
  const panic = useAction((hidden: boolean) => api("POST", `${livePath(event.id)}/wall/panic`, { hidden }));

  const wallWaiting = pending.items.filter((item) => item.kind === "wall").length;
  const songWaiting = pending.items.filter((item) => item.kind === "song").length;
  const entryWaiting = pending.items.filter((item) => item.kind === "entry").length;
  const wallHidden = state?.wallHidden ?? false;

  return (
    <>
      <AppHeader title={loc(event.name)}>
        <StaffBar event={event} role={role} />
        <RoomStatus status={status} />
      </AppHeader>
      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6">
        <PageHead title={t.desk.moderatorTitle}>
          <Button
            variant={wallHidden ? "primary" : "outline"}
            isLoading={panic.isPending}
            onClick={() => panic.mutate(!wallHidden)}
          >
            {panic.isPending ? null : wallHidden ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}
            {wallHidden ? t.wall.restore : t.admin.hideWall}
          </Button>
        </PageHead>
        <ErrorText error={panic.error} />
        <div className="overflow-x-auto">
          <Segmented
            label={t.desk.moderatorTitle}
            value={tab}
            onChange={setTab}
            options={[
              { value: "queue", label: fill(t.admin.tabQueue, { n: pending.items.length }) },
              { value: "wall", label: fill(t.admin.tab_wall, { n: wallWaiting }) },
              { value: "songs", label: fill(t.admin.tab_song, { n: songWaiting }) },
              { value: "entries", label: fill(t.admin.tab_entry, { n: entryWaiting }) }
            ]}
          />
        </div>
        {tab === "queue" ? (
          <ApprovalQueue pending={pending} />
        ) : tab === "wall" ? (
          <WallPanel eventId={event.id} hidden={wallHidden} />
        ) : tab === "songs" ? (
          <SongPanel eventId={event.id} canAdd={false} />
        ) : (
          <Entries eventId={event.id} canReview />
        )}
      </main>
    </>
  );
}
