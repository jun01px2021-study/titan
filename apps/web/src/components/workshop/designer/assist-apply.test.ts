// "Write it for me" on the open draft (#1176): an answer fills the fields of
// its kind, and undo puts back those and nothing else.
import { describe, expect, test } from "bun:test";

import type { AssistFill } from "@hype/contracts/workshop-assist";
import {
	type DesignerKindId,
	designerKind,
} from "@hype/contracts/workshop-designer";

import { ASSIST_HELP, filledParts, fillPatch, undoPatch } from "./assist-apply";
import {
	type DesignState,
	designProblem,
	designText,
	INITIAL_DESIGN,
	kindColor,
} from "./designer-state";

const description = "Made up.";

const filled = (id: DesignerKindId, fill: Omit<AssistFill, "description">) => {
	const kind = designerKind(id);
	const state: DesignState = { ...INITIAL_DESIGN, kindId: id };
	const patch = fillPatch(state, kind, { ...fill, description });
	return { kind, next: { ...state, ...patch }, patch, state };
};

describe("fillPatch", () => {
	test("a Name Tag keeps its colours and can be submitted", () => {
		const { kind, next } = filled("name-tag", {
			afterName: true,
			color: "ff0000",
			text: "[Pyro#ffaa00mancer]",
		});
		expect(next.tagText).toBe("[Pyromancer]");
		expect(designText(next, kind)).toBe("[Pyro#ffaa00mancer]");
		expect(next.afterName).toBe(true);
		expect(designProblem(next, kind, false)).toBeNull();
	});

	test("a title, a text and a Building Title", () => {
		const title = filled("title", {
			spec: "sweep 7 FF6A3D FFE08A",
			text: "Rocket Rider",
		});
		expect(title.next.titleSpec).toBe("sweep 7 FF6A3D FFE08A");
		expect(designProblem(title.next, title.kind, false)).toBeNull();
		const join = filled("join-message", {
			color: "ffe27a",
			itemName: "Grand Entrance",
			text: "{name} drops in",
		});
		expect(kindColor(join.next, join.kind)).toBe("ffe27a");
		expect(join.next.color).toBe(INITIAL_DESIGN.color);
		expect(join.next.texts.title).toBe(INITIAL_DESIGN.texts.title);
		const building = filled("building-title", {
			color: "ffe27a",
			text: "Free Metal",
		});
		expect(kindColor(building.next, building.kind)).toBe("ffe27a");
	});

	test("paint, dyes and the look", () => {
		expect(filled("paint-can", { spec: "FF6A3D" }).patch).toEqual({
			paintSpec: "FF6A3D",
		});
		expect(filled("chat-dye", { color: "5885a2" }).patch).toEqual({
			color: "5885a2",
		});
		expect(
			filled("name-dye", { dyeBlu: "5885a2", dyeRed: "b8383b" }).patch
		).toEqual({ dyeBlu: "5885a2", dyeRed: "b8383b" });
		expect(filled("death-ragdoll", { look: "Ice" }).patch).toEqual({
			look: "Ice",
		});
	});
});

test("undo puts back the filled fields only", () => {
	const { next, patch, state } = filled("join-message", {
		color: "ffe27a",
		itemName: "Grand Entrance",
		text: "{name} drops in",
	});
	// Typed after the fill: another kind's line and the quality.
	const later: DesignState = {
		...next,
		quality: "Epic",
		texts: { ...next.texts, title: "Typed later" },
	};
	expect({
		...later,
		...undoPatch(state, patch, "join-message")(later),
	}).toEqual({
		...state,
		quality: "Epic",
		texts: { ...state.texts, title: "Typed later" },
	});
});

test("the page says what was filled, and what it can fill for every kind", () => {
	expect(
		filledParts(designerKind("name-tag"), {
			color: "ff0000",
			description: "",
			text: "[Hot]",
		})
	).toBe("tag");
	expect(
		filledParts(designerKind("title"), {
			description,
			spec: "FF6A3D",
			text: "Hot",
		})
	).toBe("text, colours, description");
	expect(ASSIST_HELP.sound.fills).toContain("yours to add");
});
