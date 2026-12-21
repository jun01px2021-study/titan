import type { Metadata } from "next";
import { Suspense } from "react";

import { EasySfmLazy } from "@/components/tf2/sfm/easy-sfm-lazy";
import { SfmWaiting } from "@/components/tf2/sfm/sfm-waiting";

export const metadata: Metadata = {
	description:
		"Film a TF2 merc in a few taps: pick a set, a class, a taunt and a look, then render a poster, GIF or clip.",
	title: "Studio",
};

// Studio's first tab (the layout draws its header and tabs). Works signed
// out: the film is made and saved in the browser.
export default function EasySfmPage() {
	return (
		<Suspense fallback={<SfmWaiting />}>
			<EasySfmLazy />
		</Suspense>
	);
}
