"use client";

import { z } from "zod";
import { useApi } from "./api";

const namesSchema = z.array(z.string());

export const useStageNames = (eventId: string): string[] =>
  useApi(`/v1/events/${eventId}/stage-names`, namesSchema).data ?? [];
