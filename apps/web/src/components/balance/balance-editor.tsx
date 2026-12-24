"use client";

import { isTextList } from "@hype/contracts/balance/lists";

import { LineEditor } from "./line-editor";
import { type EditorProps, WeaponEditor } from "./weapon-editor";

/** The editor for an entry of the list: a weapon's attributes, or a text. */
export function BalanceEditor(props: EditorProps) {
	return isTextList(props.list) ? (
		<LineEditor {...props} />
	) : (
		<WeaponEditor {...props} />
	);
}
