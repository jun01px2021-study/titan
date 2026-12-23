"use client";

// The /plus "Custom tag" options for a Titan+ member: the tag is the real one
// (#1166). It starts from the saved Custom Title, the one `!tag` changes in
// game, and Save writes it back there, so the game and the website always
// show the same tag. Without Titan+ the options stay a preview.
import type { PlayerSettingsPatch } from "@hype/contracts/player-settings";
import { Button } from "@hype/ui/components/button";
import { useEffect, useRef } from "react";

import { isColour } from "@/components/core/player-setting-rows";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { toast } from "@/lib/toast";

export interface TagLook {
	tag: string;
	tagColor: string;
}

/**
 * Save for the tag on the stage. `onLoad` (stable) gets the saved tag when it
 * first loads and whenever it changes elsewhere (in game, another tab).
 */
export function PlusTagSave({
	look,
	onLoad,
}: {
	look: TagLook;
	onLoad: (look: TagLook) => void;
}) {
	const settings = usePlayerSettings({ onFocus: true });
	const save = useSavePlayerSettings();
	const values = settings.data?.values;
	const saved: TagLook | null = values
		? { tag: values.customTitle, tagColor: values.customTitleColor }
		: null;
	const seen = useRef<string | null>(null);
	const savedKey = saved ? `${saved.tag}\u0000${saved.tagColor}` : null;

	useEffect(() => {
		if (savedKey === null || savedKey === seen.current) {
			return;
		}
		seen.current = savedKey;
		const [tag = "", tagColor = ""] = savedKey.split("\u0000");
		onLoad({ tag, tagColor });
	}, [onLoad, savedKey]);

	if (!(settings.data && saved)) {
		return null;
	}
	if (settings.data.lockedSettings.includes("customTitle")) {
		return null;
	}
	const tag = look.tag.trim();
	const patch: PlayerSettingsPatch = {};
	if (tag !== saved.tag) {
		patch.customTitle = tag;
	}
	if (look.tagColor !== saved.tagColor) {
		patch.customTitleColor = look.tagColor;
	}
	const changed = Object.keys(patch).length > 0;
	const valid = isColour(look.tagColor);

	return (
		<div className="flex flex-wrap items-center justify-between gap-3">
			<p className="text-muted-foreground text-xs">
				{changed
					? "Not saved yet. Saving changes your tag in game too."
					: "Your saved tag, the same one !tag changes in game."}
			</p>
			<Button
				busy={save.isPending}
				disabled={!(changed && valid)}
				onClick={() =>
					save.mutate(patch, {
						onSuccess: () => toast.success("Tag saved for the game too"),
					})
				}
				size="sm"
				type="button"
			>
				{save.isPending ? "Saving…" : "Save tag"}
			</Button>
		</div>
	);
}
