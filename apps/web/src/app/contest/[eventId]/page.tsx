"use client";

import type { PublicEvent } from "@tan-party/contracts";
import { useParams } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { CrewGate } from "@/components/CrewGate";
import { Entries } from "@/components/contest/Entries";
import { SongPanel } from "@/components/live/SongQueue";
import { WallPanel } from "@/components/live/Wall";
import { useI18n } from "@/lib/i18n";
import { useRoom } from "@/lib/use-room";

export default function ContestPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { loc } = useI18n();
  return (
    <CrewGate eventId={eventId} roles={["ADMIN", "MC", "MODERATOR", "CHECKIN"]}>
      {(event, role) => (
        <>
          <AppHeader title={loc(event.name)} />
          <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6">
            <Entries eventId={event.id} canReview={role !== "CHECKIN"} />
            {role === "CHECKIN" ? null : <Moderation event={event} />}
          </main>
        </>
      )}
    </CrewGate>
  );
}

function Moderation({ event }: { event: PublicEvent }) {
  const { t } = useI18n();
  // Keeps the wall and song lists current, and knows whether the wall is hidden
  const { state } = useRoom(event.id, "console");
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-label={t.wall.title}>
        <WallPanel eventId={event.id} hidden={state?.wallHidden ?? false} />
      </section>
      <SongPanel eventId={event.id} canAdd={false} />
    </div>
  );
}
