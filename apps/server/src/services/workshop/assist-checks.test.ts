// What a model's answer may put in a draft (#1176), per kind of design.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	ASSIST_PER_DAY,
	ASSIST_PER_HOUR,
	ASSIST_PROMPT_MAX,
} from "@hype/contracts/workshop-assist";
import {
	DESIGNER_KINDS,
	type DesignerKindId,
	designerKind,
} from "@hype/contracts/workshop-designer";

import { answerSchema, checkedFill } from "./assist-checks";
import { ideaMessage, systemPrompt } from "./assist-prompt";

/** The API refuses these in a schema (structured outputs). */
const REFUSED_KEYWORDS = /"(?:maxItems|minimum|maximum|\$ref|\$schema)"/;
const description = "A short line.";
const fill = (kind: DesignerKindId, answer: unknown) =>
	checkedFill(designerKind(kind), answer);
const codeOf = (kind: DesignerKindId, answer: unknown): string => {
	try {
		fill(kind, answer);
		return "";
	} catch (error) {
		return (error as { code?: string }).code ?? "thrown";
	}
};

test("every kind has a strict shape and its own rules", () => {
	for (const kind of DESIGNER_KINDS) {
		const schema = answerSchema(kind) as {
			additionalProperties?: boolean;
			properties: Record<string, unknown>;
			required: string[];
		};
		expect(schema.additionalProperties, kind.id).toBe(false);
		expect(schema.required.toSorted(), kind.id).toEqual(
			Object.keys(schema.properties).toSorted()
		);
		expect(JSON.stringify(schema), kind.id).not.toMatch(REFUSED_KEYWORDS);
		expect(systemPrompt(kind)).toContain(kind.label);
	}
	expect(ideaMessage('a "quoted" idea')).toBe('"a \\"quoted\\" idea"');
});

describe("a Name Tag", () => {
	const tag = (parts: { color: string; text: string }[]) => ({
		afterName: false,
		description,
		parts,
	});

	test("parts become the tag with its colour codes", () => {
		expect(
			fill(
				"name-tag",
				tag([
					{ color: "FF0000", text: "[Pyro" },
					{ color: "ffaa00", text: "mancer]" },
				])
			)
		).toEqual({
			afterName: false,
			color: "ff0000",
			description,
			text: "[Pyro#ffaa00mancer]",
		});
	});

	test("too long, a colour code as text, posing as staff, a split slur", () => {
		const one = (text: string) => tag([{ color: "ff0000", text }]);
		expect(codeOf("name-tag", one("x".repeat(64)))).toBe("ASSIST_UNUSABLE");
		expect(codeOf("name-tag", one("#00ff00Hi"))).toBe("ASSIST_UNUSABLE");
		expect(codeOf("name-tag", one("[ADMIN]"))).toBe("ASSIST_UNUSABLE");
		expect(codeOf("name-tag", tag([]))).toBe("ASSIST_UNUSABLE");
		expect(
			codeOf(
				"name-tag",
				tag([
					{ color: "ff0000", text: "na" },
					{ color: "00ff00", text: "zi" },
				])
			)
		).toBe("ASSIST_REFUSED");
	});
});

describe("the other kinds", () => {
	test("a text keeps the draft's colour when its own is too dark", () => {
		const joinMessage = {
			color: "000000",
			description,
			itemName: "Grand Entrance",
			text: "{name} drops in",
		};
		expect(fill("join-message", joinMessage)).toEqual({
			description,
			itemName: "Grand Entrance",
			text: "{name} drops in",
		});
		expect(
			fill("join-message", { ...joinMessage, color: "FFE27A" }).color
		).toBe("ffe27a");
		expect(
			codeOf("join-message", { ...joinMessage, text: "{team} drops in" })
		).toBe("ASSIST_UNUSABLE");
		expect(codeOf("prefix-divider", { ...joinMessage, text: "abc" })).toBe(
			"ASSIST_UNUSABLE"
		);
	});

	test("colours: a paint, a Name Paint, a Building Title", () => {
		const itemName = "Sunset";
		const paint = { description, itemName, motion: "pulse" };
		expect(fill("paint-can", { ...paint, colors: ["ff6a3d"] }).spec).toBe(
			"FF6A3D"
		);
		expect(codeOf("paint-can", { ...paint, colors: ["red"] })).toBe(
			"ASSIST_UNUSABLE"
		);
		expect(
			fill("name-dye", { blu: "5885A2", description, itemName, red: "B8383B" })
		).toMatchObject({ dyeBlu: "5885a2", dyeRed: "b8383b" });
		expect(
			fill("building-title", {
				colors: ["FFE27A", "FF0000"],
				description,
				motion: "sweep",
				text: "Free Metal",
			})
		).toEqual({ color: "ffe27a", description, text: "Free Metal" });
	});

	test("a sound gets a name and a description only", () => {
		expect(fill("battle-call", { description, itemName: "War Horn" })).toEqual({
			description,
			itemName: "War Horn",
		});
		// A link or markup is no plain sentence; a name in staff's words is left out.
		expect(
			fill("battle-call", {
				description: "See https://example.com",
				itemName: "War Horn",
			}).description
		).toBe("");
		expect(
			codeOf("battle-call", {
				description: "<b>Loud</b>",
				itemName: "Admin call",
			})
		).toBe("ASSIST_UNUSABLE");
	});
});

test("the docs page has the real numbers", () => {
	const page = readFileSync(
		join(
			import.meta.dir,
			"../../../../fumadocs/content/docs/community/item-designer.mdx"
		),
		"utf8"
	);
	expect(page).toContain(`at most **${ASSIST_PROMPT_MAX}** characters`);
	expect(page).toContain(`you get **${ASSIST_PER_HOUR}** tries`);
	expect(page).toContain(`shares **${ASSIST_PER_DAY}** tries a day`);
});
