// The HUD builder among the HUDs of the Downloads page (#584): it opens the
// Builder tab of the HUDs page.
import { ArrowRightIcon, PencilRulerIcon } from "lucide-react";

import { matchesSearch } from "../lib/pack-sections";
import type { ViewMode } from "../lib/view-mode";
import { DlButton, DownloadItem } from "./download-item";

const HUD_BUILDER = {
	description:
		"Move, size and colour every part of your HUD, and put it in TF2 from here.",
	meta: "HUD builder",
	name: "Build your own",
};

export const matchesHudBuilder = (search: string) =>
	matchesSearch(HUD_BUILDER, search);

/** Nothing when the search is for something else. */
export function HudBuilderItem({
	onOpen,
	search,
	view,
}: {
	onOpen: () => void;
	search: string;
	view: ViewMode;
}) {
	const { description, meta, name } = HUD_BUILDER;
	if (!matchesHudBuilder(search)) {
		return null;
	}
	return (
		<DownloadItem
			action={
				<DlButton
					icon={<ArrowRightIcon />}
					iconOnly={view === "compact"}
					label="Open"
					name={`${name}: open`}
					onClick={onOpen}
				/>
			}
			art={null}
			description={description}
			icon={<PencilRulerIcon />}
			meta={meta}
			name={name}
			onOpen={onOpen}
			team="brand"
			view={view}
		/>
	);
}
