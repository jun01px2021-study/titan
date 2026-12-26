import type { Metadata } from "next";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PLUS_PAGES } from "@/config/plus-pages";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

import { PlusView } from "./plus-view";
import type { PlusPage } from "./types";

const { path: PLUS_PATH, title: PLUS_TITLE } = PLUS_PAGES.main;

export const plusMetadata = (page: keyof typeof PLUS_PAGES): Metadata =>
	pageMetadata({
		...PLUS_PAGES[page],
		// A member's own settings and plan are not for search results.
		noindex: page !== "main",
	});

/** /plus and its member tabs: the address says which tab is open. */
export async function PlusRoute() {
	const initial = await apiGetOrNull<PlusPage>("/api/commerce/plus").catch(
		() => null
	);
	return (
		<>
			<JsonLd data={breadcrumbList([{ name: PLUS_TITLE, path: PLUS_PATH }])} />
			<PlusView initial={initial} />
		</>
	);
}
