// The entry of the Hit and kill sounds page in Downloads.
import { ArrowRightIcon, Volume2Icon } from "lucide-react";

import { SOUNDS, SOUNDS_ITEM } from "../lib/sounds";
import type { ViewMode } from "../lib/view-mode";
import { DlButton, DownloadItem } from "./download-item";

export function SoundsItem({
	onOpen,
	view,
}: {
	onOpen: (item: string) => void;
	view: ViewMode;
}) {
	const { description, meta, name } = SOUNDS;
	const open = () => onOpen(SOUNDS_ITEM);
	return (
		<DownloadItem
			action={
				<DlButton
					icon={<ArrowRightIcon />}
					iconOnly={view === "compact"}
					label="Open"
					name={`${name}: open`}
					onClick={open}
				/>
			}
			art={null}
			description={description}
			icon={<Volume2Icon />}
			meta={meta}
			name={name}
			onOpen={open}
			team="red"
			view={view}
		/>
	);
}
