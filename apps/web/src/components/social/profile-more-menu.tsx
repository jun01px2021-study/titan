"use client";

// The "…" button beside Follow and Message in a profile header. Its menu
// (profile-more-popup.tsx) and the menu code under it are a chunk of their
// own, loaded on the first press (LazyMenu): a profile page that nobody opens
// the menu on never downloads them.
import { lazy } from "react";

import { ActionsButton } from "@/components/core/actions-button";
import { preloadChunk } from "@/components/core/lazy-dialog";
import { LazyMenu } from "@/components/core/lazy-menu";

const loadPopup = () => import("./profile-more-popup");
const ProfileMorePopup = lazy(() =>
	loadPopup().then((m) => ({ default: m.ProfileMorePopup }))
);
const preloadPopup = preloadChunk(loadPopup);

export function ProfileMoreMenu({
	designId,
	name,
	serverIp,
	steamId,
}: {
	/** The player's own profile theme on show (#1783), which can be reported. */
	designId?: string;
	name: string;
	/** The game the player is in (or was last in); empty when unknown. */
	serverIp: string;
	steamId: string;
}) {
	return (
		<LazyMenu
			popup={
				<ProfileMorePopup
					designId={designId}
					name={name}
					serverIp={serverIp}
					steamId={steamId}
				/>
			}
			preload={preloadPopup}
			trigger={
				<ActionsButton
					label={`More for ${name}`}
					size="icon-sm"
					variant="outline"
				/>
			}
		/>
	);
}
