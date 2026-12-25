/// <reference types="bun" />

// The dot of a rarity in the filter of a list (#2008).

import { describe, expect, test } from "bun:test";
import { qualityColor } from "@hype/contracts/items";
import { renderToStaticMarkup } from "react-dom/server";

import { FacetSelect } from "./facet-select";

const button = (value: string, colorOf?: (value: string) => string | null) =>
	renderToStaticMarkup(
		<FacetSelect
			anyLabel="All rarities"
			colorOf={colorOf}
			facets={[{ value: "Common" }, { value: "Epic" }]}
			label="Rarity"
			onChange={() => undefined}
			value={value}
		/>
	);

describe("FacetSelect", () => {
	test("shows the picked rarity's own colour before its name", () => {
		const html = button("Epic", qualityColor);
		const [dot, name] = [html.indexOf("option-dot"), html.indexOf(">Epic<")];
		expect(html).toContain(`background-color:${qualityColor("Epic")}`);
		expect(dot).toBeGreaterThan(-1);
		expect(name).toBeGreaterThan(dot);
	});

	test("shows an empty ring for all of them", () => {
		const html = button("", qualityColor);
		expect(html).toContain("option-dot");
		expect(html).not.toContain("background-color");
		expect(html).toContain("All rarities");
	});

	test("has no dot where the values have no colour", () => {
		expect(button("Epic")).not.toContain("option-dot");
		expect(button("")).not.toContain("option-dot");
	});
});
