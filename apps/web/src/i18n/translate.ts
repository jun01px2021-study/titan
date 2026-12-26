/** The strings of one language: the English text and its translation. */
export type Messages = Readonly<Record<string, string>>;

/** What goes into a text's placeholders: `{count}` takes `count`. */
export type Values = Readonly<Record<string, number | string>>;

/** Turns an English text of the site into the viewer's language. */
export type Translate = (text: string, values?: Values) => string;

const PLACEHOLDER = /\{(\w+)\}/g;

/** The placeholders of a text, sorted, as the tests compare them. */
export const placeholdersOf = (text: string): string[] =>
	[...text.matchAll(PLACEHOLDER)].map(([, name = ""]) => name).toSorted();

/** `text` in the language of `messages`, else in English. */
export function translate(
	messages: Messages,
	text: string,
	values?: Values
): string {
	const found = (Object.hasOwn(messages, text) && messages[text]) || text;
	return values
		? found.replace(PLACEHOLDER, (whole, name: string) =>
				String(values[name] ?? whole)
			)
		: found;
}

/**
 * The English text with its values filled in: for a helper that is also read
 * where no translation is at hand.
 */
export const plainEnglish: Translate = (text, values) =>
	translate({}, text, values);
