/// <reference types="bun" />

// The class row (#1912): its portraits, its dots and its keys.

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { classOfKey, stepClass } from "./class-keys";
import { ClassPicker, ClassTicks } from "./class-picker";

const ignore = () => undefined;
const press = (key: string, held: Partial<KeyboardEvent> = {}) =>
	classOfKey({
		altKey: false,
		ctrlKey: false,
		key,
		metaKey: false,
		shiftKey: false,
		...held,
	});

describe("the row", () => {
	test("shows nine portraits, the picked one's name and a mark on it", () => {
		const html = renderToStaticMarkup(
			<ClassPicker at="pyro" onPick={ignore} />
		);
		// The tags: React also adds a preload link with each picture's address.
		expect(html.match(/<img /g)).toHaveLength(9);
		expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
		expect(html).toContain(">Pyro</p>");
		expect(html).not.toContain("data-filled");
	});

	test("a dot marks each class that has something", () => {
		const html = renderToStaticMarkup(
			<ClassPicker at="scout" filled={["scout", "spy"]} onPick={ignore} />
		);
		expect(html.match(/data-filled/g)).toHaveLength(2);
		expect(html).toContain('title="Spy, key 9, has items picked"');
	});

	test("a filter has All before them", () => {
		const html = renderToStaticMarkup(
			<ClassPicker at={null} onAll={ignore} onPick={ignore} />
		);
		expect(html).toContain(">All classes</p>");
		expect(html).toContain(">All</button>");
	});
});

describe("the ticks", () => {
	const ticks = (ticked: Parameters<typeof ClassTicks>[0]["ticked"]) =>
		renderToStaticMarkup(
			<ClassTicks can={["scout", "medic"]} onChange={ignore} ticked={ticked} />
		);

	test("a class that can't have the item can't be ticked", () => {
		const html = ticks(["scout"]);
		expect(html.match(/disabled=""/g)).toHaveLength(7);
		expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
	});

	test("All is on once every class that can is ticked", () => {
		expect(
			ticks(["medic", "scout"]).match(/aria-pressed="true"/g)
		).toHaveLength(3);
	});
});

describe("the keys", () => {
	test("1 to 9 pick a class in TF2's order", () => {
		expect(press("1")).toBe("scout");
		expect(press("5")).toBe("heavy");
		expect(press("9")).toBe("spy");
		expect(press("0")).toBeUndefined();
		expect(press("a")).toBeUndefined();
	});

	test("a browser shortcut with a number stays the browser's", () => {
		expect(press("1", { ctrlKey: true })).toBeUndefined();
		expect(press("1", { metaKey: true })).toBeUndefined();
	});

	test("the arrows go round the row", () => {
		expect(stepClass("scout", "ArrowRight")).toBe("soldier");
		expect(stepClass("scout", "ArrowLeft")).toBe("spy");
		expect(stepClass("spy", "ArrowDown")).toBe("scout");
		expect(stepClass("scout", "Enter")).toBeUndefined();
	});

	test("the arrows also reach All, where there is one", () => {
		expect(stepClass("scout", "ArrowLeft", true)).toBeNull();
		expect(stepClass(null, "ArrowRight", true)).toBe("scout");
		expect(stepClass(null, "ArrowLeft", true)).toBe("spy");
	});
});
