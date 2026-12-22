"use client";

// The avatar picker, opened where the player already is (#434, #1335): the
// Loadout's Avatar slot, their own picture on their profile and the Avatar row
// of their settings. The picker's open state is in the address
// (`?avatar=choose`), so Back closes it, and Forward and a reload open it
// again. Put it on a page once: each one opens on the same address.

import { cn } from "@hype/ui/lib/utils";
import { CameraIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useRef } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { AVATAR_PICKER_PARAM, AVATAR_PICKER_VALUE } from "./look-slots";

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

interface Player {
	name: string;
	steamId: string;
}

/** The picker of the signed-in player; `children` draws what opens it. */
export function AvatarChange({
	children,
	name,
	steamId,
}: Player & { children: (open: () => void) => ReactNode }) {
	const [open, setOpen] = usePickerInAddress();
	const mounted = useOpenedOnce(open);
	return (
		<>
			{children(() => setOpen(true))}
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

/**
 * The player's own picture as a button that changes it, with a camera on its
 * edge, so a phone shows that it can be pressed too.
 */
export function AvatarChangePicture({
	badgeClassName,
	children,
	onClick,
}: {
	badgeClassName?: string;
	/** The picture. */
	children: ReactNode;
	onClick: () => void;
}) {
	return (
		<button
			aria-label="Change your avatar"
			className="group/avatar-change relative block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
			onClick={onClick}
			title="Change your avatar"
			type="button"
		>
			{children}
			<span
				aria-hidden="true"
				className={cn(
					"absolute bottom-0 left-0 z-20 grid size-7 place-items-center rounded-full bg-foreground text-background ring-2 ring-background transition-transform group-hover/avatar-change:scale-110 motion-reduce:transition-none",
					badgeClassName
				)}
			>
				<CameraIcon className="size-3.5" />
			</span>
		</button>
	);
}

/** Your own picture on your profile: press it to change it there. */
export function ProfilePictureChange({
	children,
	name,
	steamId,
}: Player & {
	/** The picture. */
	children: ReactNode;
}) {
	return (
		<AvatarChange name={name} steamId={steamId}>
			{(open) => (
				<AvatarChangePicture badgeClassName="md:size-9" onClick={open}>
					{children}
				</AvatarChangePicture>
			)}
		</AvatarChange>
	);
}
