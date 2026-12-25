"use client";

import type { WardrobeItemDto } from "@hype/contracts/wardrobe";
import { Button } from "@hype/ui/components/button";
import { CheckIcon, ShirtIcon } from "lucide-react";

import { HoldButton } from "@/components/core/micro/hold-button";
import { Credits } from "@/components/core/num";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";

import { unlockState } from "./state";

type Item = WardrobeItemDto;

/** Wears an owned item on the player's figure and avatar, or takes it off. */
function WearAction({
	className,
	onWear,
	pending,
	worn,
}: {
	className: string;
	onWear: (on: boolean) => void;
	pending: boolean;
	worn: boolean;
}) {
	return (
		<div className="space-y-2">
			<Button
				busy={pending}
				className={className}
				onClick={() => onWear(!worn)}
				variant={worn ? "secondary" : "default"}
			>
				{worn ? (
					<CheckIcon aria-hidden="true" />
				) : (
					<ShirtIcon aria-hidden="true" />
				)}
				{worn ? "Take it off" : "Wear it"}
			</Button>
			<p className="text-center text-muted-foreground text-xs">
				{worn
					? "You are wearing it. It shows on your Titan 3D avatar and on your profile."
					: "It shows on your Titan 3D avatar and on your profile."}
			</p>
		</div>
	);
}

/** The dialog's action: sign in, wear, hold to unlock, or what is missing. */
export function UnlockAction({
	item,
	viewer,
	pending,
	worn,
	onUnlock,
	onWear,
}: {
	item: Item;
	viewer: { balance: number; owned: readonly string[] } | null;
	pending: boolean;
	worn: boolean;
	onUnlock: () => void;
	onWear: (on: boolean) => void;
}) {
	const state = unlockState(item, viewer);
	const wide = "h-11 w-full rounded-full font-bold";
	switch (state.kind) {
		case "signed-out":
			return (
				<div className="space-y-2">
					<SteamSignInButton
						className={wide}
						label="Sign in to unlock"
						size="lg"
					/>
					<p className="text-center text-muted-foreground text-xs">
						Credits come from playing on Titan servers.
					</p>
				</div>
			);
		case "owned":
			return (
				<WearAction
					className={wide}
					onWear={onWear}
					pending={pending}
					worn={worn}
				/>
			);
		case "ready":
			return (
				<HoldButton
					busy={pending}
					className={wide}
					disabled={pending}
					onConfirm={onUnlock}
				>
					Hold to unlock for <Credits cents={item.priceCents} />
				</HoldButton>
			);
		default:
			return (
				<Button className={wide} disabled variant="secondary">
					<Credits cents={state.missingCents} /> missing
				</Button>
			);
	}
}
