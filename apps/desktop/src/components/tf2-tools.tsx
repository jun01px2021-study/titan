// The TF2 tools in Downloads (#844): what the launcher does for TF2 itself,
// next to the packs and mods it installs.
import { ArrowRightIcon, SlidersHorizontalIcon } from "lucide-react";

import { GAME_SETTINGS, GAME_SETTINGS_ITEM } from "../lib/game-settings";
import type { ViewMode } from "../lib/view-mode";
import { DlButton, DownloadItem } from "./download-item";
import { DownloadsSection } from "./downloads-head";

function GameSettingsItem({
	onOpen,
	view,
}: {
	onOpen: () => void;
	view: ViewMode;
}) {
	const { description, meta, name } = GAME_SETTINGS;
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
			icon={<SlidersHorizontalIcon />}
			meta={meta}
			name={name}
			onOpen={onOpen}
			team="blu"
			view={view}
		/>
	);
}

export function Tf2Tools({
	onOpen,
	view,
}: {
	onOpen: (item: string) => void;
	view: ViewMode;
}) {
	return (
		<DownloadsSection
			blurb="Set up the game itself"
			title="TF2 tools"
			view={view}
		>
			<GameSettingsItem onOpen={() => onOpen(GAME_SETTINGS_ITEM)} view={view} />
		</DownloadsSection>
	);
}
