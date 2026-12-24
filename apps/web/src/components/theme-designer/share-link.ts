// A design as a link (#1835): `/theme#design=…` holds the whole look, so the
// link works for anyone and nothing about it is stored. What stands after the
// "#" is never sent to a server.
import { isKnownPiece } from "@hype/contracts/flair-catalog";
import {
	cleanLook,
	plainScene,
	type ThemeLook,
} from "@hype/contracts/theme-look";

import { DESIGN_NAME_MAX } from "./design-model";

const MARK = "#design=";
/** Longer than any design; what is longer is not one. */
const CODE_MAX = 6000;
const CODE_RE = /^[\w-]+$/;

export interface SharedDesign {
	look: ThemeLook;
	name: string;
}

/** `bytes` through a compressor or its opposite. */
const through = async (
	bytes: Uint8Array<ArrayBuffer>,
	stream: CompressionStream | DecompressionStream
): Promise<Uint8Array> =>
	new Uint8Array(
		await new Response(
			new Blob([bytes]).stream().pipeThrough(stream)
		).arrayBuffer()
	);

const toCode = (bytes: Uint8Array): string =>
	btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");

const fromCode = (code: string): Uint8Array<ArrayBuffer> =>
	Uint8Array.from(
		atob(code.replaceAll("-", "+").replaceAll("_", "/")),
		(char) => char.charCodeAt(0)
	);

/** True when the design's scene is a picture, which stays out of a link. */
export const hasOwnPicture = ({ scene }: ThemeLook): boolean =>
	scene.kind === "picture";

/** The part of the link after the page's address. */
export async function designHash({
	look,
	name,
}: SharedDesign): Promise<string> {
	const shared = hasOwnPicture(look)
		? { ...look, scene: plainScene(look) }
		: look;
	const text = new TextEncoder().encode(JSON.stringify({ look: shared, name }));
	return MARK + toCode(await through(text, new CompressionStream("deflate")));
}

/** Whether an address brings a design along. */
export const isDesignHash = (hash: string): boolean => hash.startsWith(MARK);

/** The design in a link, or null when it holds none that can be drawn. */
export async function designOfHash(hash: string): Promise<SharedDesign | null> {
	const code = hash.slice(MARK.length);
	if (!(isDesignHash(hash) && CODE_RE.test(code)) || code.length > CODE_MAX) {
		return null;
	}
	try {
		const bytes = await through(
			fromCode(code),
			new DecompressionStream("deflate")
		);
		const raw = JSON.parse(
			new TextDecoder().decode(bytes)
		) as Partial<SharedDesign> | null;
		const look = cleanLook(raw?.look, isKnownPiece);
		// Another member's upload is not ours to use.
		if (!look || hasOwnPicture(look)) {
			return null;
		}
		const name = typeof raw?.name === "string" ? raw.name.trim() : "";
		return { look, name: name.slice(0, DESIGN_NAME_MAX) || "Shared design" };
	} catch {
		return null;
	}
}
