"use client";

// A pose on the viewer's own avatar, in the window of its item (#1969): their
// Titan 3D avatar as others will see it, moving when the pose moves.
import type { AvatarChoice } from "@hype/contracts/avatar-choice";
import type { FlairMine } from "@hype/contracts/flair";
import type { PoseKind } from "@hype/contracts/poses";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { FlairPreview } from "@/components/flair/flair-preview";
import { AVATAR_CHOICE_KEY } from "@/components/flair/titan-avatar";
import { FLAIR_QUERY_KEY } from "@/components/flair/use-my-flair";
import {
	type TitanAvatar,
	useTitanAvatar,
} from "@/components/flair/use-titan-avatar";
import { classTitle } from "@/components/tf2/classes";
import { useStill3d } from "@/hooks/use-lite";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

function noteOf(
	{ drawn, failed, tfClass }: TitanAvatar,
	choice: AvatarChoice["kind"] | undefined
): string {
	if (failed) {
		return "This pose could not be drawn on this device. Try on a computer.";
	}
	if (!drawn) {
		return "Drawing this pose on your avatar.";
	}
	if (!drawn.posed) {
		return `The ${classTitle(tfClass)} cannot do this pose: your avatar keeps the usual one.`;
	}
	return choice === "loadout"
		? "Your avatar in this pose, as everyone sees it."
		: "Your Titan 3D avatar in this pose. You have another picture now: you can switch when you wear the pose.";
}

export function PoseTryOn({ id, kind }: { id: string; kind: PoseKind }) {
	const { data: me } = useMe();
	const { hold, offer, show } = useStill3d();
	const signedIn = Boolean(me);
	const flair = useQuery({
		enabled: signedIn,
		queryFn: () => api.get<FlairMine>("/api/flair/mine"),
		queryKey: FLAIR_QUERY_KEY,
	});
	const choice = useQuery({
		enabled: signedIn,
		queryFn: () => api.get<AvatarChoice>("/api/core/avatar"),
		queryKey: AVATAR_CHOICE_KEY,
	});
	const profile = me?.profile;
	const wardrobe = useMemo(() => ({ [kind]: id }), [id, kind]);
	const titan = useTitanAvatar({
		open: Boolean(profile) && !hold && !choice.isPending,
		steamId: profile?.steamId ?? "",
		wanted: choice.data?.tfClass ?? null,
		wardrobe,
	});
	if (!profile) {
		return null;
	}
	return (
		<div className="mt-3 space-y-2">
			<FlairPreview
				loadout={flair.data?.equipped ?? {}}
				self={{
					avatar: profile.avatar,
					look: titan.look,
					name: profile.name,
					nameColor: profile.nameColor,
					steamId: profile.steamId,
				}}
			/>
			{offer ? (
				<Button onClick={show} size="sm" variant="outline">
					Show this pose on your avatar
				</Button>
			) : (
				<p className="text-muted-foreground text-xs" role="status">
					{noteOf(titan, choice.data?.kind)}
				</p>
			)}
		</div>
	);
}
