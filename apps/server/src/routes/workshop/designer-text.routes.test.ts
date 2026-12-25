// HTTP tests of the text kinds of the Item Designer (Prefix Divider, Hud
// Title, Join / Leave / Join Team Message, Death Card, Spectator Tag, *DEAD*
// Tag, Chat Bubble, Gravestone Message) and of its titles: the function each
// one stores, its colours, its rules per type (lengths, divider symbols, word
// filter, {name} and {team}), and that they cannot be saved without their
// design. Also: Paint Cans, Death Ragdolls and the default item types list.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { DEATH_RAGDOLL_ITEM_TYPE } from "@hype/contracts/death-ragdolls";
import { PAINT_CAN_TYPE } from "@hype/contracts/item-paint";
import { TITLE_ITEM_TYPE } from "@hype/contracts/player-titles";
import { DESIGNER_KINDS } from "@hype/contracts/workshop-designer";

import { clearTestDatabase } from "../../testing/db";
import {
	call,
	db,
	designed,
	detailOf,
	formEdit,
	makeUser,
	submitDesign,
	type TestUser,
} from "../../testing/workshop-designer";

const { mongoose } = db;

/** BEL: a colour byte in TF2 chat. */
const CONTROL_CHARACTER = String.fromCharCode(7);

let author: TestUser;

beforeAll(async () => {
	await mongoose.connection.asPromise();
	author = await makeUser();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const submit = (body: Record<string, unknown>) => submitDesign(author, body);

describe("workshop item types", () => {
	test("every designer kind is in the default list", async () => {
		const filters = await call<{ item: { name: string }[] }>(
			"GET",
			"/filters",
			null
		);
		const names = filters.body.item.map((row) => row.name);
		for (const kind of DESIGNER_KINDS) {
			expect(names).toContain(kind.itemType);
		}
	});
});

const text = (kind: string, tagText: string, color = "ffd700") =>
	submit(designed({ color, kind, tagText }));

describe("text kinds", () => {
	test("each kind stores the game's #RRGGBB|<text> as its function", async () => {
		const cases: [string, string, string][] = [
			["prefix-divider", "»", "Prefix Divider"],
			["prefix-divider", "|", "Prefix Divider"],
			["hud-title", "Demoknight Main", "Hud Title"],
			// Not "kicked": the game blocks words of its own server notices.
			["join-message", "{name} burst through the door", "Join Message"],
			["leave-message", "{name} rage quit", "Leave Message"],
			[
				"join-team-message",
				"{name} now fights for {team}",
				"Join Team Message",
			],
			["death-card", "I'll be back.", "Death Card"],
			["spectator-tag", "GHOST", "Spectator Tag"],
			["dead-tag", "RIP", "Dead Tag"],
		];
		for (const [kind, line, itemType] of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			const created = await text(kind, `  ${line}  `);
			expect([kind, created.status]).toEqual([kind, 201]);
			const detail = await detailOf(created.body.id);
			expect(detail.submission).toMatchObject({
				itemFunction: `#FFD700|${line}`,
				itemName: "Test item",
				itemType,
			});
			expect(detail.design).toMatchObject({
				color: "ffd700",
				kind,
				tagText: line,
			});
		}
	});

	test("a chat bubble and a gravestone message are always white", async () => {
		const cases: [string, string, string][] = [
			["chat-bubble", "need a dispenser here", "Chat Bubble"],
			["gravestone-message", "Lag. It was lag.", "Gravestone Message"],
		];
		for (const [kind, line, itemType] of cases) {
			for (const color of ["ff4040", undefined]) {
				// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
				const created = await submit(designed({ color, kind, tagText: line }));
				expect([kind, created.status]).toEqual([kind, 201]);
				const detail = await detailOf(created.body.id);
				expect(detail.submission).toMatchObject({
					itemFunction: `#FFFFFF|${line}`,
					itemType,
				});
			}
		}
	});

	test("any colour that reads in game chat, none too dark", async () => {
		expect((await text("hud-title", "Hi", "FF4040")).status).toBe(201);
		expect((await text("hud-title", "Hi", "ffcc00")).status).toBe(201);
		const off = await text("hud-title", "Hi", "123456");
		expect([off.status, off.code]).toEqual([422, "DESIGN_COLOR_TOO_DARK"]);
		const noColour = await submit(
			designed({ kind: "hud-title", tagText: "Hi" })
		);
		expect(noColour.code).toBe("DESIGN_COLOR_REQUIRED");
	});

	test("length limits per kind", async () => {
		const limits: [string, number, string][] = [
			["prefix-divider", 3, "~"],
			["hud-title", 24, "x"],
			["death-card", 80, "x"],
			["spectator-tag", 10, "x"],
			["dead-tag", 10, "x"],
			["chat-bubble", 32, "x"],
			["gravestone-message", 64, "x"],
		];
		for (const [kind, max, ch] of limits) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			expect((await text(kind, ch.repeat(max))).status).toBe(201);
			expect((await text(kind, ch.repeat(max + 1))).code).toBe("TEXT_TOO_LONG");
		}
		const filler = "x".repeat(64 - "{name}".length);
		expect((await text("join-message", `{name}${filler}`)).status).toBe(201);
		expect((await text("join-message", `{name}${filler}x`)).code).toBe(
			"TEXT_TOO_LONG"
		);
	});

	test("plain text and the game's divider symbols", async () => {
		expect((await text("hud-title", "")).code).toBe("TEXT_EMPTY");
		expect((await text("hud-title", "two\nlines")).code).toBe("TEXT_CONTROL");
		expect((await text("hud-title", `bell${CONTROL_CHARACTER}`)).code).toBe(
			"TEXT_CONTROL"
		);
		expect((await text("hud-title", "<b>Red</b>")).code).toBe("TEXT_MARKUP");
		expect((await text("prefix-divider", "ab")).code).toBe("TEXT_SYMBOLS");
		expect((await text("prefix-divider", "◆")).code).toBe("TEXT_SYMBOLS");
	});

	test("{name} in every message, {team} only in a Join Team Message", async () => {
		for (const kind of ["join-message", "join-team-message", "leave-message"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			const res = await text(kind, "someone arrived");
			expect([kind, res.code]).toEqual([kind, "TEXT_MISSING_NAME"]);
		}
		const team = await text("join-message", "{name} joined {team}");
		const { error } = team.body as unknown as { error?: { message?: string } };
		expect([team.code, error?.message]).toEqual([
			"TEXT_MARKUP",
			"{team} works only in a Join Team Message.",
		]);
		expect((await text("join-team-message", "{name} is here")).status).toBe(
			201
		);
	});

	test("the game's word filter", async () => {
		for (const line of ["ADMIN", "M0D", "s t a f f", "titan.tf", "Ѕystem"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			expect([line, (await text("hud-title", line)).code]).toEqual([
				line,
				"TEXT_BLOCKED",
			]);
		}
		expect((await text("join-message", "{name} the Admin joined")).code).toBe(
			"TEXT_BLOCKED"
		);
		expect((await text("hud-title", "Modest Demoman")).status).toBe(201);
	});

	test("the normal form cannot save a text kind without its design", async () => {
		const res = await submit({
			itemName: "A title",
			itemType: "Hud Title",
			title: "Typed in the normal form",
			type: "Item",
		});
		expect([res.status, res.code]).toEqual([422, "DESIGN_REQUIRED"]);
		const plain = await submit({
			file: "https://files.example/sprite.zip",
			itemImage: "https://img.example/sprite.png",
			itemName: "A sprite",
			itemType: "AFK Sprite",
			title: "Still fine",
			type: "Item",
		});
		expect(plain.status).toBe(201);
		const changed = await call(
			"PATCH",
			`/submissions/${plain.body.id}`,
			author,
			formEdit({ itemType: "Hud Title" })
		);
		expect(changed.code).toBe("DESIGN_REQUIRED");
		const closed = await call(
			"PATCH",
			`/submissions/${plain.body.id}`,
			author,
			formEdit({ itemType: "Chest" })
		);
		expect([closed.status, closed.code]).toEqual([422, "ITEM_TYPE_CLOSED"]);
	});

	test("the normal form takes the open types, with their files (#1344)", async () => {
		const item = {
			itemImage: "https://img.example/item.png",
			itemName: "An item",
			title: "Sent with the normal form",
			type: "Item",
		};
		const cases: [Record<string, unknown>, string][] = [
			[{}, "ITEM_TYPE_REQUIRED"],
			[{ itemType: "Others" }, "ITEM_TYPE_UNKNOWN"],
			[{ itemType: "Custom Weapon" }, "ITEM_TYPE_UNKNOWN"],
			[{ itemType: "Miscellaneous" }, "ITEM_TYPE_CLOSED"],
			// A sound without its upload could never be accepted.
			[{ itemType: "Medic Cry" }, "DESIGN_REQUIRED"],
			// Nor a picture that was not made in the Item Designer (#1630).
			[{ itemType: "Trail" }, "DESIGN_REQUIRED"],
			[{ itemType: "Badge" }, "DESIGN_REQUIRED"],
			[{ itemType: "AFK Sprite" }, "ITEM_FILE_REQUIRED"],
			[{ itemImage: "", itemType: "Profile Theme" }, "ITEM_IMAGE_REQUIRED"],
			[{ itemType: "Profile Theme" }, ""],
		];
		for (const [fields, code] of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			const res = await submit({ ...item, ...fields });
			expect([fields, res.code]).toEqual([fields, code]);
		}
	});

	test("an old item of a type that is not open can still be edited", async () => {
		const doc = await db.WorkshopSubmissionModel.create({
			itemName: "Old item",
			itemType: "Others",
			title: "Imported",
			type: "Item",
			userId: author.id,
		});
		const edited = await call(
			"PATCH",
			`/submissions/${doc._id}`,
			author,
			formEdit({ itemType: "Others" })
		);
		expect(edited.status).toBe(200);
	});
});

describe("titles", () => {
	const GRADIENT = "sweep 7 9EFFEF D1FFD6";
	const codeOf = async (designer: Record<string, unknown>) =>
		(await submit(designed(designer))).code;

	test("the item is named after the words; its function is the colour", async () => {
		const cases = [
			{
				designer: { color: "4bdeff", kind: "title", tagText: " Rocket Man " },
				fn: "4BDEFF",
				itemType: TITLE_ITEM_TYPE,
				name: "Title: Rocket Man",
			},
			{
				designer: { gradient: GRADIENT, kind: "title", tagText: "Rocket Man" },
				fn: GRADIENT,
				itemType: TITLE_ITEM_TYPE,
				name: "Title: Rocket Man",
			},
			{
				designer: {
					color: "ffd700",
					kind: "building-title",
					tagText: "Do Not Sap",
				},
				fn: "FFD700",
				itemType: "Building Title",
				name: "Building Title: Do Not Sap",
			},
		];
		for (const { designer, fn, itemType, name } of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			const created = await submit(designed(designer));
			expect([name, created.status]).toEqual([name, 201]);
			const detail = await detailOf(created.body.id);
			expect(detail.submission).toMatchObject({
				itemFunction: fn,
				itemName: name,
				itemType,
			});
			expect(detail.design).toMatchObject({
				gradient: designer.gradient ?? "",
				kind: designer.kind,
				tagText: designer.tagText.trim(),
			});
		}
	});

	test("the words follow the game's rules, 24 characters at most", async () => {
		const words = (tagText: string) =>
			codeOf({ color: "ffd700", kind: "title", tagText });
		expect(await words("x".repeat(24))).toBe("");
		expect(await words("x".repeat(25))).toBe("TEXT_TOO_LONG");
		expect(await words("")).toBe("TEXT_EMPTY");
		expect(await words("ADMIN")).toBe("TEXT_BLOCKED");
	});

	test("every colour reads, and a building title takes one", async () => {
		const title = { kind: "title", tagText: "Rocket Man" };
		expect(await codeOf(title)).toBe("DESIGN_COLOR_REQUIRED");
		expect(await codeOf({ ...title, color: "123456" })).toBe(
			"DESIGN_COLOR_TOO_DARK"
		);
		expect(await codeOf({ ...title, gradient: "sweep 7 9EFFEF 123456" })).toBe(
			"DESIGN_COLOR_TOO_DARK"
		);
		expect(
			(await submit(designed({ ...title, gradient: "rainbow" }))).status
		).toBe(400);
		expect(
			await codeOf({
				gradient: GRADIENT,
				kind: "building-title",
				tagText: "Do Not Sap",
			})
		).toBe("DESIGN_COLOR_REQUIRED");
	});

	test("the normal form cannot save one", async () => {
		const res = await submit({
			itemName: "Title: Typed",
			itemType: TITLE_ITEM_TYPE,
			title: "Typed in the normal form",
			type: "Item",
		});
		expect([res.status, res.code]).toEqual([422, "DESIGN_REQUIRED"]);
	});
});

describe("paint cans and death ragdolls", () => {
	const GRADIENT = "sweep 7 4FE3D0 B48CFF";

	test("each stores what the game or the site reads, under its own name", async () => {
		const cases = [
			{
				designer: { color: "4fe3d0", kind: "paint-can" },
				fn: "4FE3D0",
				itemType: PAINT_CAN_TYPE,
				name: "Paint Can: Test item",
			},
			{
				designer: { gradient: GRADIENT, kind: "paint-can" },
				fn: GRADIENT,
				itemType: PAINT_CAN_TYPE,
				name: "Paint Can: Test item",
			},
			{
				designer: { kind: "death-ragdoll", look: "Ice" },
				fn: "Ice",
				itemType: DEATH_RAGDOLL_ITEM_TYPE,
				name: "Death Ragdoll: Test item",
			},
		];
		for (const { designer, fn, itemType, name } of cases) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			const created = await submit(designed(designer));
			expect([fn, created.status]).toEqual([fn, 201]);
			const detail = await detailOf(created.body.id);
			expect(detail.submission).toMatchObject({
				itemFunction: fn,
				itemName: name,
				itemType,
			});
			expect(detail.design).toMatchObject({
				gradient: designer.gradient ?? "",
				kind: designer.kind,
				look: designer.look ?? "",
			});
		}
	});

	test("a paint needs a colour, a body one of the game's looks", async () => {
		expect((await submit(designed({ kind: "paint-can" }))).code).toBe(
			"DESIGN_COLOR_REQUIRED"
		);
		expect((await submit(designed({ kind: "death-ragdoll" }))).code).toBe(
			"DESIGN_LOOK_REQUIRED"
		);
		expect(
			(await submit(designed({ kind: "death-ragdoll", look: "Confetti" })))
				.status
		).toBe(400);
	});

	test("the normal form cannot save one", async () => {
		for (const itemType of [PAINT_CAN_TYPE, DEATH_RAGDOLL_ITEM_TYPE]) {
			// biome-ignore lint/performance/noAwaitInLoops: one author, sequential submissions
			const res = await submit({
				itemName: "Typed",
				itemType,
				title: "Typed in the normal form",
				type: "Item",
			});
			expect([itemType, res.code]).toEqual([itemType, "DESIGN_REQUIRED"]);
		}
	});
});
