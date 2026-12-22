import { useEffect, useState } from "react";
import { serverNow } from "@/lib/clock";

/** Whole seconds until a moment on the server's clock; 0 once it has passed. */
export function useCountdown(at: number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((at - now) / 1000));
}
