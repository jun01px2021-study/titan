import { describe, expect, test } from "bun:test";
import { createSlateEditor } from "platejs";

import { basePlugins, markdownToValue, valueToMarkdown } from "./markdown";
import { TabPlugin, takesTab } from "./tab";

const item = (indent: number) => ({ indent, listStyleType: "disc" });

describe("takesTab", () => {
	test("plain text never keeps Tab, also when it is indented", () => {
		expect(takesTab([{}], 0, false)).toBe(false);
		expect(takesTab([{}], 0, true)).toBe(false);
		expect(takesTab([{ indent: 2 }], 0, true)).toBe(false);
	});

	test("an item goes one step under the one above it, no further", () => {
		expect(takesTab([item(1)], 0, false)).toBe(false);
		expect(takesTab([{}, item(1)], 1, false)).toBe(false);
		expect(takesTab([item(1), item(1)], 1, false)).toBe(true);
		expect(takesTab([item(1), item(2)], 1, false)).toBe(false);
	});

	test("Shift+Tab takes a nested item back, then leaves", () => {
		expect(takesTab([item(1), item(2)], 1, true)).toBe(true);
		expect(takesTab([item(1), item(1)], 1, true)).toBe(false);
	});
});

describe("Tab in the editor", () => {
	const editorOf = (markdown: string) => {
		const editor = createSlateEditor({
			plugins: [...basePlugins, TabPlugin],
			value: markdownToValue(markdown),
		});
		editor.tf.select(editor.api.end([]));
		return editor;
	};
	/** Whether the editor kept the key: then the focus stays in the box. */
	const press = (editor: ReturnType<typeof editorOf>, reverse = false) =>
		Boolean(editor.tf.tab({ reverse }));

	test("leaves a paragraph and a code block as they are", () => {
		for (const text of ["Hello", "```\ncode\n```"]) {
			const editor = editorOf(text);
			const before = valueToMarkdown(editor.children);
			expect(press(editor)).toBe(false);
			expect(press(editor, true)).toBe(false);
			expect(valueToMarkdown(editor.children)).toBe(before);
		}
	});

	test("nests a list item once, takes it back once, then lets go", () => {
		const editor = editorOf("- one\n- two");
		expect(press(editor)).toBe(true);
		expect(valueToMarkdown(editor.children)).toContain("  - two");
		expect(press(editor)).toBe(false);
		expect(press(editor, true)).toBe(true);
		expect(valueToMarkdown(editor.children)).not.toContain("  - two");
		expect(press(editor, true)).toBe(false);
	});
});
