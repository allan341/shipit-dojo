import { currentUser } from "@/lib/auth";
import { route } from "@/lib/api";
import { llmMode } from "@/lib/llm";

export const GET = route(async () => {
  const user = await currentUser();
  return Response.json({ user, mode: llmMode() });
});
