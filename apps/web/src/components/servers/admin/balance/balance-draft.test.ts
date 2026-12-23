import { describe, expect, test } from "bun:test";
import { balanceBase } from "@hype/contracts/balance/base";

import { NO_DRAFT, openEdits, readDraft, withEdit } from "./balance-draft";

const [weapon] = balanceBase("x1000");
if (!weapon) {
	throw new Error("the x1000 list is empty");
}
const live = { changes: [], version: 3 };
const edit = {
	attributes: [{ name: "damage bonus", value: "2" }],
	id: weapon.id,
};

describe("the draft of a weapon list", () => {
	test("keeps one edit per weapon and the version it began on", () => {
		const once = withEdit("x1000", live, NO_DRAFT, edit);
		expect(once).toEqual({ base: 3, edits: [edit] });
		const again = { ...edit, attributes: [] };
		expect(withEdit("x1000", { ...live, version: 4 }, once, again)).toEqual({
			base: 3,
			edits: [again],
		});
	});

	test("a weapon set back to what is live leaves it", () => {
		const draft = withEdit("x1000", live, NO_DRAFT, edit);
		const back = { attributes: weapon.attributes, id: weapon.id };
		expect(withEdit("x1000", live, draft, back).edits).toEqual([]);
		expect(openEdits("x1000", [edit], draft)).toEqual([]);
	});

	test("text it cannot read is no draft", () => {
		const kept = { base: 2, edits: [edit] };
		expect(readDraft(JSON.stringify(kept))).toEqual(kept);
		for (const text of [null, "", "{", "[]", '{"base":1,"edits":[{"id":1}]}']) {
			expect(readDraft(text)).toEqual(NO_DRAFT);
		}
	});
});
