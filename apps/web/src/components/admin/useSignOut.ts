"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api, useAction } from "@/lib/api";

export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useAction(async () => {
    await api("POST", "/auth/sign-out", {});
    queryClient.clear();
    router.replace("/login");
  });
}
