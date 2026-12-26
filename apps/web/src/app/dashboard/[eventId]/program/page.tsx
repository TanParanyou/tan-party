"use client";

import {
  contestSchema,
  cueSchema,
  prizeSchema,
  quizQuestionSchema,
  type NewCue
} from "@tan-party/contracts";
import { SlidersHorizontal, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { z } from "zod";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { GamePanel } from "@/components/game/GamePanel";
import { BackdropPanel } from "@/components/mc/BackdropPanel";
import { DrawPanel } from "@/components/mc/DrawPanel";
import { ShowPanel } from "@/components/mc/ShowPanel";
import { Soundboard } from "@/components/mc/Soundboard";
import { VotePanel } from "@/components/mc/VotePanel";
import { Button, buttonClass } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

const TABS = ["show", "draw", "vote", "game", "sounds", "backdrops"] as const;
type Tab = (typeof TABS)[number];

const prizesSchema = z.array(prizeSchema);
const cuesSchema = z.array(cueSchema);
const questionsSchema = z.array(quizQuestionSchema);
const idSchema = z.object({ id: z.string() });

export default function ProgramPage() {
  const { t } = useI18n();
  const { event, room } = useEvent();
  const [tab, setTab] = useState<Tab>("show");
  const isLive = room.status === "live";
  const mode = event.isRehearsal ? "live" : "prep";

  return (
    <>
      <PageHead title={t.admin.program} hint={t.admin.programHint} />
      {mode === "prep" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-wash px-4 py-3 text-sm">
          <p className="text-ink-muted">{t.admin.prepModeNotice}</p>
          <Link href={`/mc/${event.id}`} className={buttonClass("outline")}>
            <SlidersHorizontal size={16} aria-hidden />
            {t.admin.openMc}
          </Link>
        </div>
      ) : null}
      <StarterBanner eventId={event.id} />
      <div className="overflow-x-auto">
        <Segmented
          label={t.admin.program}
          value={tab}
          onChange={setTab}
          options={TABS.map((value) => ({ value, label: t.mc[value] }))}
        />
      </div>
      {tab === "show" ? (
        <ShowPanel eventId={event.id} cueId={room.state?.cueId ?? null} disabled={!isLive || room.isDrawing} mode={mode} />
      ) : tab === "draw" ? (
        <DrawPanel eventId={event.id} state={room.state} isDrawing={room.isDrawing} isLive={isLive} mode={mode} send={room.send} />
      ) : tab === "vote" ? (
        <VotePanel eventId={event.id} onStage={room.state?.scene === "vote" ? room.state.vote : null} isDrawing={room.isDrawing} mode={mode} />
      ) : tab === "game" ? (
        <GamePanel eventId={event.id} game={room.state?.game ?? null} isLive={isLive} mode={mode} />
      ) : tab === "sounds" ? (
        <Soundboard eventId={event.id} bgmId={room.state?.bgm?.soundId ?? null} isLive={isLive} mode={mode} send={room.send} />
      ) : (
        <BackdropPanel eventId={event.id} backdrop={room.state?.backdrop ?? null} isLive={isLive} mode={mode} send={room.send} />
      )}
    </>
  );
}

function StarterBanner({ eventId }: { eventId: string }) {
  const { t } = useI18n();
  const base = `/v1/events/${eventId}`;
  const live = livePath(eventId);
  const prizes = useApi(`${base}/prizes`, prizesSchema);
  const cues = useApi(`${live}/cues`, cuesSchema);
  const questions = useApi(`${live}/quiz`, questionsSchema);
  const contest = useApi(`${base}/contest`, contestSchema);

  const seed = useAction(async () => {
    await api("POST", `${base}/prizes`, {
      name: { th: t.admin.starterPrize1, en: "iPad Air" },
      quantity: 1,
      pool: "CHECKED_IN"
    });
    const voucher = idSchema.parse(
      await api("POST", `${base}/prizes`, {
        name: { th: "Gift Voucher 1,000 บาท", en: "Gift Voucher 1,000 THB" },
        quantity: 5,
        pool: "CHECKED_IN"
      })
    );
    await api("POST", `${base}/prizes`, {
      name: { th: "รางวัลพิเศษทุกแผนก", en: "Special All-Staff Prize" },
      quantity: 3,
      pool: "ALL"
    });
    const category = idSchema.parse(
      await api("POST", `${base}/contest/categories`, {
        name: { th: "ชุดแต่งกายยอดเยี่ยม", en: "Best Dressed" },
        quota: 2,
        blind: true
      })
    );
    const quiz1 = idSchema.parse(
      await api("POST", `${live}/quiz`, {
        question: t.admin.starterQuiz1Q,
        options: [t.admin.starterQuiz1A1, t.admin.starterQuiz1A2, t.admin.starterQuiz1A3, t.admin.starterQuiz1A4],
        correct: 0,
        seconds: 15
      })
    );
    await api("POST", `${live}/quiz`, {
      question: t.admin.starterQuiz2Q,
      options: [t.admin.starterQuiz2A1, t.admin.starterQuiz2A2, t.admin.starterQuiz2A3, t.admin.starterQuiz2A4],
      correct: 1,
      seconds: 15
    });
    const starterCues: NewCue[] = [
      { title: t.mc.welcome, action: { type: "scene", scene: "welcome" } },
      { title: `${t.game.race} (${t.game.SOLO})`, action: { type: "game", command: { action: "start_race", mode: "SOLO", seconds: 20 } } },
      { title: t.admin.starterCueQuiz, action: { type: "game", command: { action: "start_quiz", questionId: quiz1.id } } },
      { title: t.admin.starterCueVote, action: { type: "vote", categoryId: category.id } },
      { title: t.admin.starterCueDraw, action: { type: "prize", prizeId: voucher.id } },
      { title: t.mc.scores, action: { type: "scene", scene: "scores" } }
    ];
    await api("POST", `${live}/cues`, { cues: starterCues });
    await api("POST", `${live}/backdrops/youtube`, {
      name: "Lo-Fi Neon Stage",
      url: "https://www.youtube.com/watch?v=jfKfPfyJRdk"
    });
    await api("POST", `${live}/backdrops/youtube`, {
      name: "Concert Lights Loop",
      url: "https://www.youtube.com/watch?v=5qap5aO4i9A"
    });
    toast(t.admin.starterSeeded);
  }, [`${base}/prizes`, `${base}/contest`, `${live}/quiz`, `${live}/cues`, `${live}/backdrops`]);

  const isLoaded = Boolean(prizes.data && cues.data && questions.data && contest.data);
  const isEmpty =
    isLoaded &&
    (prizes.data?.length ?? 0) === 0 &&
    (cues.data?.length ?? 0) === 0 &&
    (questions.data?.length ?? 0) === 0;

  if (!isEmpty) return null;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-card border border-dashed border-line-strong bg-wash px-5 py-4">
      <Sparkles size={22} aria-hidden className="shrink-0 text-ink-muted" />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{t.admin.starterTitle}</p>
        <p className="text-sm text-ink-muted">{t.admin.starterHint}</p>
        <ErrorText error={seed.error} />
      </div>
      <Button variant="primary" isLoading={seed.isPending} onClick={() => seed.mutate(undefined)}>
        {seed.isPending ? null : <Sparkles size={18} aria-hidden />}
        {t.admin.starterButton}
      </Button>
    </div>
  );
}
