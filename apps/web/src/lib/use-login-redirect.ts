"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ApiError } from "./api";

export function useLoginRedirect(error: Error | null): void {
  const router = useRouter();
  const signedOut = error instanceof ApiError && error.status === 401;
  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);
}
