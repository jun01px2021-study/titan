import type { Metadata } from "next";

import { ThanksPage } from "@/components/thanks/thanks-page";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Thank you for 2026: everyone who came to the titan.tf 2026 Gathering on 20 December, together in one 3D group photo, and what comes next on Titan 3.",
	path: "/thanks",
	title: "Thank you for 2026",
});

/**
 * /thanks (#1354): the thank-you page for the 2026 Gathering and the year.
 * The guest list is fixed (components/thanks/guests.ts); each player's look
 * is read in the browser when the photo nears the screen.
 */
export default function ThanksRoute() {
	return <ThanksPage />;
}
