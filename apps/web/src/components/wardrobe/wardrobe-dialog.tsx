"use client";

import type { WardrobeItemDto } from "@hype/contracts/wardrobe";
import {
	formatPlay,
	type WardrobeLoadout,
} from "@hype/contracts/wardrobe-catalog";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { CheckIcon, ClockIcon, ShirtIcon } from "lucide-react";

import { CreditsIcon } from "@/components/core/currency-icon";
import { HoldButton } from "@/components/core/micro/hold-button";
import { Credits } from "@/components/core/num";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useLite } from "@/hooks/use-lite";

import { unlockState } from "./state";
import { Wardrobe3D } from "./wardrobe-3d";
import { wardrobeFitsEveryClass } from "./wardrobe-acts";
import { KindChip, Price, Progress } from "./wardrobe-parts";

type Item = WardrobeItemDto;

/** Wears an owned item on the player's figure, or takes it off. */
function WearAction({
	className,
	item,
	onWear,
	pending,
	worn,
}: {
	className: string;
	item: Item;
	onWear: (on: boolean) => void;
	pending: boolean;
	worn: boolean;
}) {
	if (!wardrobeFitsEveryClass(item)) {
		return (
			<Button className={className} disabled variant="secondary">
				<CheckIcon aria-hidden="true" />
				Owned
			</Button>
		);
	}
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
					? "You are wearing it. It shows on your figure on your profile."
					: "It shows on your figure on your profile."}
			</p>
		</div>
	);
}

/** The dialog's action: sign in, wear, hold to unlock, or the play left. */
function UnlockAction({
	item,
	viewer,
	rate,
	pending,
	worn,
	onUnlock,
	onWear,
}: {
	item: Item;
	viewer: { balance: number; owned: readonly string[] } | null;
	rate: number;
	pending: boolean;
	worn: boolean;
	onUnlock: () => void;
	onWear: (on: boolean) => void;
}) {
	const state = unlockState(item, viewer, rate);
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
					item={item}
					onWear={onWear}
					pending={pending}
					worn={worn}
				/>
			);
		case "ready":
			return (
				<HoldButton className={wide} disabled={pending} onConfirm={onUnlock}>
					Hold to unlock for <CreditsIcon className="size-4 scale-100" />
					<Credits cents={item.priceCents} />
				</HoldButton>
			);
		default:
			return (
				<Button className={wide} disabled variant="secondary">
					<ClockIcon aria-hidden="true" />
					{formatPlay(state.hoursLeft)} to go
				</Button>
			);
	}
}

/**
 * The item's still, or its loop when it has one. In low performance mode the
 * loop waits for a press on play.
 */
function ItemPicture({ item }: { item: Item }) {
	const lite = useLite();
	return item.clip ? (
		<video
			autoPlay={lite === false}
			className="size-full object-cover"
			controls={lite === true}
			loop
			muted
			playsInline
			poster={item.image}
			src={item.clip}
		/>
	) : (
		// biome-ignore lint/performance/noImgElement: static preview art
		<img
			alt=""
			className="size-full object-cover"
			height={600}
			src={item.image}
			width={450}
		/>
	);
}

export function PreviewDialog({
	item,
	balance,
	equipped,
	live3d,
	viewer,
	rate,
	pending,
	onUnlock,
	onWear,
	onClose,
}: {
	item: Item | null;
	balance: number | null;
	/** What the player wears now. */
	equipped: WardrobeLoadout;
	live3d: boolean;
	viewer: { balance: number; owned: readonly string[] } | null;
	rate: number;
	pending: boolean;
	onUnlock: (item: Item) => void;
	/** Puts the item on, or takes it off. */
	onWear: (item: Item, on: boolean) => void;
	onClose: () => void;
}) {
	const owned = Boolean(item && viewer?.owned.includes(item.id));
	return (
		<Dialog
			onOpenChange={(open) => (open ? null : onClose())}
			open={Boolean(item)}
		>
			{/* On a phone the drawer is half the screen: a wide picture, the
			    details scroll under it and the unlock button stays pinned. */}
			<DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-3xl">
				{item ? (
					<div className="grid sm:grid-cols-[1.1fr_1fr]">
						<div className="relative aspect-[16/10] bg-[#4a1d19] sm:aspect-auto sm:min-h-[30rem]">
							{live3d ? (
								<Wardrobe3D
									item={item}
									key={item.id}
									picture={<ItemPicture item={item} />}
								/>
							) : (
								<ItemPicture item={item} />
							)}
							<span className="pointer-events-none absolute top-3 left-3">
								<KindChip kind={item.kind} />
							</span>
						</div>
						<div className="flex flex-col gap-5 p-6">
							<DialogHeader className="text-left">
								<DialogTitle className="font-display font-extrabold text-3xl uppercase leading-none">
									{item.name}
								</DialogTitle>
								<DialogDescription>{item.blurb}</DialogDescription>
							</DialogHeader>
							<Price item={item} large />
							<Progress
								balance={balance}
								item={item}
								owned={owned}
								rate={rate}
							/>
							<div
								className="mt-auto max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-6 max-sm:-mb-6 max-sm:bg-popover max-sm:px-6 max-sm:pt-3 max-sm:pb-4"
								data-drawer-footer=""
							>
								<UnlockAction
									item={item}
									onUnlock={() => onUnlock(item)}
									onWear={(on) => onWear(item, on)}
									pending={pending}
									rate={rate}
									viewer={viewer}
									worn={equipped[item.kind] === item.id}
								/>
							</div>
						</div>
					</div>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
