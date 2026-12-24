import type { Metadata } from "next";

import { MileageView } from "@/components/commerce/mileage/mileage-view";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = {
	...NOINDEX,
	description:
		"Points for the days you play on Titan servers and for your anniversaries, and the looks you can claim with them.",
	title: "Mileage",
};

/** /mileage: the signed-in player's loyalty points (#326). */
export default function MileagePage() {
	return <MileageView />;
}
