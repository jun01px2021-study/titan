// The builder's presets on the HUDs page: each one opens in the builder. A
// chunk of its own, with the builder's board.
import { HudStarts } from "@hype/site/components/tf2/hud/preset-cards";
import { layoutText } from "@hype/site/lib/tf2/hud/layout-file";

import type { HudDesign } from "../lib/huds";
import { HudSite } from "../site/hud-site";

export function HudStartCards({
	onPick,
}: {
	onPick: (design: HudDesign) => void;
}) {
	return (
		<HudSite>
			<HudStarts
				className="grid @2xl:grid-cols-3 @5xl:grid-cols-5 grid-cols-2 gap-3"
				onPick={(layout) => onPick({ fonts: [], layout: layoutText(layout) })}
			/>
		</HudSite>
	);
}
