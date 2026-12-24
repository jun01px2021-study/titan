/**
 * The rainbow of the Titan+ chat colours (titantf/titan#168): the colours and
 * how a text is cut into letters. The game draws the same in
 * titan-chat/rainbow-pure.sp, the server for website lines in
 * services/chat/rainbow.ts, and the website preview with `rainbowRuns`.
 */

/** From the first letter to the last. Light, as TF2's chat box is dark. */
export const CHAT_RAINBOW_STOPS = [
	"FF6B6B",
	"FFA94D",
	"FFE066",
	"69DB7C",
	"4DD2FF",
	"7AA2FF",
	"C58BFF",
] as const;

const CHANNELS = [0, 2, 4] as const;

/** The colour of step `run` of `runs`, "RRGGBB". */
export function rainbowColour(run: number, runs: number): string {
	const last = CHAT_RAINBOW_STOPS.length - 1;
	const at = runs > 1 ? Math.min(1, run / (runs - 1)) * last : 0;
	const left = Math.floor(at);
	const from = CHAT_RAINBOW_STOPS[left] ?? CHAT_RAINBOW_STOPS[0];
	const to = CHAT_RAINBOW_STOPS[left + 1] ?? from;
	return CHANNELS.map((start) => {
		const a = Number.parseInt(from.slice(start, start + 2), 16);
		const b = Number.parseInt(to.slice(start, start + 2), 16);
		return Math.round(a + (b - a) * (at - left))
			.toString(16)
			.padStart(2, "0");
	})
		.join("")
		.toUpperCase();
}

/**
 * A blank, or one whole letter: a character with its accents, an emoji with its
 * skin tone and what is joined to it.
 */
const LETTER_RE =
	// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are blanks, as in the plugin
	/[\u0000-\u0020\u00A0]|[^\u0000-\u0020\u00A0](?:[\u0300-\u036F]|\uFE0E|\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D[^\u0000-\u0020\u00A0]?)*/gu;

/** The blanks and whole letters of `text`, in order. */
export const rainbowLetters = (text: string): string[] =>
	text.match(LETTER_RE) ?? [];

/** A space, no-break space or control character: it takes no colour. */
export const isRainbowBlank = (letter: string): boolean =>
	letter <= " " || letter === "\u00A0";

/** `text` with one colour per letter; a blank goes with the letter before it. */
export function rainbowRuns(text: string): { color: string; text: string }[] {
	const letters = rainbowLetters(text);
	const count = letters.filter((letter) => !isRainbowBlank(letter)).length;
	const runs: { color: string; text: string }[] = [];
	let blanks = "";
	for (const letter of letters) {
		const last = runs.at(-1);
		if (!isRainbowBlank(letter)) {
			runs.push({
				color: `#${rainbowColour(runs.length, count)}`,
				text: `${blanks}${letter}`,
			});
			blanks = "";
		} else if (last) {
			last.text += letter;
		} else {
			blanks += letter;
		}
	}
	return runs;
}
