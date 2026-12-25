import {
	type FlairLoadout,
	themeHides,
	themeOfSetItem,
	themePieceId,
} from "@hype/contracts/flair-catalog";
import { cn } from "@hype/ui/lib/utils";

import { EarlyPicture } from "@/components/site/early-picture";
import { siteArt } from "@/lib/platform";

import { BannerArt } from "./art";
import { flairSlug, ownerAttr, wornId, wornTheme } from "./flair-model";
import { ProfileEffect } from "./profile-effect";
import { ThemeBannerMotion } from "./theme-scene";

/**
 * The banner when a player has no profile background: the bar of the Titan
 * headquarters cafeteria, titan.tf's own scene in full colour (noted in
 * apps/web/ART-CREDITS.md), never an empty box.
 */
export const DEFAULT_BANNER = "/art/banners/titan-hq.webp";

/**
 * The banner strip of a profile header. Without flair it is the Titan+
 * profile background, else the headquarters scene above. An equipped
 * banner is drawn as a layer over that background (so it wins), and an
 * equipped effect plays over both. The background stays underneath, so it
 * comes back when "Show other players' flair" hides the banner; under a
 * theme's banner, a solid picture, it is only loaded then. The banner of
 * a profile theme moves while its theme is worn too, unless the player put an
 * effect on top of it. `effectOver` leaves the effect out: the player card
 * plays it over the whole card (player-card.tsx).
 */
export function ProfileBanner({
	background,
	className,
	effectOver = false,
	flair,
	preload = false,
	steamId,
}: {
	background?: string | null;
	className?: string;
	effectOver?: boolean;
	flair?: FlairLoadout | null;
	/**
	 * The banner is the page's LCP (a profile's header). A CSS background is
	 * invisible to the preload scanner: announce it so it loads with the HTML.
	 */
	preload?: boolean;
	steamId?: string | null;
}) {
	const banner = wornId(flair, "banner");
	const effect = wornId(flair, "effect");
	const theme = wornTheme(flair);
	const moving =
		theme &&
		banner === themePieceId(theme, "banner") &&
		themeHides(flair, "effect")
			? theme
			: undefined;
	const src = siteArt(background || DEFAULT_BANNER);
	// The banner of a theme covers the background, so that one comes first: by
	// night, as the site is unless the viewer chose the light look (#1459).
	const cover = banner ? themeOfSetItem(banner) : undefined;
	const first = cover
		? siteArt(`/themes/${flairSlug(cover.id)}/banner-night.webp`)
		: src;
	const picture = { backgroundImage: `url(${JSON.stringify(src)})` };
	return (
		<div
			className={cn(
				"relative h-40 overflow-hidden bg-center bg-cover bg-muted md:h-56",
				className
			)}
			data-flair-context={banner || effect ? "profile" : undefined}
			data-flair-owner={banner || effect ? ownerAttr(steamId) : undefined}
			data-slot="profile-banner"
			style={cover ? undefined : picture}
		>
			{cover ? (
				<span
					aria-hidden="true"
					className="absolute inset-0 hidden bg-center bg-cover"
					data-flair-under=""
					style={picture}
				/>
			) : null}
			{preload ? <EarlyPicture src={first} /> : null}
			{banner ? <BannerArt id={banner} /> : null}
			{moving ? <ThemeBannerMotion theme={moving} /> : null}
			{effect && !effectOver ? <ProfileEffect id={effect} /> : null}
		</div>
	);
}
