"use client";

import { publicEventSchema } from "@tan-party/contracts";
import { useRouter } from "next/navigation";
import { api, useAction } from "@/lib/api";

/** Copies the setup of an event: with simulated guests to rehearse, or empty for the next party. */
export function useClone(path: string) {
  const router = useRouter();
  return useAction(async (rehearsal: boolean) => {
    const copy = publicEventSchema.parse(await api("POST", `${path}/clone`, { rehearsal }));
    router.push(rehearsal ? `/mc/${copy.id}` : `/dashboard/${copy.id}`);
  }, ["/v1/events"]);
}
