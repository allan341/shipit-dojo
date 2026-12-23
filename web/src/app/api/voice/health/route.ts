import { requireUser } from "@/lib/auth";
import { route } from "@/lib/api";
import { voiceHealth, voiceSettings } from "@/lib/voice";

export const GET = route(async () => {
  await requireUser();
  return Response.json({ service: await voiceHealth(), settings: voiceSettings() });
});
