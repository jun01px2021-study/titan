// The rules of a pane that is resized by its edge (hooks/use-resize-handle.ts,
// components/resize-handle.tsx): the limits, the keys and the saved value.
// Pure, so they are unit tested (resize.test.ts) apart from the pointer work.

/** Arrow key step; with Shift the step is `RESIZE_STEP * 4`. */
export const RESIZE_STEP = 16;

/** The pane as it is now, and how far it may go, in pixels. */
export interface ResizeBounds {
	/**
	 * The width it closes to (a column of icons) when it is dragged well under
	 * `min`; without it `min` is the narrowest.
	 */
	closed?: number | undefined;
	max: number;
	min: number;
	width: number;
}

/** The limits of a pane beside another one. */
export interface PaneLimits {
	max: number;
	min: number;
	/** The most the pane may take of the row it stands in (0 to 1). */
	share: number;
}

/**
 * The channel list on the chat page, on the website and in the launcher: a
 * name and its last message still fit, and the conversation keeps room.
 */
export const CHAT_LIST_LIMITS: PaneLimits = { max: 560, min: 260, share: 0.55 };

/** `width` held to the limits, in whole pixels; `min` wins over `max`. */
export const clampWidth = (
	width: number,
	{ max, min }: Pick<ResizeBounds, "max" | "min">
): number => Math.round(Math.max(min, Math.min(max, width)));

/**
 * The width a drag to `asked` gives: held to the limits, or closed once the
 * pointer is nearer to the closed width than to the narrowest open one.
 */
export function dragWidth(asked: number, bounds: ResizeBounds): number {
	const { closed, min } = bounds;
	return closed !== undefined && asked < (closed + min) / 2
		? closed
		: clampWidth(asked, bounds);
}

/**
 * The width after a key press on the handle, `"reset"` for the default width,
 * or null for a key the handle does not use.
 */
export function widthForKey(
	key: string,
	shift: boolean,
	bounds: ResizeBounds
): number | "reset" | null {
	const step = shift ? RESIZE_STEP * 4 : RESIZE_STEP;
	switch (key) {
		case "ArrowLeft":
			return bounds.closed !== undefined && bounds.width <= bounds.min
				? bounds.closed
				: clampWidth(bounds.width - step, bounds);
		case "ArrowRight":
			return clampWidth(bounds.width + step, bounds);
		case "Home":
			return bounds.min;
		case "End":
			return Math.max(bounds.min, bounds.max);
		case "Enter":
			return "reset";
		default:
			return null;
	}
}

/** The widest the pane may be in a row `rowWidth` px wide. */
export const paneMaxFor = (rowWidth: number, limits: PaneLimits): number =>
	Math.max(
		limits.min,
		Math.min(limits.max, Math.floor(rowWidth * limits.share))
	);

/**
 * A chosen width as CSS. The share is a percentage of the row, so a smaller
 * window narrows the pane by itself and a bigger one gives the choice back.
 * `unit`: `vw` for a pane whose row is the window.
 */
export const paneWidthCss = (
	width: number,
	limits: PaneLimits,
	unit: "%" | "vw" = "%"
): string =>
	`clamp(${limits.min}px, ${clampWidth(width, limits)}px, ${Math.round(limits.share * 100)}${unit})`;

const DIGITS = /^\d{1,5}$/;

/** A saved width, or null (the default width) for anything that is not one. */
export function parsePaneWidth(
	saved: string | null | undefined,
	limits: PaneLimits
): number | null {
	return saved && DIGITS.test(saved) ? clampWidth(Number(saved), limits) : null;
}
