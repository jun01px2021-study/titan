// Authenticator app codes (RFC 6238: HMAC-SHA1, 6 digits, 30 seconds), the
// settings every authenticator app understands. Pure: no database, no env.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { TOTP_DIGITS, TOTP_PERIOD_SECONDS } from "@hype/contracts/two-step";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** 160 bits, the length RFC 4226 recommends. */
const SECRET_BYTES = 20;
/** Clocks may be one step off either way. */
const DRIFT_STEPS = 1;

export function base32(bytes: Uint8Array): string {
	let bits = "";
	for (const byte of bytes) {
		bits += byte.toString(2).padStart(8, "0");
	}
	let out = "";
	for (let i = 0; i < bits.length; i += 5) {
		out += BASE32[Number.parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
	}
	return out;
}

export const newTotpSecret = (): Buffer => randomBytes(SECRET_BYTES);

export const totpStep = (now: number): number =>
	Math.floor(now / 1000 / TOTP_PERIOD_SECONDS);

/** The code of one time step (RFC 4226 dynamic truncation). */
export function totpCode(secret: Uint8Array, step: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(step));
	const mac = createHmac("sha1", secret).update(counter).digest();
	const offset = mac.readUInt8(mac.length - 1) % 16;
	// The top bit is dropped so the number is never negative.
	const number = mac.readUInt32BE(offset) % 2 ** 31;
	return String(number % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

const same = (a: string, b: string): boolean =>
	a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * The time step `code` belongs to, or null when it is wrong. The caller must
 * refuse a step at or below the last one it accepted.
 */
export function matchTotp(
	secret: Uint8Array,
	code: string,
	now = Date.now()
): number | null {
	const current = totpStep(now);
	let match: number | null = null;
	for (let drift = -DRIFT_STEPS; drift <= DRIFT_STEPS; drift += 1) {
		if (same(totpCode(secret, current + drift), code)) {
			match = current + drift;
		}
	}
	return match;
}

/** The link an authenticator app reads from the QR code. */
export function totpUri(
	secret: Uint8Array,
	{ account, issuer }: { account: string; issuer: string }
): string {
	const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
	const query = new URLSearchParams({
		algorithm: "SHA1",
		digits: String(TOTP_DIGITS),
		issuer,
		period: String(TOTP_PERIOD_SECONDS),
		secret: base32(secret),
	});
	return `otpauth://totp/${label}?${query.toString()}`;
}

const GROUPS_OF_FOUR = /.{1,4}/g;

/** The key to type by hand, in groups of four. */
export const totpKey = (secret: Uint8Array): string =>
	(base32(secret).match(GROUPS_OF_FOUR) ?? []).join(" ");
