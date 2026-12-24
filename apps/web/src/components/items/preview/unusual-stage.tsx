"use client";

// An unusual effect of the Wardrobe as a profile shows it: over the head of
// the viewer's class, the one they picked on the Play page (the Soldier until
// they picked one), in the wardrobe's lit room. Loaded only when the preview
// opens; three.js comes with it.
import type { WardrobeItem } from "@hype/contracts/wardrobe-catalog";
import { useState } from "react";

import {
	LOOK_STORAGE_KEY,
	lobbyLook,
	parseSavedLooks,
} from "@/components/servers/lobby/lobby-look";
import { classTitle } from "@/components/tf2/classes";
import { WardrobeMerc } from "@/components/wardrobe/wardrobe-merc";
import { wardrobeMerc } from "@/components/wardrobe/wardrobe-models";
import { WornStageRoom } from "@/components/worn-look/worn-look-stage";
import { useMe } from "@/hooks/use-me";

/** The picks saved on this device; none when storage is blocked. */
function savedLooks() {
	try {
		return parseSavedLooks(window.localStorage.getItem(LOOK_STORAGE_KEY));
	} catch {
		return {};
	}
}

export function UnusualStage({ item }: { item: WardrobeItem }) {
	const { data: me } = useMe();
	const [saved] = useState(savedLooks);
	const { class: tfClass, team } = lobbyLook({
		fallback: "soldier",
		live: null,
		saved: saved[me?.user.steamId ?? ""] ?? null,
		team: "red",
	});
	const spec = wardrobeMerc(item, tfClass, team);
	const label = `${item.name} on the ${classTitle(tfClass)}`;
	const still = (
		// biome-ignore lint/performance/noImgElement: static stills from public/wardrobe
		<img alt="" height={600} src={item.image} width={450} />
	);
	return (
		<figure aria-label={label} className="tf2-skin-stage">
			{spec ? (
				<WornStageRoom
					figure={
						<WardrobeMerc
							label={`${label}, drag to turn`}
							picture={still}
							spec={spec}
						/>
					}
					fill
					team={team}
				/>
			) : (
				<span className="worn-look-fallback">{still}</span>
			)}
		</figure>
	);
}
