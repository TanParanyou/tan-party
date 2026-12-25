import type { Scene } from "@tan-party/contracts";
import { Gamepad2, Gift, MessageSquareText, Mic, QrCode, Shirt, Star, type LucideIcon } from "lucide-react";

export const SCENES: { scene: Scene; Icon: LucideIcon }[] = [
  { scene: "welcome", Icon: QrCode },
  { scene: "draw", Icon: Gift },
  { scene: "vote", Icon: Shirt },
  { scene: "game", Icon: Gamepad2 },
  { scene: "karaoke", Icon: Mic },
  { scene: "wall", Icon: MessageSquareText },
  { scene: "scores", Icon: Star }
];
