"use client";

import {
  contestSchema,
  cueSchema,
  prizeSchema,
  quizQuestionSchema,
  type NewCue
} from "@tan-party/contracts";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { useEvent } from "@/components/admin/EventContext";
import { PageHead } from "@/components/admin/PageHead";
import { GamePanel } from "@/components/game/GamePanel";
import { DrawPanel } from "@/components/mc/DrawPanel";
import { ShowPanel } from "@/components/mc/ShowPanel";
import { Soundboard } from "@/components/mc/Soundboard";
import { VotePanel } from "@/components/mc/VotePanel";
import { Button } from "@/components/ui/Button";
import { ErrorText, QueryGate } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

const TABS = ["show", "draw", "vote", "game", "sounds"] as const;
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

  return (
    <>
      <PageHead title={t.admin.program} hint={t.admin.programHint} />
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
        <ShowPanel eventId={event.id} cueId={room.state?.cueId ?? null} disabled={!isLive || room.isDrawing} />
      ) : tab === "draw" ? (
        room.state ? (
          <DrawPanel eventId={event.id} state={room.state} isDrawing={room.isDrawing} isLive={isLive} send={room.send} />
        ) : (
          <QueryGate error={null} onRetry={() => undefined} />
        )
      ) : tab === "vote" ? (
        <VotePanel eventId={event.id} onStage={room.state?.scene === "vote" ? room.state.vote : null} isDrawing={room.isDrawing} />
      ) : tab === "game" ? (
        <GamePanel eventId={event.id} game={room.state?.game ?? null} isLive={isLive} />
      ) : (
        <Soundboard eventId={event.id} bgmId={room.state?.bgm?.soundId ?? null} isLive={isLive} send={room.send} />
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
      name: { th: "iPad Air", en: "iPad Air" },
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
        question: "ปีนี้บริษัทเราจัดงานเลี้ยงธีมอะไร?",
        options: ["Neon Party", "Cowboy", "Medieval", "Outer Space"],
        correct: 0,
        seconds: 15
      })
    );
    await api("POST", `${live}/quiz`, {
      question: "กิจกรรมไหนที่จะแจกของรางวัลใหญ่ที่สุดคืนนี้?",
      options: ["Karaoke", "Lucky Draw", "Photo Wall", "Shake Race"],
      correct: 1,
      seconds: 15
    });
    const starterCues: NewCue[] = [
      { title: t.mc.welcome, action: { type: "scene", scene: "welcome" } },
      { title: `${t.game.race} (${t.game.SOLO})`, action: { type: "game", command: { action: "start_race", mode: "SOLO", seconds: 20 } } },
      { title: quiz1.id ? "Quiz: ธีมงานเลี้ยงปีนี้" : t.game.quiz, action: { type: "game", command: { action: "start_quiz", questionId: quiz1.id } } },
      { title: "โหวตชุดแต่งกายยอดเยี่ยม", action: { type: "vote", categoryId: category.id } },
      { title: "จับรางวัล: Gift Voucher 1,000 บาท", action: { type: "prize", prizeId: voucher.id } },
      { title: t.mc.scores, action: { type: "scene", scene: "scores" } }
    ];
    await api("POST", `${live}/cues`, { cues: starterCues });
    toast(t.admin.starterSeeded);
  }, [`${base}/prizes`, `${base}/contest`, `${live}/quiz`, `${live}/cues`]);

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
