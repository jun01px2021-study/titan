"use client";

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { CheckIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";

import { CardArt } from "@/components/site/card-art";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useMe } from "@/hooks/use-me";

import type { Perk } from "./plus-perks";
import { siteShopHref } from "./shop-filters";
import { findSiteShopItem, type SitePerkItem } from "./site-shop";

const WIDE = "h-11 w-full rounded-full font-bold";

/** What Titan+ costs, as the Loadout's Titan+ card says (plus-settings.tsx). */
const PLUS_PRICE = "from US$2.29 / month";

/** The perk's art, and where it is set. */
function PerkPreview({ perk }: { perk: Perk }) {
	return (
		<div className="grid place-items-center gap-3 rounded-lg bg-muted/50 p-6 text-center">
			<CardArt className="size-28 sm:size-28" src={perk.art} />
			<p className="text-muted-foreground text-sm">
				{perk.command
					? `Set it in your Loadout's Site part, or in game with ${perk.command}.`
					: "Set it in your Loadout's Site part."}
			</p>
		</div>
	);
}

/** Sign in, set it (with Titan+), or Get Titan+. */
function PerkAction({ item }: { item: SitePerkItem }) {
	const { data: me } = useMe();
	if (!me) {
		return (
			<SteamSignInButton
				callbackURL={siteShopHref(item.ref)}
				className={WIDE}
				label="Sign in to buy"
				size="lg"
			/>
		);
	}
	if (me.plus) {
		return (
			<Button
				className={WIDE}
				nativeButton={false}
				render={<Link href="/loadout?tab=site#plus" />}
				variant="secondary"
			>
				<CheckIcon aria-hidden="true" />
				Yours with Titan+ · set it in your Loadout
			</Button>
		);
	}
	return (
		<Button
			className={WIDE}
			nativeButton={false}
			render={<Link href="/plus" />}
			variant="plus"
		>
			<SparklesIcon aria-hidden="true" />
			Get Titan+
		</Button>
	);
}

/**
 * A Titan+ perk in the shop (`/shop?category=Site+Look&look=plus:<id>`): what
 * it does and that it comes with Titan+. The looks sold for credits open the
 * normal item dialog (item-dialog.tsx).
 */
export function SiteShopDialog({
	itemRef,
	onClose,
}: {
	itemRef: string | null;
	onClose: () => void;
}) {
	const found = findSiteShopItem(itemRef);
	const item = found?.source === "plus" ? found : undefined;
	return (
		<Dialog
			onOpenChange={(open) => (open ? null : onClose())}
			open={Boolean(item)}
		>
			<DialogContent className="sm:max-w-lg">
				{item ? (
					<>
						<DialogHeader className="text-left">
							<p className="text-muted-foreground text-xs">{item.kindLabel}</p>
							<DialogTitle className="text-xl">{item.name}</DialogTitle>
							<DialogDescription>{item.blurb}</DialogDescription>
						</DialogHeader>
						<PerkPreview perk={item.perk} />
						<p className="flex items-center gap-1.5 font-semibold text-lg">
							<SparklesIcon aria-hidden="true" className="size-4" />
							Comes with Titan+
							<span className="font-normal text-muted-foreground text-sm">
								· {PLUS_PRICE}
							</span>
						</p>
						{/* Pinned to the bottom of the phone drawer (drawer-phone.css). */}
						<DialogFooter>
							<PerkAction item={item} />
						</DialogFooter>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
