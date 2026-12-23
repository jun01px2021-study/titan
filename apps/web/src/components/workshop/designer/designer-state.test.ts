// The designer's state for the text kinds and the titles: the colour reads in game
// chat and is kept apart from a tag's or a dye's own colour, the line is
// checked with the game's rules, and the function is the game's format.
import { describe, expect, test } from "bun:test";

import { designerKind } from "@hype/contracts/workshop-designer";

import {
	artColorOf,
	cardNameOf,
	type DesignState,
	designInput,
	designProblem,
	functionPreview,
	INITIAL_DESIGN,
	itemNameOf,
	previewValues,
} from "./designer-state";

const textState = (patch: Partial<DesignState>): DesignState => ({
	...INITIAL_DESIGN,
	itemName: "Test",
	...patch,
});

describe("text kinds in the designer", () => {
	test("the text colour is the game's, apart from a tag's free colour", () => {
		const state = textState({
			color: "123456",
			kindId: "dead-tag",
			textColor: "8a45ee",
		});
		const kind = designerKind("dead-tag");
		expect(kind.label).toBe("*DEAD* Tag");
		expect(previewValues(state, kind).color).toBe("8a45ee");
		expect(functionPreview(state, kind)).toBe("#8A45EE|RIP");
		expect(designInput(state, null)).toEqual({
			color: "8a45ee",
			kind: "dead-tag",
			tagText: "RIP",
		});
		expect(designProblem(state, kind, false)).toBeNull();
		// A tag keeps its own colour.
		const tag = { ...state, kindId: "chat-dye" as const };
		expect(functionPreview(tag, designerKind("chat-dye"))).toBe("123456");
	});

	test("any colour of the full picker, but not one too dark to read", () => {
		const state = textState({ kindId: "hud-title", textColor: "ffcc00" });
		state.texts = { ...state.texts, "hud-title": "Rocket Jumper" };
		expect(designProblem(state, designerKind("hud-title"), false)).toBeNull();
		state.textColor = "123456";
		expect(designProblem(state, designerKind("hud-title"), false)).toBe(
			"Pick a brighter colour: this one is too dark to read in game chat."
		);
	});

	test("the line is checked with the game's rules", () => {
		const problem = (kindId: DesignState["kindId"], line: string) =>
			designProblem(
				textState({ kindId, texts: { [kindId]: line } }),
				designerKind(kindId),
				false
			);
		expect(problem("join-message", "  {name} is here  ")).toBeNull();
		expect(problem("join-message", "someone is here")).toBe(
			"Put {name} where your name goes."
		);
		expect(problem("leave-message", "{name} left {team}")).toBe(
			"{team} works only in a Join Team Message."
		);
		expect(problem("prefix-divider", "◆")).toContain("Use only these symbols:");
		expect(problem("hud-title", "Admin")).toBe(
			"This text reads like staff, the server or an advert. Choose other words."
		);
		expect(problem("spectator-tag", "")).toBe("Write some text first.");
	});
});

describe("callouts in the designer", () => {
	test("a Chat Bubble is always white, whatever colour was picked before", () => {
		const kind = designerKind("chat-bubble");
		const state = textState({
			kindId: "chat-bubble",
			textColor: "123456",
			texts: { "chat-bubble": "On my way" },
		});
		expect(designProblem(state, kind, false)).toBeNull();
		expect(functionPreview(state, kind)).toBe("#FFFFFF|On my way");
		expect(designInput(state, null)).toEqual({
			color: "ffffff",
			kind: "chat-bubble",
			tagText: "On my way",
		});
	});
});

describe("paint cans and death ragdolls in the designer", () => {
	const paint = designerKind("paint-can");
	const ragdoll = designerKind("death-ragdoll");

	test("a Paint Can holds a gradient or one colour, and needs a name", () => {
		const gradient = "sweep 6 FF6A3D FFB347 FFE08A";
		const state = textState({ kindId: "paint-can", paintSpec: gradient });
		expect(designProblem(state, paint, false)).toBeNull();
		expect(designProblem({ ...state, itemName: "" }, paint, false)).toBe(
			"Give the item a name."
		);
		expect(functionPreview(state, paint)).toBe(gradient);
		expect(artColorOf(paint, previewValues(state, paint))).toBe(gradient);
		expect(designInput(state, null)).toEqual({ gradient, kind: "paint-can" });
		const solid = { ...state, paintSpec: "4FE3D0" };
		expect(functionPreview(solid, paint)).toBe("4FE3D0");
		expect(designInput(solid, null)).toEqual({
			color: "4fe3d0",
			kind: "paint-can",
		});
	});

	test("a Death Ragdoll is one of the game's looks", () => {
		const state = textState({
			itemName: "",
			kindId: "death-ragdoll",
			look: "Gold",
		});
		expect(designProblem(state, ragdoll, false)).toBeNull();
		expect(itemNameOf(state, ragdoll)).toBe("Death Ragdoll: Gold");
		expect(functionPreview(state, ragdoll)).toBe("Gold");
		expect(previewValues(state, ragdoll).look).toBe("Gold");
		expect(designInput(state, null)).toEqual({
			kind: "death-ragdoll",
			look: "Gold",
		});
	});
});

describe("titles in the designer", () => {
	const title = designerKind("title");
	const building = designerKind("building-title");

	test("a Title keeps its gradient and is named by its words", () => {
		const state = textState({
			itemName: "Something else",
			kindId: "title",
			texts: { title: " Rocket Man " },
			titleSpec: "sweep 7 FF7A7A FFC36B",
		});
		expect(designProblem(state, title, false)).toBeNull();
		expect(itemNameOf(state, title)).toBe("Title: Rocket Man");
		expect(cardNameOf(state, title)).toBe("Rocket Man");
		expect(functionPreview(state, title)).toBe("sweep 7 FF7A7A FFC36B");
		expect(artColorOf(title, previewValues(state, title))).toBe(
			"sweep 7 FF7A7A FFC36B"
		);
		expect(designInput(state, null)).toEqual({
			gradient: "sweep 7 FF7A7A FFC36B",
			kind: "title",
			tagText: "Rocket Man",
		});
	});

	test("a Title in one colour", () => {
		const state = textState({ kindId: "title", titleSpec: "4BDEFF" });
		expect(functionPreview(state, title)).toBe("4BDEFF");
		expect(designInput(state, null)).toEqual({
			color: "4bdeff",
			kind: "title",
			tagText: "Rocket Man",
		});
	});

	test("a Building Title has one colour of its own, never the Title's", () => {
		const state = textState({
			kindId: "building-title",
			textColor: "ffcc00",
			titleSpec: "pulse 4 FF7A7A FFC36B",
		});
		expect(itemNameOf(state, building)).toBe("Building Title: Dispenser Here");
		expect(functionPreview(state, building)).toBe("FFCC00");
		expect(designInput(state, null)).toEqual({
			color: "ffcc00",
			kind: "building-title",
			tagText: "Dispenser Here",
		});
	});

	test("words and colours are checked as the server checks them", () => {
		const problem = (patch: Partial<DesignState>) =>
			designProblem(textState({ kindId: "title", ...patch }), title, false);
		expect(problem({ texts: {} })).toBe("Write some text first.");
		expect(problem({ texts: { title: "x".repeat(25) } })).toBe(
			"Use at most 24 characters."
		);
		expect(problem({ titleSpec: "sweep 7 FF7A7A 101010" })).toBe(
			"Pick brighter colours: one of these is too dark to read in the game."
		);
		expect(problem({ titleSpec: "101010" })).toBe(
			"Pick a brighter colour: this one is too dark to read in the game."
		);
	});
});
