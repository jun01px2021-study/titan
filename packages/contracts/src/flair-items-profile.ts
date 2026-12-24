// Flair items worn on the profile and name: nameplates, effects, banners,
// name styles and the legacy medals, in catalogue order. Art is drawn by the
// web app.
import { type FlairItem, flairItem } from "./flair-item";
import {
	LEGACY_BADGE_TITAN1,
	LEGACY_BADGE_TITAN2,
	LEGACY_BADGE_TITAN3,
} from "./flair-legacy";
import {
	LEGEND_BANNER_IDS,
	LEGEND_CREST_BANNER_ID,
	LEGENDS_HUNT_EVENT,
} from "./flair-legends";

const LEGEND_NUMERAL = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;

/** The legend banners: earned in Defeat the 7 Legends only, shown to owners only. */
const LEGEND_BANNERS: readonly FlairItem[] = [
	...LEGEND_BANNER_IDS.map((id, i) =>
		flairItem(
			"banner",
			id,
			`Legend ${LEGEND_NUMERAL[i]}`,
			`For landing a hit on Legend ${LEGEND_NUMERAL[i]} before it fell.`,
			{ event: LEGENDS_HUNT_EVENT, quality: "Rare" }
		)
	),
	flairItem(
		"banner",
		LEGEND_CREST_BANNER_ID,
		"Return of the Legends",
		"The crest, for helping beat all seven legends.",
		{ event: LEGENDS_HUNT_EVENT, quality: "Legendary" }
	),
];

export const PROFILE_FLAIR: readonly FlairItem[] = [
	// Nameplates: a strip behind the name in lists.
	flairItem("nameplate", "plate-slate", "Slate"),
	flairItem("nameplate", "plate-dusk", "Dusk"),
	flairItem("nameplate", "plate-mint", "Mint"),
	flairItem("nameplate", "plate-grid", "Grid"),
	flairItem("nameplate", "plate-scan", "Scanline", null, { animated: true }),
	flairItem("nameplate", "plate-spectrum", "Spectrum", null, {
		animated: true,
		quality: "Rare",
	}),

	// Profile effects: an animated overlay on the profile header.
	flairItem("effect", "effect-sparkle", "Sparkles", null, { animated: true }),
	flairItem("effect", "effect-snow", "Snowfall", null, { animated: true }),
	flairItem("effect", "effect-embers", "Rising embers", null, {
		animated: true,
	}),
	flairItem("effect", "effect-aurora", "Aurora", null, {
		animated: true,
		quality: "Rare",
	}),
	// More effects in the spirit of the game's unusual effects, our own
	// drawings and names (web flair-effects.css).
	flairItem("effect", "effect-confetti", "Confetti", null, { animated: true }),
	flairItem("effect", "effect-fireflies", "Fireflies", null, {
		animated: true,
	}),
	flairItem("effect", "effect-hearts", "Hearts", null, { animated: true }),
	flairItem("effect", "effect-bubbles", "Bubbles", null, { animated: true }),
	flairItem("effect", "effect-shooting-stars", "Shooting stars", null, {
		animated: true,
		quality: "Uncommon",
	}),
	flairItem("effect", "effect-storm", "Storm", null, {
		animated: true,
		quality: "Rare",
	}),

	// Banners: presets for the profile header (no uploads).
	flairItem("banner", "banner-dusk", "Dusk"),
	flairItem("banner", "banner-sea", "Deep sea"),
	flairItem("banner", "banner-sunset", "Sunset"),
	flairItem("banner", "banner-dots", "Dots"),
	flairItem("banner", "banner-stripes", "Stripes"),
	flairItem("banner", "banner-searchlights", "Searchlights", null, {
		animated: true,
		quality: "Uncommon",
	}),
	flairItem("banner", "banner-spectrum", "Spectrum", null, {
		animated: true,
		quality: "Rare",
	}),
	...LEGEND_BANNERS,

	// Name styles: how the display name is drawn.
	flairItem("nameStyle", "name-sunrise", "Sunrise"),
	flairItem("nameStyle", "name-glow", "Soft glow"),
	flairItem("nameStyle", "name-display", "Display"),
	flairItem("nameStyle", "name-mono", "Mono"),
	flairItem("nameStyle", "name-shine", "Shine", null, {
		animated: true,
		quality: "Uncommon",
	}),
	flairItem("nameStyle", "name-spectrum", "Spectrum", null, {
		animated: true,
		quality: "Rare",
	}),

	// Medals: legacy medals worn next to the name (./flair-legacy). Never
	// sold: the server reads who holds one from the Titan 2 roster, or from the
	// Titan 3 number.
	flairItem(
		"badge",
		LEGACY_BADGE_TITAN1,
		"Titan 1 medal",
		"Weathered bronze on a red ribbon, for players who came to Titan 2 from the very first Titan, before it kept join dates.",
		{ animated: true, quality: "Titanium" }
	),
	flairItem(
		"badge",
		LEGACY_BADGE_TITAN2,
		"Titan 2 Legacy",
		"Gold on a blue ribbon with the year you joined Titan 2 on its clasp.",
		{ animated: true, quality: "Legendary" }
	),
	flairItem(
		"badge",
		LEGACY_BADGE_TITAN3,
		"Titan 3 medal",
		"Platinum and violet on a ribbon with three stripes, for every player of Titan 3.",
		{ animated: true, quality: "Uncommon" }
	),
];
