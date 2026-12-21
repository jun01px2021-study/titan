import type { Metadata } from "next";

import { MissionMaker } from "@/components/mvm/mission-maker";

export const metadata: Metadata = {
	description:
		"Build Mann vs. Machine missions wave by wave: robots, tanks and support missions, with live checks, rafmod keys kept, a .pop file to download, and missions saved to your account to share.",
	title: "Mission Maker",
};

// A tab of Studio (the layout above draws its header and tabs). Works signed
// out: drafts are kept in the browser, and signing in saves them to the
// account. `?m=<slug>` opens a saved mission (the share link).
export default function MissionMakerPage() {
	return <MissionMaker />;
}
