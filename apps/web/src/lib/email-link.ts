// Sign in with a one-time link sent by email (#208): the two Better Auth
// calls (packages/auth/src/plugins/email-link.ts). Same origin, so the
// session cookie it sets is first-party.

export interface EmailLinkResult {
	/** Token for /banned when the account is banned. */
	ban?: string;
	code?: string;
	message?: string;
	ok: boolean;
}

async function post(path: string, body: unknown): Promise<EmailLinkResult> {
	try {
		const res = await fetch(`/api/auth${path}`, {
			body: JSON.stringify(body),
			credentials: "same-origin",
			headers: { "content-type": "application/json" },
			method: "POST",
		});
		if (res.ok) {
			return { ok: true };
		}
		const error = (await res.json().catch(() => ({}))) as {
			ban?: unknown;
			code?: unknown;
			message?: unknown;
		};
		let message = typeof error.message === "string" ? error.message : undefined;
		if (res.status === 429) {
			message = "Too many tries. Wait a few minutes and try again.";
		}
		return {
			ban: typeof error.ban === "string" ? error.ban : undefined,
			code: typeof error.code === "string" ? error.code : undefined,
			message,
			ok: false,
		};
	} catch {
		return { message: "You look offline. Try again.", ok: false };
	}
}

/** Ask for a link; the answer is the same whether or not the address has an account. */
export const requestEmailLink = (email: string) =>
	post("/sign-in/email-link", { email });

/** Use up the link's token and sign this browser in. */
export const redeemEmailLink = (token: string) =>
	post("/sign-in/email-link/verify", { token });
