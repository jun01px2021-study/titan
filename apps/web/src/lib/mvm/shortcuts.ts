// The Mission Maker's keyboard shortcuts (#1618): which keys do what.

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

export type EditAction = "copy" | "cut" | "redo" | "undo";

interface Shortcut {
	action: EditAction;
	key: string;
	/** With Ctrl, or Cmd on a Mac. */
	mod?: boolean;
	shift?: boolean;
}

const SHORTCUTS: readonly Shortcut[] = [
	{ action: "undo", key: "z", mod: true },
	{ action: "redo", key: "z", mod: true, shift: true },
	{ action: "redo", key: "y", mod: true },
	{ action: "copy", key: "c", mod: true },
	{ action: "cut", key: "x", mod: true },
];

const LATIN = /^[\x20-\x7e]+$/;
const LETTER_CODE = /^Key([A-Z])$/;

/** The key pressed: on a Cyrillic or Greek keyboard, the letter it sits on. */
function keyOf({ code, key }: KeyPress): string {
	const letter = LATIN.test(key) ? undefined : LETTER_CODE.exec(code)?.[1];
	return (letter ?? key).toLowerCase();
}

/** What the keys do, or null for nothing. */
export function actionOf(press: KeyPress): EditAction | null {
	if (press.altKey) {
		return null;
	}
	const key = keyOf(press);
	const mod = press.ctrlKey || press.metaKey;
	const found = SHORTCUTS.find(
		(shortcut) =>
			shortcut.key === key &&
			(shortcut.mod ?? false) === mod &&
			(shortcut.shift ?? false) === press.shiftKey
	);
	return found?.action ?? null;
}
