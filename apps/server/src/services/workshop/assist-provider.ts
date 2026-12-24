// The one model call of "Write it for me" (#1176): Anthropic's Messages API,
// with fetch. Key, model and address come from the server's settings; any of
// the three missing = off.
//
// Fields as documented at platform.claude.com/docs (read 24 Dec 2026):
// api/messages, manage-claude/api-keys (Bearer), build-with-claude/effort and
// build-with-claude/structured-outputs.
import { z } from "zod";

import { ENV } from "../../env.server";
import { logEvent } from "../../lib/request-log";
import { AssistError } from "./assist-errors";

const API_VERSION = "2026-10-21";
/** Longest answer in tokens, thinking included: bounds what one call costs. */
const MAX_TOKENS = 1500;
/** Below the 20 s after which the page gives up on a request. */
const TIMEOUT_MS = 15_000;

export interface AssistConfig {
	readonly apiKey: string;
	readonly model: string;
	readonly url: string;
}

/** The settings, or null while "Write it for me" is off. */
export function assistConfig(
	env: {
		WORKSHOP_ASSIST_API_KEY?: string;
		WORKSHOP_ASSIST_MODEL?: string;
		WORKSHOP_ASSIST_URL?: string;
	} = ENV
): AssistConfig | null {
	const apiKey = env.WORKSHOP_ASSIST_API_KEY?.trim();
	const model = env.WORKSHOP_ASSIST_MODEL?.trim();
	const url = env.WORKSHOP_ASSIST_URL?.trim();
	return apiKey && model && url ? { apiKey, model, url } : null;
}

export interface ModelAsk {
	/** JSON Schema the answer must have. */
	schema: Record<string, unknown>;
	system: string;
	user: string;
}

const messageReply = z.object({
	content: z.array(z.object({ text: z.string().optional(), type: z.string() })),
	stop_reason: z.string().nullable(),
});
const errorReply = z.object({ error: z.object({ type: z.string().max(64) }) });

/** Never the key, the address, the idea or the answer. */
const noteFailure = (reason: string, status: number) =>
	logEvent("warn", {
		action: "workshop.assist.failed",
		assist: { reason, status },
	});

async function post(
	{ apiKey, model, url }: AssistConfig,
	{ schema, system, user }: ModelAsk,
	timeoutMs: number
): Promise<unknown> {
	let status = 0;
	let reply: unknown;
	try {
		const res = await fetch(url, {
			body: JSON.stringify({
				max_tokens: MAX_TOKENS,
				messages: [{ content: user, role: "user" }],
				model,
				output_config: {
					effort: "low",
					format: { schema, type: "json_schema" },
				},
				system,
			}),
			headers: {
				"anthropic-version": API_VERSION,
				authorization: `Bearer ${apiKey}`,
				"content-type": "application/json",
			},
			method: "POST",
			// The key goes to the set address only.
			redirect: "error",
			signal: AbortSignal.timeout(timeoutMs),
		});
		({ status } = res);
		reply = await res.json();
	} catch (error) {
		const late = error instanceof Error && error.name === "TimeoutError";
		noteFailure(late ? "timeout" : "no-answer", status);
		throw new AssistError(late ? "ASSIST_TIMEOUT" : "ASSIST_UNAVAILABLE", {
			cause: error,
		});
	}
	if (status !== 200) {
		noteFailure(errorReply.safeParse(reply).data?.error.type ?? "http", status);
		throw new AssistError("ASSIST_UNAVAILABLE");
	}
	return reply;
}

/** The model's answer as parsed JSON, not checked yet. One try, no retry. */
export async function askModel(
	config: AssistConfig,
	ask: ModelAsk,
	timeoutMs = TIMEOUT_MS
): Promise<unknown> {
	const reply = messageReply.safeParse(await post(config, ask, timeoutMs));
	if (reply.data?.stop_reason === "refusal") {
		throw new AssistError("ASSIST_REFUSED");
	}
	// Cut off at the token limit, or stopped for another reason: not whole.
	if (reply.data?.stop_reason !== "end_turn") {
		noteFailure(reply.data?.stop_reason ?? "unknown-reply", 200);
		throw new AssistError("ASSIST_UNUSABLE");
	}
	const text = reply.data.content
		.map((block) => (block.type === "text" ? (block.text ?? "") : ""))
		.join("");
	try {
		return JSON.parse(text);
	} catch (error) {
		noteFailure("not-json", 200);
		throw new AssistError("ASSIST_UNUSABLE", { cause: error });
	}
}
