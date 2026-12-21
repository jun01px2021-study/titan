import type { Metadata } from "next";
import { Suspense } from "react";

import { HudBuilderLazy } from "@/components/tf2/hud/hud-builder-lazy";
import { HudWaiting } from "@/components/tf2/hud/hud-waiting";

export const metadata: Metadata = {
	description:
		"Build your own TF2 HUD: move and size every element on every screen, pick colours and your own fonts, then download it for tf/custom.",
	title: "HUD builder",
};

// A tab of Studio (the layout above draws its header and tabs; /hud and
// /sfm/hud lead here). Works signed out: the layout and its fonts are kept in
// the browser.
// While the `hudBuilder` flag is off its layout sends visitors to the
// downloads.
export default function HudBuilderPage() {
	return (
		<Suspense fallback={<HudWaiting />}>
			<HudBuilderLazy />
		</Suspense>
	);
}
