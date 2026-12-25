// The designer's state for the text kinds and the titles: the colour reads in game
// chat and is kept apart from a tag's or a dye's own colour, the line is
// checked with the game's rules, and the function is the game's format.
import { describe, expect, test } from "bun:test";

import { idOfPiece, pieceOfId } from "@hype/contracts/flair-piece";
import { isMadePieceId, isOwnPieceId } from "@hype/contracts/flair-piece-id";
import { nameColours, PIECE_START } from "@hype/contracts/flair-piece-options";
import { designerKind } from "@hype/contracts/workshop-designer";

import {
	artColorOf,
	cardNameOf,
	type DesignState,
	designInput,
	designProblem,
	functionPreview,
	INITIAL_DESIGN,
	isSiteKind,
	itemNameOf,
	lookId,
	openedPiece,
	previewValues,
	uploadedPicture,
	withPiece,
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

describe("kinds that are one picture", () => {
	const id = `${"0".repeat(26)}ab12cd`;
	const url = `https://media.example.test/uploads/${id}.webp`;

	test("the studio's address holds the upload the design is sent with", () => {
		expect(uploadedPicture(url)).toEqual({ id, url });
		expect(uploadedPicture("https://media.example.test/a.webp")).toBeNull();
		expect(uploadedPicture("")).toBeNull();
	});

	test("a trail and an emote need a picture, and name their files after it", () => {
		const paths = {
			emote: "ws_test_ab12cd",
			trail: "materials/Titan2/Content/Items/trail/ws_test_ab12cd.vmt",
		};
		for (const kindId of ["emote", "trail"] as const) {
			const kind = designerKind(kindId);
			const empty = textState({ kindId });
			expect(designProblem(empty, kind, false)).toBe("Make a picture first.");
			expect(functionPreview(empty, kind)).toBe("");
			const made = textState({ kindId, pictures: { [kindId]: { id, url } } });
			expect(designProblem(made, kind, false)).toBeNull();
			expect(functionPreview(made, kind)).toBe(paths[kindId]);
			expect(previewValues(made, kind).picture).toBe(url);
			expect(designInput(made, null)).toEqual({ kind: kindId, picture: id });
			expect(isSiteKind(kind)).toBe(false);
		}
	});

	test("a badge has no function and shows on the website", () => {
		const badge = designerKind("badge");
		const state = textState({
			kindId: "badge",
			pictures: { badge: { id, url } },
		});
		expect(functionPreview(state, badge)).toBe("");
		expect(isSiteKind(badge)).toBe(true);
		expect(designProblem({ ...state, itemName: "" }, badge, false)).toBe(
			"Give the item a name."
		);
		// The picture of one kind is not the picture of another.
		expect(previewValues(state, designerKind("emote")).picture).toBe("");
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

describe("looks of the website in the designer", () => {
	const PLATE = { ...PIECE_START.nameplate, colours: ["#112233"] };
	const drawn: DesignState = {
		...textState({ kindId: "nameplate" }),
		...withPiece(PLATE)(INITIAL_DESIGN),
	};

	test("an item and the player's own have ids of their own", () => {
		expect(isMadePieceId(lookId(drawn, "nameplate", true))).toBe(true);
		expect(isOwnPieceId(lookId(drawn, "nameplate", false))).toBe(true);
	});

	test("the preview and the submission hold the look as an item", () => {
		const look = lookId(drawn, "nameplate", true);
		const kind = designerKind("nameplate");
		expect(previewValues(drawn, kind).look).toBe(look);
		expect(designInput(drawn, null)).toEqual({ kind: "nameplate", look });
		expect(designProblem(drawn, kind, false)).toBeNull();
	});

	test("a change to one design leaves the other two", () => {
		expect(drawn.pieces.nameplate.colours).toEqual(["#112233"]);
		expect(drawn.pieces.frame).toEqual(PIECE_START.frame);
		expect(drawn.pieces.nameStyle).toEqual(PIECE_START.nameStyle);
	});

	test("a saved design opens in its own designer, as it was saved", () => {
		const piece = lookId(drawn, "nameplate", false);
		const saved = { id: "a1", name: "Night", piece };
		const opened = openedPiece(INITIAL_DESIGN, saved);
		expect(opened).toMatchObject({
			editing: { nameplate: "a1" },
			itemName: "Night",
			kindId: "nameplate",
		});
		const state = { ...INITIAL_DESIGN, ...opened };
		expect(lookId(state, "nameplate", false)).toBe(piece);
		expect(openedPiece(INITIAL_DESIGN, { ...saved, piece: "x" })).toBeNull();
	});

	test("opening and saving a name again and again changes no colour", () => {
		const style = nameColours(PIECE_START.nameStyle, ["#ffff00", "#000080"]);
		let piece = idOfPiece(style, false);
		piece = lookId(
			{
				...INITIAL_DESIGN,
				...openedPiece(INITIAL_DESIGN, { id: "a", name: "A", piece }),
			},
			"nameStyle",
			false
		);
		const again = {
			...INITIAL_DESIGN,
			...openedPiece(INITIAL_DESIGN, { id: "a", name: "A", piece }),
		};
		expect(lookId(again, "nameStyle", false)).toBe(piece);
		expect(pieceOfId(piece)).not.toBeNull();
	});
});
