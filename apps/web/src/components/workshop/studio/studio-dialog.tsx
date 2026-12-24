"use client";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";

import { ClipStudio } from "./clip-studio";
import { SpriteStudio } from "./sprite-studio";
import type { StudioResult, StudioTool } from "./studio-types";
import { TrailStudio } from "./trail-studio";

const ABOUT: Readonly<Record<StudioTool, { lead: string; title: string }>> = {
	clip: {
		lead: "Cut a short clip out of your video. It joins your screenshots as a moving picture, without sound.",
		title: "Cut a clip",
	},
	sprite: {
		lead: "Crop a picture, or cut a short video, to the size the game draws.",
		title: "Make the sprite",
	},
	trail: {
		lead: "Turn a picture into a trail, and see it run behind a player.",
		title: "Make the trail",
	},
};

/** The Workshop studio. Files are read in the browser; only the finished one
 * is uploaded, when the player uses it. Closing it stops any work. */
export function StudioDialog({
	itemType,
	onDone,
	onOpenChange,
	open,
	tool,
}: {
	itemType: string;
	onDone: (result: StudioResult) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	tool: StudioTool;
}) {
	const about = ABOUT[tool];
	return (
		<Dialog disablePointerDismissal onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{about.title}</DialogTitle>
					<DialogDescription>{about.lead}</DialogDescription>
				</DialogHeader>
				{tool === "clip" ? <ClipStudio onDone={onDone} /> : null}
				{tool === "sprite" ? (
					<SpriteStudio itemType={itemType} onDone={onDone} />
				) : null}
				{tool === "trail" ? <TrailStudio onDone={onDone} /> : null}
			</DialogContent>
		</Dialog>
	);
}
