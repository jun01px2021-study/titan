// The builder's HUD as the launcher's commands take it (lib/huds.ts): the
// layout as text, and the player's own fonts as base64.
import type { HudDesign } from "./huds";

/** The most `String.fromCharCode` takes at once in every webview. */
const CHUNK = 0x80_00;

export function bytesToBase64(bytes: Uint8Array): string {
	let binary = "";
	for (let at = 0; at < bytes.length; at += CHUNK) {
		binary += String.fromCharCode(...bytes.subarray(at, at + CHUNK));
	}
	return btoa(binary);
}

export function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
	const binary = atob(text);
	const bytes = new Uint8Array(binary.length);
	for (let at = 0; at < binary.length; at += 1) {
		bytes[at] = binary.charCodeAt(at);
	}
	return bytes;
}

/** `fonts`: the builder's font files of this layout. */
export async function designOf(
	layout: string,
	fonts: readonly { file: Blob; id: string; name: string }[]
): Promise<HudDesign> {
	return {
		fonts: await Promise.all(
			fonts.map(async ({ file, id, name }) => ({
				data: bytesToBase64(new Uint8Array(await file.arrayBuffer())),
				id,
				name,
			}))
		),
		layout,
	};
}

/**
 * The HUDs that make room for `name`, as the player reads them: one with the
 * same name is what it was before this change.
 */
export const makingRoom = (inUse: readonly string[], name: string) =>
	inUse.map((other) => (other === name ? `${other} (older)` : other));
