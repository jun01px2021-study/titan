"use client";

import {
	type MentionQuery,
	settledMentionQuery,
} from "@hype/contracts/mentions";
import { KEYS, TextApi } from "platejs";
import type { PlateEditor } from "platejs/react";
import { useRef } from "react";

import type { CaretBox } from "@/components/core/mention-picker/place";
import { useMentionPicker } from "@/components/core/mention-picker/use-mention-picker";

import { type MentionElement, mentionNode } from "./mention-node";
import { type PageElement, pageNode } from "./page-node";

const SPACE_RE = /\s/u;

/**
 * Editors whose toolbar just put in an `@`: it opens the picker once the
 * editor has the focus back, as a typed one does.
 */
const started = new WeakSet<PlateEditor>();
/** Each editor's picker check, for the toolbar's `@` (`startMention`). */
const reopen = new WeakMap<PlateEditor, () => void>();

/** Where mentions are text: code and links. */
const NOT_HERE = [KEYS.codeBlock, KEYS.link];

/** The `@query` at the caret, and the line of text it is in. */
interface Found {
	at: MentionQuery;
	path: number[];
}

/**
 * The `@query` just before the caret, in the one run of text the caret is
 * in. None while a phone keyboard is building a word (#911), in code or in
 * a link, or with text selected.
 */
function findTyped(editor: PlateEditor, composing: boolean): Found | null {
	const range = editor.selection;
	if (!range) {
		return null;
	}
	const { anchor, focus } = range;
	if (
		anchor.offset !== focus.offset ||
		anchor.path.join() !== focus.path.join()
	) {
		return null;
	}
	const node: unknown = editor.api.node(anchor.path)?.[0];
	if (!TextApi.isText(node) || node[KEYS.code]) {
		return null;
	}
	const at = settledMentionQuery(composing, node.text, anchor.offset);
	if (!at || editor.api.above({ at: anchor.path, match: { type: NOT_HERE } })) {
		return null;
	}
	return { at, path: anchor.path };
}

/** The editor box the page's selection is in. */
const selectedBox = (): HTMLElement | null => {
	const node = window.getSelection()?.anchorNode ?? null;
	const element =
		node instanceof Element ? node : (node?.parentElement ?? null);
	return element?.closest<HTMLElement>("[data-slot=rich-editor]") ?? null;
};

/** The caret on screen. */
function caretBox(): CaretBox | null {
	const selection = window.getSelection();
	if (!selection || selection.rangeCount === 0) {
		return null;
	}
	const range = selection.getRangeAt(0);
	const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
	if (!(rect.top || rect.bottom || rect.left)) {
		return null;
	}
	return { bottom: rect.bottom, left: rect.left, top: rect.top };
}

/**
 * The @ picker in the rich editor (#770). A pick becomes one mention piece
 * (#1224), which the editor writes out as the stored mention
 * `@[Name](/u/<SteamID64>)`. It takes the place of the typed `@query`, and
 * only once a phone keyboard has finished its word (#911). With `pages` the
 * list has the site's pages too (#1757), each kind under its own heading.
 */
export function useEditorMentions(editor: PlateEditor, pages: boolean) {
	const composing = useRef(false);
	// The `@` the list was opened for: moving the caret keeps it open.
	const shown = useRef<string | null>(null);

	const insert = (piece: MentionElement | PageElement) => {
		// The text may have moved on since the list was drawn: read it again.
		const found = findTyped(editor, composing.current);
		if (!found) {
			return;
		}
		const { at, path } = found;
		editor.tf.select({
			anchor: { offset: at.start, path },
			focus: { offset: at.end, path },
		});
		editor.tf.delete();
		editor.tf.insertNodes([piece, { text: " " }], { select: true });
		editor.tf.focus();
	};

	const picker = useMentionPicker({
		onPage: pages ? (page) => insert(pageNode(page)) : undefined,
		onPick: (player) => insert(mentionNode(player.steamId, player.name)),
	});

	/** `changed`: the text changed. Only typing opens an empty `@`. */
	const refresh = (changed: boolean) => {
		const typing = changed || started.has(editor);
		const found = findTyped(editor, composing.current);
		const key = found ? `${found.path.join()}:${found.at.start}` : null;
		const box = found ? selectedBox() : null;
		if (
			!(found && box) ||
			(!typing && found.at.query === "" && shown.current !== key)
		) {
			shown.current = null;
			picker.show(null);
			return;
		}
		shown.current = key;
		started.delete(editor);
		picker.show({ at: found.at, box, measure: caretBox });
	};

	const close = () => {
		shown.current = null;
		picker.show(null);
	};
	reopen.set(editor, () => refresh(true));

	return {
		boxProps: picker.boxProps,
		list: picker.list,
		onBlur: () => {
			composing.current = false;
			close();
		},
		onCompositionEnd: () => {
			composing.current = false;
			// The editor puts the finished word in after this event.
			requestAnimationFrame(() => refresh(true));
		},
		onCompositionStart: () => {
			composing.current = true;
			close();
		},
		onKeyDownCapture: picker.onKeyDown,
		onSelectionChange: () => refresh(false),
		onValueChange: () => refresh(true),
	};
}

/**
 * The toolbar's mention button: an `@` at the caret (after a space when it
 * would join a word), which opens the picker like a typed one.
 */
export function startMention(editor: PlateEditor) {
	const range = editor.selection;
	let lead = "";
	if (range) {
		const before = editor.api.before(range.anchor);
		lead = before
			? editor.api.string({ anchor: before, focus: range.anchor })
			: "";
	}
	started.add(editor);
	editor.tf.insertText(lead && !SPACE_RE.test(lead) ? " @" : "@");
	// The caret is back in the text by the next frame: open the list there.
	requestAnimationFrame(() => reopen.get(editor)?.());
}
