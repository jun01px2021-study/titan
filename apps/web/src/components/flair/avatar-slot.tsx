"use client";

// The Loadout's Avatar slot (#434): the picture the player wears now, and
// the picker that changes it. The picker's open state is in the address
// (`?avatar=choose`), so Back closes it, Forward and a reload open it again,
// and the profile and settings link straight to it.

import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useRef } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { PlayerPicture } from "@/components/player/player-picture";
import { AVATAR_PICKER_PARAM, AVATAR_PICKER_VALUE } from "./look-slots";
import { SlotTile } from "./look-tiles";

const AvatarPicker = dynamic(
	() => import("./avatar-picker").then((m) => m.AvatarPicker),
	{ ssr: false }
);

/** The picker's open state, kept in the address's query. */
function usePickerInAddress() {
	const search = useSearchParams();
	const pathname = usePathname();
	const open = search.get(AVATAR_PICKER_PARAM) === AVATAR_PICKER_VALUE;
	/** This page put the open picker in the history, so Back takes it out. */
	const pushed = useRef<boolean>(false);

	const setOpen = useCallback(
		(next: boolean) => {
			const url = new URL(window.location.href);
			if (next) {
				url.searchParams.set(AVATAR_PICKER_PARAM, AVATAR_PICKER_VALUE);
				window.history.pushState(null, "", url);
				pushed.current = true;
				return;
			}
			if (pushed.current) {
				pushed.current = false;
				window.history.back();
				return;
			}
			url.searchParams.delete(AVATAR_PICKER_PARAM);
			window.history.replaceState(null, "", `${pathname}${url.search}`);
		},
		[pathname]
	);
	return [open, setOpen] as const;
}

export function AvatarSlot({
	avatar,
	name,
	steamId,
}: {
	/** The picture worn now (the profile's avatar). */
	avatar: string | null | undefined;
	name: string;
	steamId: string;
}) {
	const [open, setOpen] = usePickerInAddress();
	const mounted = useOpenedOnce(open);
	return (
		<>
			<SlotTile
				ariaLabel="Avatar: change the picture next to your name"
				label="Avatar"
				onClick={() => setOpen(true)}
				quality="Common"
				tip="Your Steam avatar or your titan 3D avatar."
			>
				<PlayerPicture
					className="size-16"
					hat={false}
					player={{ avatar, name }}
				/>
			</SlotTile>
			{mounted ? (
				<AvatarPicker
					name={name}
					onOpenChange={setOpen}
					open={open}
					steamId={steamId}
				/>
			) : null}
		</>
	);
}
