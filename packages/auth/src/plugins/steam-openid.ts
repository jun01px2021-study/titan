// Steam's OpenID answer: read the assertion and have Steam confirm it.
import {
	checkAuthenticationBody,
	type OpenIdFields,
} from "./steam-openid-fields";

export const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";
export const OPENID_NS = "http://specs.openid.net/auth/2.0";
const CLAIMED_ID_RE = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;
const REQUIRED_SIGNED = [
	"op_endpoint",
	"claimed_id",
	"identity",
	"return_to",
	"response_nonce",
	"assoc_handle",
];

/**
 * Local checks of the positive assertion. Returns the claimed SteamID64.
 * Reads the same `fields` that `checkWithSteam` sends, never the raw query.
 */
export function parseAssertion(
	fields: OpenIdFields,
	expectedReturnTo: string
): string | null {
	const claimedId = fields.get("openid.claimed_id") ?? "";
	const match = CLAIMED_ID_RE.exec(claimedId);
	const signed = (fields.get("openid.signed") ?? "").split(",");
	const valid =
		fields.get("openid.ns") === OPENID_NS &&
		fields.get("openid.mode") === "id_res" &&
		fields.get("openid.op_endpoint") === STEAM_OPENID_ENDPOINT &&
		fields.get("openid.return_to") === expectedReturnTo &&
		fields.get("openid.identity") === claimedId &&
		REQUIRED_SIGNED.every((field) => signed.includes(field));
	return valid && match ? (match[1] ?? null) : null;
}

/** Ask Steam to verify the signature (`check_authentication` → `is_valid:true`). */
export async function checkWithSteam(
	fields: OpenIdFields,
	doFetch: typeof fetch
): Promise<boolean> {
	const body = checkAuthenticationBody(fields);
	try {
		const res = await doFetch(STEAM_OPENID_ENDPOINT, {
			body,
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			method: "POST",
			signal: AbortSignal.timeout(10_000),
		});
		if (!res.ok) {
			return false;
		}
		const text = await res.text();
		return text.split("\n").some((line) => line.trim() === "is_valid:true");
	} catch {
		return false;
	}
}
