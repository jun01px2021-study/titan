// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: mirrors titan-api's lane functions one to one
// The HTTP side of one plugin model: every request, and the network faults
// between the box and the API (listed in plugin.ts).
import { sleep } from "bun";
import { realNow } from "./clock";
import type { BoxStats, PluginBox } from "./plugin";

export const REQUEST_TIMEOUT_MS = 10_000;

/* --------------------------------- network ------------------------------- */

export class PluginHttp {
	private readonly box: PluginBox;
	private readonly stats: BoxStats;

	constructor(box: PluginBox) {
		this.box = box;
		this.stats = box.stats;
	}

	async request(
		kind: string,
		method: string,
		path: string,
		body?: unknown,
		headers: Record<string, string> = {}
	): Promise<Response> {
		this.stats.requests[kind] = (this.stats.requests[kind] ?? 0) + 1;
		const fault = this.box.net;
		if (fault === "lb503") {
			return new Response(
				JSON.stringify({ error: { code: "UPSTREAM", message: "503" } }),
				{ headers: { "content-type": "application/json" }, status: 503 }
			);
		}
		if (fault === "hang") {
			await sleep(REQUEST_TIMEOUT_MS);
			this.stats.timeouts += 1;
			throw new Error("timeout (hang)");
		}
		const init: RequestInit = {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers: {
				authorization: `Bearer ${this.box.token}`,
				"x-forwarded-proto": "https",
				...(body === undefined ? {} : { "content-type": "application/json" }),
				...headers,
			},
			method,
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		};
		const url = `${this.box.baseUrl()}/api/game/v1${path}`;
		const began = realNow();
		try {
			if (fault === "dup") {
				const [a, b] = await Promise.allSettled([
					fetch(url, init),
					fetch(url, {
						...init,
						signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
					}),
				]);
				if (b.status === "fulfilled") {
					b.value.text().catch(() => "");
				}
				if (a.status === "rejected") {
					throw a.reason;
				}
				return a.value;
			}
			const res = await fetch(url, init);
			if (fault === "lost") {
				await res.text().catch(() => "");
				// The client gives up after its timeout; the server already applied.
				await sleep(Math.max(0, REQUEST_TIMEOUT_MS - (realNow() - began)));
				throw new Error("timeout (response lost)");
			}
			return res;
		} catch (error) {
			if (
				String(error).includes("timeout") ||
				String(error).includes("Timeout")
			) {
				this.stats.timeouts += 1;
			}
			throw error;
		}
	}
}
