import { cueSchema, type Cue } from "@tan-party/contracts";
import { z } from "zod";
import { toast } from "@/components/ui/Toast";
import { api, useAction, useApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { livePath } from "@/lib/live";

const cuesSchema = z.array(cueSchema);

export function useCues(eventId: string) {
  const { t } = useI18n();
  const path = `${livePath(eventId)}/cues`;
  const cues = useApi(path, cuesSchema);
  const run = useAction(async (cue: Cue) => {
    await api("POST", `${path}/${cue.id}/run`);
    toast(cue.title || t.show.started);
  });
  return { path, cues, run };
}
