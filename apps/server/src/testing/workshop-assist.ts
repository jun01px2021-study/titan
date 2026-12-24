// Harness of the "Write it for me" HTTP tests (#1176): the Item Designer's
// harness with a stand-in for the model's API on this machine. No real key and
// no real provider.
import { serve } from "bun";

import { setTestEnv } from "./test-env";

export const TEST_KEY = "test-key-not-real";

/** What the stand-in was asked, newest last. */
export const asked: {
	authorization: string | null;
	body: {
		max_tokens: number;
		messages: { content: string; role: string }[];
		model: string;
		system: string;
	};
}[] = [];

let respond: () => Response = () => new Response("not set", { status: 500 });

const provider = serve({
	fetch: async (request) => {
		asked.push({
			authorization: request.headers.get("authorization"),
			body: (await request.json()) as (typeof asked)[number]["body"],
		});
		return respond();
	},
	hostname: "127.0.0.1",
	port: 0,
});

export const PROVIDER_URL = `http://127.0.0.1:${provider.port}/v1/messages`;
export const stopProvider = () => provider.stop(true);

setTestEnv({
	WORKSHOP_ASSIST_API_KEY: TEST_KEY,
	WORKSHOP_ASSIST_MODEL: "test-model",
	WORKSHOP_ASSIST_URL: PROVIDER_URL,
});

/** The next answers of the stand-in, whatever it is asked. */
export const answerWith = (next: () => Response): void => {
	respond = next;
};

/** A whole answer of the Messages API around `text`. */
export const messageOf = (text: string, stopReason = "end_turn"): Response =>
	Response.json({ content: [{ text, type: "text" }], stop_reason: stopReason });

export const answerJson = (answer: unknown): void =>
	answerWith(() => messageOf(JSON.stringify(answer)));

export const { app, call, db, makeUser } = await import("./workshop-designer");
