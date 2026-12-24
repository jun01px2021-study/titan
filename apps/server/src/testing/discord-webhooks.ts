// Outbound Discord webhook posts captured from the global fetch, for the
// suites that check announcements, relays and staff alerts without calling
// Discord. Register it at the top level of a test file (it adds hooks).

import { afterAll, afterEach, beforeAll } from "bun:test";
import { sleep } from "bun";

export interface PostedWebhook {
	body: Record<string, unknown>;
	url: string;
}

/** The posts so far and what the next posts are answered with. */
export interface WebhookCapture {
	posted: PostedWebhook[];
	/** The `Retry-After` header in seconds; "" = none. */
	retryAfter: string;
	status: number;
}

/** The first card of a post. */
export const cardOf = (
	post: PostedWebhook | undefined
): { description?: string; title?: string; url?: string } | undefined =>
	(post?.body.embeds as Record<string, string>[] | undefined)?.[0];

/** A post made after the request was answered: waits up to 5 seconds for it. */
export async function waitForPost(
	posted: readonly PostedWebhook[],
	path: string
): Promise<PostedWebhook> {
	for (let i = 0; i < 250; i += 1) {
		const found = posted.find((p) => p.url.includes(path));
		if (found) {
			return found;
		}
		// biome-ignore lint/performance/noAwaitInLoops: polling
		await sleep(20);
	}
	throw new Error(`No Discord post to ${path}`);
}

const DISCORD = "https://discord.com/";
const OK = 204;

/**
 * Replaces the global fetch for the file: Discord posts are recorded and
 * answered with `capture.status` (204 unless a test sets it), anything else
 * goes out. All of it is reset after each test and the real fetch is restored
 * after the file.
 */
export function captureDiscordWebhooks(): WebhookCapture {
	const capture: WebhookCapture = { posted: [], retryAfter: "", status: OK };
	const realFetch = globalThis.fetch;
	beforeAll(() => {
		globalThis.fetch = ((input: Request | string | URL, init?: RequestInit) => {
			const url = String(input instanceof Request ? input.url : input);
			if (url.startsWith(DISCORD)) {
				capture.posted.push({
					body: JSON.parse(String(init?.body ?? "{}")) as Record<
						string,
						unknown
					>,
					url,
				});
				const { retryAfter, status } = capture;
				return Promise.resolve(
					new Response(null, {
						headers: retryAfter ? { "retry-after": retryAfter } : {},
						status,
					})
				);
			}
			return realFetch(input, init);
		}) as typeof fetch;
	});
	afterEach(() => {
		capture.posted.length = 0;
		capture.retryAfter = "";
		capture.status = OK;
	});
	afterAll(() => {
		globalThis.fetch = realFetch;
	});
	return capture;
}
