/**
 * The picture of a nameplate or an avatar frame (#1630) while it is designed.
 * One that was just picked is read from the player's own file: it shows at
 * once, and the card picture drawn from it can always be sent.
 */
import { pieceOfId } from "@hype/contracts/flair-piece";
import { SITE_FONT, themeFontFamily } from "@hype/contracts/theme-lettering";

import { uploadUrl } from "@/components/flair/piece-model";

/** Upload id to the address of the picked file, for as long as the page is open. */
const PICKED = new Map<string, string>();

export function rememberPicked(upload: string, file: File): void {
	if (!PICKED.has(upload)) {
		PICKED.set(upload, URL.createObjectURL(file));
	}
}

export const pictureSrc = (upload: string): string =>
	PICKED.get(upload) ?? uploadUrl(upload);

/** The address of the picture in a designed look, or null without one. */
export function piecePicture(look: string): string | null {
	const piece = pieceOfId(look);
	return piece && piece.kind !== "nameStyle" && piece.picture
		? pictureSrc(piece.picture.upload)
		: null;
}

/** Waits for the font of a name style; without it the site's own is drawn. */
export async function fontReady(look: string | undefined): Promise<void> {
	const piece = pieceOfId(look ?? "");
	if (piece?.kind !== "nameStyle" || piece.font === SITE_FONT) {
		return;
	}
	try {
		await document.fonts.load(
			`${piece.weight} 40px "${themeFontFamily(piece.font)}"`
		);
	} catch {
		// Drawn in the site's own font.
	}
}
