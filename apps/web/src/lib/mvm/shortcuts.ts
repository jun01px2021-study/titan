// The Mission Maker's keyboard shortcuts (#1618): which keys do what, and the
// list of them in the help dialog.

/** What a key event says, and a test can too. */
export interface KeyPress {
	altKey: boolean;
	/** The key's place on the keyboard, for alphabets other than Latin. */
	code: string;
	ctrlKey: boolean;
	key: string;
	metaKey: boolean;
	shiftKey: boolean;
}

export type EditAction =
	| "addRobots"
	| "addWave"
	| "copy"
	| "cut"
	| "duplicate"
	| "endSelect"
	| "help"
	| "nextWave"
	| "openWave"
	| "previousWave"
	| "redo"
	| "remove"
	| "select"
	| "selectAll"
	| "undo";

interface Keys {
	/** Whether Shift is held does not matter: it differs between keyboards. */
	anyShift?: boolean;
	key: string;
	/** With Ctrl, or Cmd on a Mac. */
	mod?: boolean;
	shift?: boolean;
}

interface Row {
	/** Without one the keys work elsewhere: on a grip, or in the browser. */
	action?: EditAction;
	does: string;
	/** Each of these does it. */
	keys: readonly Keys[];
	/** Goes on while the key is held down. */
	repeats?: boolean;
	/** Shown instead of the keys. */
	shown?: readonly (readonly string[])[];
}

interface Group {
	rows: readonly Row[];
	title: string;
}

const DIGITS = "123456789";

export const SHORTCUT_GROUPS: readonly Group[] = [
	{
		rows: [
			{
				action: "undo",
				does: "Undo",
				keys: [{ key: "z", mod: true }],
				repeats: true,
			},
			{
				action: "redo",
				does: "Redo",
				keys: [
					{ key: "z", mod: true, shift: true },
					{ key: "y", mod: true },
				],
				repeats: true,
			},
			{ action: "copy", does: "Copy", keys: [{ key: "c", mod: true }] },
			{ action: "cut", does: "Cut", keys: [{ key: "x", mod: true }] },
			{ does: "Paste", keys: [{ key: "v", mod: true }] },
			{
				action: "duplicate",
				does: "Duplicate",
				keys: [{ key: "d", mod: true }],
			},
			{
				action: "remove",
				does: "Delete",
				keys: [{ key: "delete" }, { key: "backspace" }],
			},
		],
		title: "The wave, squad or support you last pressed",
	},
	{
		rows: [
			{
				action: "openWave",
				does: "Open a wave",
				keys: [...DIGITS].map((key) => ({ anyShift: true, key })),
				shown: [["1"], ["9"]],
			},
			{
				action: "nextWave",
				does: "Next wave",
				keys: [{ key: "n" }],
				repeats: true,
			},
			{
				action: "previousWave",
				does: "Previous wave",
				keys: [{ key: "p" }],
				repeats: true,
			},
			{ action: "addWave", does: "New wave", keys: [{ key: "w" }] },
			{ action: "addRobots", does: "Add robots", keys: [{ key: "r" }] },
			{ does: "Randomize", keys: [{ key: "d" }] },
		],
		title: "Waves",
	},
	{
		rows: [
			{
				action: "select",
				does: "Start or stop selecting",
				keys: [{ key: "s" }],
			},
			{
				action: "selectAll",
				does: "Select all squads",
				keys: [{ key: "a", mod: true }],
			},
			{
				does: "Select one more",
				keys: [{ key: "click", mod: true }],
			},
			{
				does: "Select up to here",
				keys: [{ key: "click", shift: true }],
			},
			{
				action: "endSelect",
				does: "Stop selecting",
				keys: [{ key: "escape" }],
			},
		],
		title: "Several squads",
	},
	{
		rows: [
			{
				does: "Move in its list",
				keys: [{ key: "arrowup" }, { key: "arrowdown" }],
			},
			{
				does: "To the wave before or after",
				keys: [
					{ key: "arrowleft", shift: true },
					{ key: "arrowright", shift: true },
				],
			},
		],
		title: "On a squad's grip",
	},
	{
		rows: [
			{
				action: "help",
				does: "Show these keys",
				keys: [{ anyShift: true, key: "?" }],
			},
		],
		title: "Help",
	},
];

const LATIN = /^[\x20-\x7e]+$/;
const LETTER_CODE = /^Key([A-Z])$/;

/** The key pressed: on a Cyrillic or Greek keyboard, the letter it sits on. */
export function keyOf({ code, key }: Pick<KeyPress, "code" | "key">): string {
	const letter = LATIN.test(key) ? undefined : LETTER_CODE.exec(code)?.[1];
	return (letter ?? key).toLowerCase();
}

const ROWS = SHORTCUT_GROUPS.flatMap(({ rows }) => rows);

/** What the keys do, or null for nothing. */
export function shortcutOf(
	press: KeyPress
): { action: EditAction; repeats: boolean } | null {
	if (press.altKey) {
		return null;
	}
	const key = keyOf(press);
	const mod = press.ctrlKey || press.metaKey;
	const row = ROWS.find((one) =>
		one.keys.some(
			(keys) =>
				keys.key === key &&
				(keys.mod ?? false) === mod &&
				(keys.anyShift || (keys.shift ?? false) === press.shiftKey)
		)
	);
	return row?.action
		? { action: row.action, repeats: row.repeats ?? false }
		: null;
}

const KEY_NAMES: Readonly<Record<string, string>> = {
	arrowdown: "↓",
	arrowleft: "←",
	arrowright: "→",
	arrowup: "↑",
	backspace: "Backspace",
	click: "click",
	delete: "Del",
	escape: "Esc",
};

/** The keys of a row as they are written, each way to press it on its own. */
export const writtenKeys = (
	{ keys, shown }: Pick<Row, "keys" | "shown">,
	mac: boolean
): readonly (readonly string[])[] =>
	shown ??
	keys.map(({ key, mod, shift }) => [
		...(mod ? [mac ? "⌘" : "Ctrl"] : []),
		...(shift ? ["Shift"] : []),
		KEY_NAMES[key] ?? key.toUpperCase(),
	]);
