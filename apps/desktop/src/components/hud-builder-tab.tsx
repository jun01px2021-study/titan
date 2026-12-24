// The Builder tab of the HUDs page (#584): titan.tf's own HUD builder
// (packages/site), with an install into TF2 as its last step. A chunk of its
// own, loaded when the tab opens.
import {
	type FinishedHud,
	HudBuilder,
	type HudToOpen,
} from "@hype/site/components/tf2/hud/hud-builder";
import { checkFontBytes } from "@hype/site/lib/tf2/hud/font-files";
import {
	layoutFileName,
	layoutText,
	readLayout,
} from "@hype/site/lib/tf2/hud/layout-file";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";

import { base64ToBytes } from "../lib/hud-design";
import type { HudDesign } from "../lib/huds";
import { useCommand } from "../lib/queries";
import { pickLayoutFile } from "../lib/tauri";
import { HudSite } from "../site/hud-site";
import { HudInstallStep } from "./hud-install-step";

type HudLayout = FinishedHud["layout"];

const OUTDATED =
	"titan.tf's HUD builder is newer than this launcher. Restart the launcher to update it, then try again.";

/** A kept HUD as the builder takes it, or why it can't be opened. */
function toOpen(design: HudDesign): HudToOpen | { error: string } {
	const read = readLayout(design.layout);
	if (!read.ok) {
		return { error: read.error };
	}
	return {
		// The last step asks for a font that can't be read.
		fonts: design.fonts.flatMap(({ data, id, name }) => {
			const file = checkFontBytes(name, base64ToBytes(data));
			return "error" in file ? [] : [{ file, id }];
		}),
		layout: read.layout,
	};
}

export function HudBuilderTab({
	design,
	inUse,
	onOpened,
	onShow,
}: {
	/** The HUD to open; null goes on with the one being built. */
	design: HudDesign | null;
	/** The HUDs that are on, by name. */
	inUse: readonly string[];
	onOpened: () => void;
	/** To My HUDs. */
	onShow: () => void;
}) {
	// The launcher's own cache, for the last step: the builder has the site's.
	const launcher = useQueryClient();
	const { mutate: save } = useCommand("save_hud_layout");
	const next = useMemo(() => (design ? toOpen(design) : null), [design]);
	const error = next && "error" in next ? next.error : null;
	useEffect(() => {
		if (error) {
			toast.error(error, { id: "hud-to-open" });
			onOpened();
		}
	}, [error, onOpened]);

	const saveLayout = async (layout: HudLayout) => {
		const dest = await pickLayoutFile(layoutFileName(layout));
		if (dest) {
			save(
				{ dest, layout: layoutText(layout) },
				{
					onSuccess: () => toast.success(`Saved the layout of ${layout.name}.`),
				}
			);
		}
	};
	return (
		<HudSite>
			<HudBuilder
				last={{
					body: (hud) => (
						<QueryClientProvider client={launcher}>
							<HudInstallStep
								{...hud}
								inUse={inUse}
								onSaveLayout={() => saveLayout(hud.layout)}
								onShow={onShow}
							/>
						</QueryClientProvider>
					),
					name: "Install",
				}}
				onOpened={onOpened}
				open={next && !("error" in next) ? next : undefined}
				outdated={OUTDATED}
				saveLayout={saveLayout}
				tabbed
			/>
		</HudSite>
	);
}
