"use client";

import type { TitanLook } from "@hype/contracts/avatar-look";
import { plainText } from "@hype/contracts/colour-codes";
import {
	type FlairItem,
	type FlairKind,
	type FlairLoadout,
	flairOfKind,
	flairSourceShort,
	flairSourceText,
} from "@hype/contracts/flair-catalog";
import { listFlair } from "@hype/contracts/flair-listing";
import { siteThemeOfItem } from "@hype/contracts/site-themes";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { BannerArt, EffectArt } from "@/components/flair/art";
import {
	ownerAttr,
	wornDesign,
	wornTheme,
} from "@/components/flair/flair-model";
import { PlayerAvatar } from "@/components/flair/player-avatar";
import { PlayerName } from "@/components/flair/player-name";
import { ProfileBanner } from "@/components/flair/profile-banner";
import { DesignThumb, ThemeThumb } from "@/components/flair/theme-scene";
import { ThemeScope } from "@/components/flair/theme-scope";
import { PlayerPicture } from "@/components/player/player-picture";
import { SiteThemeThumb } from "@/components/site-themes/site-theme-thumb";
import { PlayerCard } from "@/components/social/player-card";

/*
 * The player's flair as others see it (the preview card and the small item
 * pictures) and the words of a locked item. Shared by the Flair settings,
 * the Loadout's look, without the settings controls.
 */

/**
 * Items of a kind for a picker, by the one listing rule of every flair list
 * (@hype/contracts/flair-listing): everything the player owns, plus the rest
 * except birthday hats of years still to come and items of a season that is
 * not running.
 */
export const listedFlairOfKind = (
	kind: FlairKind,
	owned: ReadonlySet<string>
): FlairItem[] => listFlair(flairOfKind(kind), { now: Date.now(), owned });

/**
 * What a locked tile shows under its name: the shop price, or the goal of an
 * earned item ("Play 50 h").
 */
export const lockedLabel = (item: FlairItem): string =>
	flairSourceShort(item.source);

/** Why a locked item cannot be worn, in a sentence or two. */
export const lockedReason = (item: FlairItem): string =>
	`${plainText(item.name)}: ${flairSourceText(item.source)}`;

/** The player whose card the section previews. */
export interface FlairSelf {
	avatar: string;
	/** A Titan 3D avatar tried on, instead of the picture they have. */
	look?: TitanLook | null;
	name: string;
	nameColor?: string | null;
	steamId: string;
}

/**
 * The player's look as others see it: the profile, and beside it (under it
 * where there is no room) the player card, the same one a name opens
 * (#1834). `card={false}` is the profile alone, for small places.
 */
export function FlairPreview({
	card = true,
	loadout,
	self,
}: {
	card?: boolean;
	loadout: FlairLoadout;
	self: FlairSelf;
}) {
	if (!card) {
		return <ProfilePreview loadout={loadout} self={self} />;
	}
	return (
		<div className="flex flex-wrap items-start gap-3">
			<Place title="On your profile">
				<ProfilePreview loadout={loadout} self={self} />
			</Place>
			<Place title="On your player card">
				<CardPreview loadout={loadout} self={self} />
			</Place>
		</div>
	);
}

/** One place where the look shows, with its name over it. */
function Place({ children, title }: { children: ReactNode; title: string }) {
	return (
		<div className="min-w-64 flex-1 basis-64">
			<p className="mb-1.5 text-muted-foreground text-xs">{title}</p>
			{children}
		</div>
	);
}

/** The card that opens on the player's name, without its buttons. */
function CardPreview({
	loadout,
	self,
}: {
	loadout: FlairLoadout;
	self: FlairSelf;
}) {
	return (
		<div
			aria-label="Preview of your player card"
			className="max-w-80"
			role="img"
		>
			<PlayerCard
				avatar={
					<PlayerPicture
						className="size-20"
						context="profile"
						player={{
							avatar: self.avatar,
							flair: loadout,
							look: self.look,
							name: self.name,
							steamId: self.steamId,
						}}
					/>
				}
				className="rounded-2xl"
				flair={loadout}
				own
				steamId={self.steamId}
			>
				<p className="theme-name mt-2 truncate font-semibold text-lg">
					<PlayerName
						context="profile"
						flair={loadout}
						nameColor={self.nameColor}
						steamId={self.steamId}
					>
						{self.name}
					</PlayerName>
				</p>
				<p className="mt-1 text-muted-foreground text-xs">
					Opens when someone points at your name, or holds it on a phone.
				</p>
			</PlayerCard>
		</div>
	);
}

/**
 * The player's profile as others see it: header, then a list row. In a
 * profile theme it lies on the theme's scene, in the theme's colours.
 */
function ProfilePreview(props: { loadout: FlairLoadout; self: FlairSelf }) {
	const design = wornDesign(props.loadout);
	const theme = wornTheme(props.loadout);
	if (!(design || theme)) {
		return <PreviewCard {...props} />;
	}
	return (
		<ThemeScope
			className="relative isolate overflow-hidden rounded-2xl p-3 pt-8 md:p-5 md:pt-12"
			flair={props.loadout}
			own
		>
			<div className="absolute inset-0 -z-10">
				{design ? (
					<DesignThumb className="size-full" scene={design.look.scene} />
				) : null}
				{theme ? <ThemeThumb className="size-full" id={theme} /> : null}
			</div>
			<PreviewCard {...props} />
		</ThemeScope>
	);
}

function PreviewCard({
	loadout,
	self,
}: {
	loadout: FlairLoadout;
	self: FlairSelf;
}) {
	const player = {
		avatar: self.avatar,
		flair: loadout,
		look: self.look,
		name: self.name,
		steamId: self.steamId,
	};
	return (
		<div
			aria-label="Preview of your profile card"
			className="overflow-hidden rounded-2xl bg-card"
			role="img"
		>
			<ProfileBanner
				className="h-24 md:h-28"
				flair={loadout}
				steamId={self.steamId}
			/>
			<div className="relative -mt-6 flex items-end gap-3 px-4 pb-3">
				<PlayerPicture
					className="size-16 ring-4 ring-background"
					context="profile"
					player={player}
				/>
				<p className="min-w-0 truncate pb-1 font-semibold text-lg tracking-tight">
					<PlayerName
						context="profile"
						flair={loadout}
						nameColor={self.nameColor}
						steamId={self.steamId}
					>
						{self.name}
					</PlayerName>
				</p>
			</div>
			<div className="flex items-center gap-3 border-t px-4 py-3 text-sm">
				<span className="w-5 text-right font-mono text-muted-foreground text-xs tabular-nums">
					1
				</span>
				<PlayerPicture className="size-7" player={player} />
				<PlayerName
					className="min-w-0 truncate font-medium"
					flair={loadout}
					nameColor={self.nameColor}
					steamId={self.steamId}
				>
					{self.name}
				</PlayerName>
				<span className="ml-auto font-mono text-muted-foreground text-xs tabular-nums">
					1,204
				</span>
			</div>
		</div>
	);
}

/** The box of a look that has nothing to show yet. */
const EmptySwatch = () => (
	<span className="block h-12 rounded-md bg-gradient-to-br from-muted to-background" />
);

/** A site theme's own small page (#1784). */
function SiteThemeSwatch({ item }: { item?: FlairItem }) {
	const theme = siteThemeOfItem(item?.id);
	return theme ? (
		<SiteThemeThumb className="h-12 rounded-md" theme={theme} />
	) : (
		<EmptySwatch />
	);
}

/**
 * A small picture of one item (or of "none") inside its tile. `owner` is the
 * viewer, so "Show other players' flair" never hides the tiles.
 */
export function Swatch({
	kind,
	item,
	owner,
}: {
	kind: FlairKind;
	item?: FlairItem;
	owner: string;
}) {
	const loadout: FlairLoadout = item ? { [kind]: item.id } : {};
	switch (kind) {
		case "hat":
		case "frame":
			return (
				<span className="grid h-12 place-items-end justify-center pb-1">
					<PlayerAvatar flair={loadout} steamId={owner}>
						<span className="block size-8 rounded-full bg-muted ring-1 ring-foreground/10" />
					</PlayerAvatar>
				</span>
			);
		case "backdrop":
			// The backdrop alone: a figure in front of it hid most of the scene
			// (#2357). With no item, a grey figure on the tile's own grey circle.
			return (
				<span className="grid h-12 place-items-center">
					<span className="rounded-full bg-muted">
						<PlayerAvatar flair={loadout} steamId={owner}>
							{item ? (
								<span className="relative block size-12 rounded-full ring-1 ring-foreground/10" />
							) : (
								<span className="relative block size-9 overflow-hidden rounded-full text-muted-foreground ring-1 ring-foreground/10">
									<svg
										aria-hidden="true"
										className="block size-full"
										focusable="false"
									>
										<use href="/avatars/class/soldier.svg#s" />
									</svg>
								</span>
							)}
						</PlayerAvatar>
					</span>
				</span>
			);
		case "nameplate":
			return (
				<span className="grid h-12 items-center">
					<PlayerName
						className="block truncate text-center font-medium text-xs"
						flair={loadout}
						steamId={owner}
					>
						Name
					</PlayerName>
				</span>
			);
		case "nameStyle":
			return (
				<span className="grid h-12 place-items-center">
					<PlayerName
						className="font-semibold text-base"
						flair={loadout}
						steamId={owner}
					>
						Name
					</PlayerName>
				</span>
			);
		case "banner":
		case "effect":
			return (
				<span
					className="relative block h-12 overflow-hidden rounded-md bg-gradient-to-br from-muted to-background"
					data-flair-owner={ownerAttr(owner)}
				>
					{item && kind === "banner" ? <BannerArt id={item.id} /> : null}
					{item && kind === "effect" ? (
						<>
							<span className="absolute inset-0 bg-[oklch(0.3_0.06_270)]" />
							{/* A drawn effect is made for the header: half size, a tile shows the scene. */}
							<span
								className={cn(
									"absolute top-0 left-0",
									item.drawing
										? "size-[200%] origin-top-left scale-50"
										: "size-full"
								)}
							>
								<EffectArt id={item.id} onScreen={false} />
							</span>
						</>
					) : null}
				</span>
			);
		case "theme":
			return item ? (
				<ThemeThumb className="h-12 rounded-md" id={item.id} />
			) : (
				<EmptySwatch />
			);
		case "siteTheme":
			return <SiteThemeSwatch item={item} />;
		default:
			return null;
	}
}

/** A Flair item's picture sized for an 80 px tile. */
export function FlairPicture({
	kind,
	item,
	owner,
}: {
	kind: FlairKind;
	item?: FlairItem;
	owner: string;
}) {
	return (
		<span className="block w-full">
			<Swatch item={item} kind={kind} owner={owner} />
		</span>
	);
}
