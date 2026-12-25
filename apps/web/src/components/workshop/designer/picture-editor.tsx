"use client";

import type { DesignerKind } from "@hype/contracts/workshop-designer";
import { Button } from "@hype/ui/components/button";
import { ImagePlusIcon } from "lucide-react";
import { useState } from "react";

import { SpriteStudio } from "../studio/sprite-studio";
import type { StudioResult } from "../studio/studio-types";
import { TrailStudio } from "../studio/trail-studio";
import {
	type DesignPatch,
	type DesignState,
	uploadedPicture,
} from "./designer-state";

const UNREADABLE = "The picture was sent, but could not be used. Try again.";

/**
 * The editor of a Trail, an Emote and a Badge (#1630): the Workshop studio
 * makes the picture and uploads it, and the design holds that upload. A new
 * picture replaces it here; the old one stays in the player's own uploads.
 */
export function PictureEditor({
	kind,
	state,
	update,
}: {
	kind: DesignerKind;
	state: DesignState;
	update: (patch: DesignPatch) => void;
}) {
	const picture = state.pictures[kind.id];
	const [making, setMaking] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);

	const onDone = ({ image }: StudioResult) => {
		const made = uploadedPicture(image);
		if (!made) {
			setProblem(UNREADABLE);
			return;
		}
		setProblem(null);
		setMaking(false);
		update(({ pictures }) => ({ pictures: { ...pictures, [kind.id]: made } }));
	};

	if (picture && !making) {
		return (
			<div className="flex flex-wrap items-center gap-4 rounded-xl bg-tint p-4">
				{/* biome-ignore lint/performance/noImgElement: an upload of the player (no next/image loader) */}
				<img
					alt={`Your ${kind.label}`}
					className="size-28 rounded-lg object-contain"
					height={112}
					src={picture.url}
					width={112}
				/>
				<div className="grid min-w-40 flex-1 justify-items-start gap-2">
					<p className="text-sm" role="status">
						This is the picture of your {kind.label}.
					</p>
					<Button
						onClick={() => setMaking(true)}
						type="button"
						variant="outline"
					>
						<ImagePlusIcon aria-hidden />
						Make another
					</Button>
				</div>
			</div>
		);
	}
	return (
		<div className="grid gap-4">
			{picture ? (
				<Button
					className="justify-self-start"
					onClick={() => setMaking(false)}
					type="button"
					variant="outline"
				>
					Keep the picture I have
				</Button>
			) : null}
			{kind.id === "trail" ? (
				<TrailStudio onDone={onDone} />
			) : (
				<SpriteStudio designer itemType={kind.itemType} onDone={onDone} />
			)}
			{problem ? (
				<p className="text-destructive text-sm" role="alert">
					{problem}
				</p>
			) : null}
		</div>
	);
}
