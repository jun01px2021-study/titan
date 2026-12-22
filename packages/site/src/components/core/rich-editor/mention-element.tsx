"use client";

import {
	ElementApi,
	KEYS,
	type Path,
	PathApi,
	type SlateEditor,
	TextApi,
} from "platejs";
import {
	createPlatePlugin,
	PlateElement,
	type PlateElementProps,
	useSelected,
} from "platejs/react";

import { ITEM_KEY, type ItemElement as ItemNode } from "./item-node";
import {
	hasMention,
	linkPiece,
	MENTION_KEY,
	type MentionElement as MentionNode,
	plainWithTokens,
} from "./mention-node";

const LAST_NEWLINE_RE = /\n$/u;

/** The text of a text node and its path, or nothing for anything else. */
function textAt(editor: SlateEditor, path: Path): [string, Path] {
	const node = editor.api.node(path)?.[0];
	return [TextApi.isText(node) ? node.text : "", path];
}

/** A mention while writing: the pill a posted one shows, as one piece. */
export function MentionElement(props: PlateElementProps<MentionNode>) {
	const selected = useSelected();
	return (
		<PlateElement {...props} as="span">
			<span
				className="mention-chip"
				contentEditable={false}
				data-selected={selected ? "" : undefined}
			>
				@{props.element.name}
			</span>
			{props.children}
		</PlateElement>
	);
}

/** An item while writing: its name as one piece; the preview shows its card. */
export function ItemElement(props: PlateElementProps<ItemNode>) {
	const selected = useSelected();
	return (
		<PlateElement {...props} as="span">
			<span
				className="item-chip"
				contentEditable={false}
				data-selected={selected ? "" : undefined}
			>
				{props.element.name}
			</span>
			{props.children}
		</PlateElement>
	);
}

/** Items in the rich editor (#1429). MentionPlugin reads and copies them. */
export const ItemPlugin = createPlatePlugin({
	key: ITEM_KEY,
	node: {
		component: ItemElement,
		isElement: true,
		isInline: true,
		isVoid: true,
	},
});

/**
 * Mentions in the rich editor (#1224), as Ryu's editor keeps them: one
 * piece, stored as the token. A profile link that comes in after an `@` or
 * written `@Name` (a pasted token, a copied post) becomes a mention, and
 * copying writes the token into the plain text, so a paste anywhere on the
 * site keeps who it was. Items (#1429) come in and go out the same way, from
 * a `#` and a link to an item's page.
 */
export const MentionPlugin = createPlatePlugin({
	key: MENTION_KEY,
	node: {
		component: MentionElement,
		isElement: true,
		isInline: true,
		isVoid: true,
	},
}).overrideEditor(({ editor, tf: { normalizeNode, setFragmentData } }) => ({
	transforms: {
		normalizeNode(entry) {
			const [node, path] = entry;
			const isLink = ElementApi.isElement(node) && node.type === KEYS.link;
			const previous = isLink ? PathApi.previous(path) : undefined;
			const [lead, leadPath] = previous ? textAt(editor, previous) : ["", path];
			const found = isLink ? linkPiece(node, lead) : null;
			if (!found) {
				normalizeNode(entry);
				return;
			}
			editor.tf.withoutNormalizing(() => {
				editor.tf.removeNodes({ at: path });
				editor.tf.insertNodes(found.piece, { at: path });
				if (found.atBefore) {
					editor.tf.delete({
						at: {
							anchor: { offset: lead.length - 1, path: leadPath },
							focus: { offset: lead.length, path: leadPath },
						},
					});
				}
			});
		},
		setFragmentData(data, originEvent) {
			setFragmentData(data, originEvent);
			const fragment = editor.api.getFragment();
			if (hasMention(fragment)) {
				data.setData(
					"text/plain",
					plainWithTokens(fragment).replace(LAST_NEWLINE_RE, "")
				);
			}
		},
	},
}));
