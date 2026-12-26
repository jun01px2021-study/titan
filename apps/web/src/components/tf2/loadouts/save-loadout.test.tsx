/// <reference types="bun" />

import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { SaveLoadout } from "./save-loadout";

test("signing in to save comes back to the same loadout", () => {
	const html = renderToStaticMarkup(
		<SaveLoadout
			loadout={{
				cls: "soldier",
				effect: "",
				held: "primary",
				kit: { primary: { defindex: 18 } },
				name: "Rocket Jumper",
			}}
		/>
	);
	expect(html).toContain("Sign in to save");
	expect(html).toContain(
		encodeURIComponent(
			"/loadout/shared?c=soldier&primary=18&name=Rocket+Jumper"
		)
	);
});
