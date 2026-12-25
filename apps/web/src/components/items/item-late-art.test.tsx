/// <reference types="bun" />

// An item picture whose code still loads leaves the page around it alone (#2081).
import { expect, test } from "bun:test";
import { siteFlairImage } from "@hype/contracts/site-items";
import { Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ItemImg } from "./item-image";

/** The page's own boundary; its stand-in shows when the picture hides the page. */
const inPage = (image: string) =>
	renderToStaticMarkup(
		<Suspense fallback="page hidden">
			<p>The rest of the page</p>
			<ItemImg alt="Party Hat" image={image} preview={false} />
		</Suspense>
	);

test("the first site look does not hide the page while its code loads", () => {
	const html = inPage(siteFlairImage("hat-party"));
	expect(html).toContain("The rest of the page");
	expect(html).not.toContain("page hidden");
});
