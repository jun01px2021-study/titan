"use client";

import { orderedSections } from "@hype/contracts/profile-sections";
import type { ThemeLook } from "@hype/contracts/theme-look";
import {
	type CardAmount,
	THEME_CARD_LIMITS,
	type ThemeCards,
	type ThemeLayoutPart,
} from "@hype/contracts/theme-parts";
import { readableLook } from "@hype/contracts/theme-readable";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpDownIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { ThemeScope } from "@/components/flair/theme-scope";
import { isFullProfile } from "@/lib/seo-schema-social";

import { GroupToggle } from "./group-toggle";
import {
	CARD_LOOKS,
	cardsIn,
	LAYOUT_NAMES,
	USUAL,
	withCards,
	withLayout,
} from "./parts-model";
import { PickTile } from "./pick-tile";
import {
	OWN_PROFILE_KEY,
	type PreviewPlayer,
	useOwnProfile,
	wearingLook,
} from "./preview-profile";
import { SliderRow } from "./slider-row";
import { Backdrop } from "./tile-backdrop";
import type { Designer, Working } from "./use-designer";

/* A dialog of its own, like on the profile. */
const ProfileSectionsEditor = dynamic(
	() =>
		import("@/components/social/profile-sections-editor").then(
			(m) => m.ProfileSectionsEditor
		),
	{ ssr: false }
);

/** One card in a style, on the member's scene. */
function CardTile({
	cards,
	dark,
	label,
	look,
	onPick,
	selected,
}: {
	cards: ThemeCards | undefined;
	dark: boolean;
	label: string;
	look: ThemeLook;
	onPick: () => void;
	selected: boolean;
}) {
	const shown = readableLook(withCards(look, cards)).look;
	// A tile has no light and dark of its own: it shows the colors on show.
	const palette = dark ? shown.night : shown.day;
	return (
		<PickTile label={label} onPick={onPick} selected={selected}>
			<Backdrop dark={dark} scene={look.scene} />
			<ThemeScope
				className="absolute inset-2"
				flair={wearingLook({}, { ...shown, day: palette, night: palette })}
				own
			>
				<span className="theme-sheet m-0! block size-full overflow-hidden rounded-lg! p-2.5!">
					<span className="flex size-full flex-col justify-center gap-1.5 rounded-xl bg-card px-3">
						<span className="h-1.5 w-1/2 rounded-full bg-foreground" />
						<span className="h-1 w-4/5 rounded-full bg-muted-foreground" />
						<span className="h-1 w-2/3 rounded-full bg-muted-foreground" />
					</span>
				</span>
			</ThemeScope>
		</PickTile>
	);
}

/** The style of the cards, and its amounts once one was picked. */
function Cards({
	dark,
	look,
	onCards,
}: {
	dark: boolean;
	look: ThemeLook;
	onCards: (
		next: (now: ThemeCards | undefined) => ThemeCards | undefined
	) => void;
}) {
	const { cards } = look;
	const slider = (
		key: CardAmount,
		label: string,
		shown: string,
		step?: number
	) =>
		cards ? (
			<SliderRow
				label={label}
				max={THEME_CARD_LIMITS[key][1]}
				min={THEME_CARD_LIMITS[key][0]}
				onValue={(value) => onCards((now) => now && { ...now, [key]: value })}
				shown={shown}
				step={step}
				value={cards[key]}
			/>
		) : null;
	return (
		<section className="space-y-3">
			<h2 className="font-medium text-sm">Cards</h2>
			<div className={cn("grid grid-cols-2 gap-3", dark && "dark")}>
				<CardTile
					cards={undefined}
					dark={dark}
					label="Plain"
					look={look}
					onPick={() => onCards(() => undefined)}
					selected={!cards}
				/>
				{CARD_LOOKS.map(({ name, start }) => (
					<CardTile
						cards={cardsIn(start.style, cards)}
						dark={dark}
						key={start.style}
						label={name}
						look={look}
						onPick={() => onCards((now) => cardsIn(start.style, now))}
						selected={cards?.style === start.style}
					/>
				))}
			</div>
			{cards ? (
				<div className="space-y-1">
					{slider("alpha", "How solid the cards are", `${cards.alpha}%`, 5)}
					{slider("page", "How solid the page is", `${cards.page}%`, 5)}
					{cards.page < 100
						? slider("blur", "Blur behind the page", offOr(cards.blur, "px"))
						: null}
					{slider("corners", "Round corners", offOr(cards.corners, "px"))}
					{slider("border", "Border", offOr(cards.border, "px"))}
					{slider("shadow", "Shadow", offOr(cards.shadow, "%"), 5)}
					<p className="text-muted-foreground text-xs">
						Text on a see-through page gets a little darker or lighter where it
						would be hard to read.
					</p>
				</div>
			) : null}
		</section>
	);
}

const offOr = (value: number, unit: string): string =>
	value === 0 ? "None" : `${value}${unit === "%" ? unit : ` ${unit}`}`;

/** One part of the layout and its choices. */
function LayoutChoice<Part extends ThemeLayoutPart>({
	designer,
	look,
	part,
}: {
	designer: Designer;
	look: ThemeLook;
	part: Part;
}) {
	const { choices, label } = LAYOUT_NAMES[part];
	return (
		<section className="space-y-2">
			<h2 className="font-medium text-sm">{label}</h2>
			<GroupToggle<(typeof choices)[number]["id"]>
				groups={choices}
				label={label}
				onGroup={(next) =>
					designer.setLook((old) =>
						withLayout(old, part, next === USUAL ? undefined : next)
					)
				}
				value={look.layout?.[part] ?? USUAL}
			/>
		</section>
	);
}

/** The order of the profile's sections: one for the profile, in any theme. */
function Sections({ steamId }: { steamId: string }) {
	const { data } = useOwnProfile(steamId);
	const cache = useQueryClient();
	const [open, setOpen] = useState(false);
	const opened = useOpenedOnce(open);
	if (!(data && isFullProfile(data))) {
		return null;
	}
	return (
		<section className="space-y-2">
			<h2 className="font-medium text-sm">Sections</h2>
			<Button
				className="h-11 w-full lg:h-9"
				onClick={() => setOpen(true)}
				variant="outline"
			>
				<ArrowUpDownIcon aria-hidden="true" data-icon="inline-start" />
				Reorder sections
			</Button>
			<p className="text-muted-foreground text-xs">
				The order belongs to your profile, not to this design. It is the same in
				every theme.
			</p>
			{opened ? (
				<ProfileSectionsEditor
					empty={[]}
					onOpenChange={(next) => {
						setOpen(next);
						if (!next) {
							// The editor saves by itself: read the order again.
							cache.invalidateQueries({ queryKey: OWN_PROFILE_KEY });
						}
					}}
					open={open}
					order={orderedSections(data.sectionOrder)}
				/>
			) : null}
		</section>
	);
}

/** The cards, the top of the profile and the order of its sections (#1835). */
export function PageTab({
	dark,
	designer,
	player,
	working,
}: {
	dark: boolean;
	designer: Designer;
	player: PreviewPlayer;
	working: Working;
}) {
	const { look } = working;
	return (
		<div className="space-y-5">
			<Cards
				dark={dark}
				look={look}
				onCards={(next) =>
					designer.setLook((old) => withCards(old, next(old.cards)))
				}
			/>
			<LayoutChoice designer={designer} look={look} part="banner" />
			<LayoutChoice designer={designer} look={look} part="shape" />
			{look.pieces.frame && look.layout?.shape ? (
				<p className="text-muted-foreground text-xs">
					Your picture stays round while the design has a frame.
				</p>
			) : null}
			<LayoutChoice designer={designer} look={look} part="place" />
			<Sections steamId={player.steamId} />
		</div>
	);
}
