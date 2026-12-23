// Recovery codes: one-time codes for when the phone or passkey is not at
// hand. The server makes them (@hype/contracts/two-step) as two groups of
// five, "K7M2Q-9TXRD": capital letters and digits without look-alikes, so a
// code can be read out and typed on any keyboard.
import { RECOVERY_CODE_HALF } from "@hype/contracts/two-step";

const CHARS = RECOVERY_CODE_HALF * 2;
/** At this many codes left (or fewer) the page asks to make new ones. */
export const RECOVERY_CODES_LOW = 2;

const NOT_CODE_CHAR = /[^A-Z0-9]/g;
const RECOVERY_CODE = /^[A-Z0-9]{5}-[A-Z0-9]{5}$/;

/**
 * What the recovery code field holds after the browser hands us `raw`: capital
 * letters and digits, cut to 10, with the dash put in after the fifth. So
 * "k7m2q9txrd", "K7M2Q 9TXRD" and "k7m2q-9txrd" all become "K7M2Q-9TXRD".
 */
export function formatRecoveryCode(raw: string): string {
	const chars = raw.toUpperCase().replace(NOT_CODE_CHAR, "").slice(0, CHARS);
	return chars.length > RECOVERY_CODE_HALF
		? `${chars.slice(0, RECOVERY_CODE_HALF)}-${chars.slice(RECOVERY_CODE_HALF)}`
		: chars;
}

/** A full recovery code in the shown format. */
export const isRecoveryCode = (value: string): boolean =>
	RECOVERY_CODE.test(value);

export type RecoveryCodesLevel = "none" | "low" | "ok";

/** How the page talks about the codes that are left. */
export function recoveryCodesLevel(left: number): RecoveryCodesLevel {
	if (left <= 0) {
		return "none";
	}
	return left <= RECOVERY_CODES_LOW ? "low" : "ok";
}

/**
 * The text file behind "Download": plain lines a person can print. `madeOn`
 * is an already formatted date, so this stays free of clocks and locales.
 */
export function recoveryCodesFile({
	account,
	codes,
	madeOn,
}: {
	account: string;
	codes: readonly string[];
	madeOn: string;
}): string {
	return [
		"titan.tf recovery codes",
		`Account: ${account}`,
		`Made on: ${madeOn}`,
		"",
		"Each code works once. Use one when you cannot use your authenticator",
		"app or passkey. Keep this file where only you can read it.",
		"",
		...codes.map((code, i) => `${String(i + 1).padStart(2, " ")}. ${code}`),
		"",
		"Making new codes in Settings, Security turns these off.",
		"",
	].join("\r\n");
}

/** The codes as one block for the clipboard, one per line. */
export const recoveryCodesClipboard = (codes: readonly string[]): string =>
	codes.join("\n");
