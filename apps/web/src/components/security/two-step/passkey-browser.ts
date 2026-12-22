// The browser's side of passkeys: the server sends the options, the browser
// shows its own window (fingerprint, face, PIN or security key), and the
// answer goes back to the server. The library loads on first use.
import type {
	startAuthentication,
	startRegistration,
} from "@simplewebauthn/browser";

import { api } from "@/lib/api-client";

type CreateOptions = Parameters<typeof startRegistration>[0]["optionsJSON"];
type AnswerOptions = Parameters<typeof startAuthentication>[0]["optionsJSON"];

/** Where every two-step request goes. */
export const TWO_STEP_API = "/api/core/two-step";

/** False on the server and in a browser without passkeys. */
export const passkeysSupported = (): boolean =>
	typeof window !== "undefined" &&
	typeof window.PublicKeyCredential === "function";

/** Makes a new passkey on this device; the answer to send to the server. */
export async function makePasskey() {
	const [optionsJSON, library] = await Promise.all([
		api.post<CreateOptions>(`${TWO_STEP_API}/passkeys/options`),
		import("@simplewebauthn/browser"),
	]);
	return library.startRegistration({ optionsJSON });
}

/** Asks for a passkey this account has; the answer to send to the server. */
export async function answerPasskey() {
	const [optionsJSON, library] = await Promise.all([
		api.post<AnswerOptions>(`${TWO_STEP_API}/confirm/options`),
		import("@simplewebauthn/browser"),
	]);
	return library.startAuthentication({ optionsJSON });
}

const DEVICES: readonly (readonly [RegExp, string])[] = [
	[/iPhone/, "iPhone"],
	[/iPad/, "iPad"],
	[/Android/, "Android phone"],
	[/Windows/, "Windows PC"],
	[/Macintosh/, "Mac"],
	[/Linux/, "Linux PC"],
];

/** A first name for a passkey made on this device: "Windows PC". */
export const deviceName = (userAgent: string): string =>
	DEVICES.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Passkey";
