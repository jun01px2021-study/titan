"use client";

// The HUD builder on titan.tf: packages/site's builder, with the download as
// its last step and Randomize under the board. The launcher draws the same
// builder with an install as its last step.

import { HudBuilder, type LastStep } from "@/components/tf2/hud/hud-builder";
import { saveBlob } from "@/lib/file-downloads";
import { layoutFile } from "@/lib/tf2/hud/layout-file";

import { DownloadStep } from "./download-step";
import { HudRandomize } from "./hud-randomize";

const DOWNLOAD: LastStep = {
	body: ({ fonts, layout }) => <DownloadStep fonts={fonts} layout={layout} />,
	name: "Download",
};

export function WebHudBuilder() {
	return (
		<HudBuilder
			last={DOWNLOAD}
			saveLayout={(layout) => {
				const file = layoutFile(layout);
				saveBlob(file.blob, file.name);
			}}
			tools={(state) => <HudRandomize state={state} />}
		/>
	);
}
