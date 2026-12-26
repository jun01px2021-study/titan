/// <reference types="bun" />

import { expect, test } from "bun:test";
import { flairOfKind } from "@hype/contracts/flair-catalog";
import { renderToStaticMarkup } from "react-dom/server";

import { Swatch } from "./flair-preview";

// A figure in front of the backdrop hid the scene the item is about (#2357).
test("the picture of a backdrop shows it with nothing in front", () => {
	const [item] = flairOfKind("backdrop");
	const html = renderToStaticMarkup(
		<Swatch item={item} kind="backdrop" owner="" />
	);
	expect(html).toContain("flair-backdrop--");
	expect(html).not.toContain("<svg");
});

test("no backdrop is a grey figure", () => {
	const html = renderToStaticMarkup(<Swatch kind="backdrop" owner="" />);
	expect(html).toContain("<svg");
});
