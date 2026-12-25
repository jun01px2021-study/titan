// OpenCode Go, the AI that writes the daily updates (#1999): its chat API, with
// fetch. The key comes from the server's settings (OPENCODE_API_KEY) and goes
// to this one address only; unset = no AI. Fields and model as in Ryu's release
// notes, which use the same service.
import { z } from "zod";

import { ENV } from "../../../env.server";

const API_URL = "https://opencode.ai/zen/go/v1/chat/completions";
const MODEL = "deepseek-v4.1-flash";
/** It thinks first, and the thinking counts: too low cuts the answer off. */
const MAX_TOKENS = 32_000;
const TIMEOUT_MS = 180_000;

export interface AiAsk {
	/** Keeps the calls about one day together at the service. */
	session: string;
	signal?: AbortSignal;
	system: string;
	user: string;
}

/** The answer of the AI; throws when there is none, with a reason to log. */
export type AskAi = (ask: AiAsk) => Promise<string>;

const replySchema = z.object({
	choices: z
		.array(
			z.object({
				finish_reason: z.string().nullish(),
				message: z.object({ content: z.string().nullish() }),
			})
		)
		.min(1),
});

/** Asks with this key. */
export const openCode =
	(apiKey: string): AskAi =>
	async ({ session, signal, system, user }) => {
		const timeout = AbortSignal.timeout(TIMEOUT_MS);
		const res = await fetch(API_URL, {
			body: JSON.stringify({
				max_tokens: MAX_TOKENS,
				messages: [
					{ content: system, role: "system" },
					{ content: user, role: "user" },
				],
				model: MODEL,
				reasoning_effort: "low",
				temperature: 0.2,
			}),
			headers: {
				authorization: `Bearer ${apiKey}`,
				"content-type": "application/json",
				"x-opencode-session": session,
			},
			method: "POST",
			redirect: "error",
			signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
		});
		if (!res.ok) {
			throw new Error(`the AI answered ${res.status}`);
		}
		const reply = replySchema.safeParse(await res.json());
		const choice = reply.data?.choices[0];
		const text = choice?.message.content?.trim();
		if (!text || choice?.finish_reason !== "stop") {
			throw new Error(`no whole answer (${choice?.finish_reason ?? "empty"})`);
		}
		return text;
	};

/** The AI of this server, or null while no key is set. */
export function serverAi(): AskAi | null {
	const apiKey = ENV.OPENCODE_API_KEY?.trim();
	return apiKey ? openCode(apiKey) : null;
}
