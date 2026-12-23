/**
 * What the browser suite's site needs to send real web push (#1532): the jobs
 * on, and a key pair made for this run. The pair stays in memory and goes to
 * the server's environment only: nothing prints or stores it.
 */
export async function pushEnv(): Promise<Record<string, string>> {
	const pair = await crypto.subtle.generateKey(
		{ name: "ECDSA", namedCurve: "P-256" },
		true,
		["sign", "verify"]
	);
	const point = await crypto.subtle.exportKey("raw", pair.publicKey);
	const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
	if (!d) {
		throw new Error("the key pair has no private part");
	}
	return {
		JOBS_ENABLED: "true",
		PUSH_ENABLED: "true",
		VAPID_PRIVATE_KEY: d,
		VAPID_PUBLIC_KEY: Buffer.from(point).toString("base64url"),
		// The push services want a real contact address, not localhost.
		VAPID_SUBJECT: "https://titan.tf",
	};
}
