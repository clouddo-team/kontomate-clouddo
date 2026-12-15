import { ApiError, finance } from "@/lib/api";

/**
 * Daily AI limits are guardrails on the user's own AI credit (Settings → AI). When one is reached, withAiLimit()
 * asks the user; if they agree, usage.allow_more lifts that limit for the rest of the day and the call is repeated.
 * <AiLimitPromptHost /> (src/components/AiLimitPrompt.tsx, mounted once in App) shows the question.
 */
export type LimitAsk = { kind: string; answer: (ok: boolean) => void };
let show: ((ask: LimitAsk) => void) | null = null;
export const setLimitAsker = (fn: ((ask: LimitAsk) => void) | null) => { show = fn; };

const askUser = (kind: string) => new Promise<boolean>((answer) => (show ? show({ kind, answer }) : answer(false)));

export async function withAiLimit<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const kind = e instanceof ApiError ? /^quota_reached:(assistant|import|categorize)$/.exec(e.code ?? "")?.[1] : undefined;
    if (!kind || !(await askUser(kind))) throw e;
    await finance("usage.allow_more", { kind });
    return run();
  }
}

