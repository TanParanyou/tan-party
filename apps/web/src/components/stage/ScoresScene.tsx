"use client";

import type { Scoreboard } from "@tan-party/contracts";
import { Bars, useTeamRows } from "@/components/live/Bars";
import { useI18n } from "@/lib/i18n";

export function ScoresScene({ scores }: { scores: Scoreboard | null }) {
  const { t } = useI18n();
  const teams = useTeamRows(scores?.teams ?? []);
  if (!scores || scores.people.length === 0) {
    return <p className="m-auto text-[3.4cqw] font-bold">{t.points.empty}</p>;
  }
  return (
    <div className="flex min-h-0 w-full flex-1 items-start gap-[3cqw]">
      <section className="flex min-w-0 flex-1 flex-col gap-[0.8cqw]">
        <h3 className="text-[2.2cqw] font-bold">{t.points.people}</h3>
        <div className={scores.teams.length > 0 ? "text-[1.6cqw]" : "text-[2.6cqw]"}>
          <Bars rows={scores.people} split={scores.teams.length === 0} />
        </div>
      </section>
      {scores.teams.length > 0 ? (
        <section className="flex min-w-0 flex-1 flex-col gap-[0.8cqw]">
          <h3 className="text-[2.2cqw] font-bold">{t.points.teams}</h3>
          <div className="text-[1.6cqw]">
            <Bars rows={teams} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
