import { Polar } from "@polar-sh/sdk";
import { type Fetcher, HTTPClient } from "@polar-sh/sdk/lib/http.js";

/**
 * The Polar API version every request is pinned to (#733). Without a
 * `Polar-Version` header Polar answers with its Current version, which moves
 * on its own schedule (to 2027-01 on 11 January 2027). Move this only after
 * reading Polar's API changelog for the new version. Webhook payloads have
 * their own version, set on the webhook endpoint in Polar.
 */
export const POLAR_API_VERSION = "2026-10";

export interface PolarConfig {
	POLAR_ACCESS_TOKEN?: string | undefined;
	POLAR_SERVER?: string | undefined;
}

/** The SDK's HTTP client with `Polar-Version` added to every request. */
export function pinnedPolarHttpClient(fetcher?: Fetcher) {
	const client = new HTTPClient(fetcher ? { fetcher } : {});
	client.addHook("beforeRequest", (request) => {
		const pinned = new Request(request);
		pinned.headers.set("Polar-Version", POLAR_API_VERSION);
		return pinned;
	});
	return client;
}

/** The only place a Polar SDK client is made; a test keeps it that way. */
export function createPolarClient(config: PolarConfig) {
	return new Polar({
		accessToken: config.POLAR_ACCESS_TOKEN ?? "",
		httpClient: pinnedPolarHttpClient(),
		server: config.POLAR_SERVER === "production" ? "production" : "sandbox",
	});
}

export interface PolarSandboxCall {
	body?: unknown;
	/** Tests only: answers instead of the network. */
	fetcher?: Fetcher;
	method: "DELETE" | "GET" | "PATCH" | "POST";
	path: string;
	token: string;
}

/**
 * One plain request to Polar's sandbox, with the pinned version, for the card
 * test (#1566). The address is fixed, so a live token is refused.
 */
export async function polarSandbox<T>(call: PolarSandboxCall): Promise<T> {
	const { body, fetcher, method, path, token } = call;
	const res = await pinnedPolarHttpClient(fetcher).request(
		new Request(`https://sandbox-api.polar.sh/v1${path}`, {
			body: body === undefined ? null : JSON.stringify(body),
			headers: {
				authorization: `Bearer ${token}`,
				"content-type": "application/json",
			},
			method,
		})
	);
	const text = await res.text();
	if (!res.ok) {
		throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 500)}`);
	}
	return (text ? JSON.parse(text) : null) as T;
}
