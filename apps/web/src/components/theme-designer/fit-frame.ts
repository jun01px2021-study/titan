// How big the page inside the designer's preview (#1783) is drawn.

/**
 * A whole page on a screen, the small card at a player's name, or a page of
 * the website instead of the profile (#1947).
 */
export type Device = "card" | "desktop" | "phone" | "site";

interface Size {
	height: number;
	width: number;
}

/** A desktop profile needs this much room for its wide layout. */
const DESKTOP_WIDTH = 1280;
/** Room for the card at a player's name, and how far it grows. */
const CARD: Size = { height: 480, width: 340 };
const CARD_SCALE_MAX = 1.4;
const PHONE: Size = { height: 800, width: 390 };
/** The widest screen that still gets the phone layout. */
const PHONE_MAX_WIDTH = 767;

/**
 * The page's own size and how far it is scaled to fit `box`. `fill`: the box
 * is the phone's screen itself, so the page takes all of it.
 */
export function fitFrame(
	box: Size,
	device: Device,
	fill: boolean
): Size & { scale: number } {
	if (device === "card") {
		const scale = Math.min(
			CARD_SCALE_MAX,
			box.height / CARD.height,
			box.width / CARD.width
		);
		return { height: box.height / scale, scale, width: box.width / scale };
	}
	if (device === "phone" && !fill) {
		const scale = Math.min(
			1,
			box.height / PHONE.height,
			box.width / PHONE.width
		);
		return { ...PHONE, scale };
	}
	const width =
		device === "desktop" || (device === "site" && !fill)
			? Math.max(DESKTOP_WIDTH, box.width)
			: Math.max(PHONE.width, Math.min(box.width, PHONE_MAX_WIDTH));
	const scale = box.width / width;
	return { height: box.height / scale, scale, width };
}
