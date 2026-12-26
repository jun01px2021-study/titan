/**
 * What Tab does in the rich editor (#2171). Everywhere on the page it moves
 * the focus, so the editor only keeps it where it changes the depth of a list
 * item: Tab puts an item one step under the one above it, Shift+Tab takes it
 * one step back. Where neither is possible, and in any other text, Tab leaves
 * the box. That way nobody who uses only the keyboard gets stuck in it.
 */
import { createSlatePlugin, type SlateEditor } from "platejs";

/** The parts of a block that say it is a list item, and how deep. */
interface ListBlock {
	indent?: number;
	listStyleType?: string;
}

const depthOf = (block: ListBlock | undefined): number =>
	block?.listStyleType ? (block.indent ?? 1) : 0;

/** Whether Tab changes the depth of the block at `index` of its neighbours. */
export function takesTab(
	blocks: readonly ListBlock[],
	index: number,
	reverse: boolean
): boolean {
	const depth = depthOf(blocks[index]);
	if (depth === 0) {
		return false;
	}
	return reverse ? depth > 1 : depthOf(blocks[index - 1]) >= depth;
}

/** Whether the caret is in a list item that Tab moves. */
function inMovableItem(editor: SlateEditor, reverse: boolean): boolean {
	const path = editor.api.block()?.[1];
	const index = path?.at(-1);
	if (!path || index === undefined) {
		return false;
	}
	const parent =
		path.length > 1 ? editor.api.node(path.slice(0, -1))?.[0] : editor;
	return takesTab(
		(parent?.children ?? []) as readonly ListBlock[],
		index,
		reverse
	);
}

/** Last in the list of plugins, so it is asked before the others' Tab. */
export const TabPlugin = createSlatePlugin({ key: "tabKey" }).overrideEditor(
	({ editor, tf: { tab } }) => ({
		transforms: {
			tab: (options) =>
				inMovableItem(editor, Boolean(options?.reverse)) ? tab(options) : false,
		},
	})
);
