// The stat icon set (#1204): one solid, single-colour silhouette per stat.
// TF2's own HUD silhouettes where the game has one (class emblems, menu
// glyphs, kill icons), drawn through a CSS mask so they
// take the icon colour; hand-drawn 24px shapes in the same solid style for
// everything the game has no icon for. No stroked line icons: every glyph is
// a filled shape, so the set reads as one.
import type { ReactNode } from "react";

import { siteArt } from "@/lib/platform";

/** A TF2 picture, used only for its shape (its alpha is the mask). */
const TF2 = {
	achievements: "/hud/tf2/glyph/achievements.webp",
	chat: "/hud/tf2/glyph/chat.webp",
	commentary: "/hud/tf2/glyph/commentary.webp",
	demoman: "/hud/tf2/leaderboard/demoman.webp",
	engineer: "/hud/tf2/leaderboard/engineer.webp",
	forums: "/hud/tf2/glyph/forums.webp",
	headshot: "/hud/tf2/kills/headshot.webp",
	heavy: "/hud/tf2/leaderboard/heavy.webp",
	items: "/hud/tf2/glyph/items.webp",
	medic: "/hud/tf2/leaderboard/medic.webp",
	multiplayer: "/hud/tf2/glyph/multiplayer.webp",
	pyro: "/hud/tf2/leaderboard/pyro.webp",
	scout: "/hud/tf2/leaderboard/scout.webp",
	skull: "/hud/tf2/building-kills.webp",
	sniper: "/hud/tf2/leaderboard/sniper.webp",
	soldier: "/hud/tf2/leaderboard/soldier.webp",
	spy: "/hud/tf2/leaderboard/spy.webp",
} as const;

const E = "evenodd" as const;

/** Hand-drawn shapes on a 24 grid; holes are even-odd cut-outs. */
const DRAWN = {
	bell: (
		<>
			<path d="M12 2a1.5 1.5 0 0 1 1.5 1.5v.7A6 6 0 0 1 18 10v4l2 3v1H4v-1l2-3v-4a6 6 0 0 1 4.5-5.8v-.7A1.5 1.5 0 0 1 12 2Z" />
			<path d="M9.5 19.5h5a2.5 2.5 0 0 1-5 0Z" />
		</>
	),
	bolt: <path d="M13.5 2 4 14h7l-1.5 8L20 10h-7Z" />,
	calendar: (
		<>
			<path
				d="M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 4h16v1.6H4ZM12 11.6l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4Z"
				fillRule={E}
			/>
			<path d="M7 2.5h2.2v4H7Zm7.8 0H17v4h-2.2Z" />
		</>
	),
	cards: (
		<>
			<path d="M3.3 7.4 8.8 5.9v15.9l-1.5.4Z" />
			<path
				d="M11.5 3h7.5a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-7.5A1.5 1.5 0 0 1 10 18.5v-14A1.5 1.5 0 0 1 11.5 3Zm3.75 4.5 2.2 4-2.2 4-2.2-4Z"
				fillRule={E}
			/>
		</>
	),
	chevrons: (
		<path d="M4 8.2 12 3l8 5.2v3.2L12 6.2l-8 5.2Zm0 5.4 8-5.2 8 5.2v3.2l-8-5.2-8 5.2Zm0 5.4 8-5.2 8 5.2V22l-8-5.2L4 22Z" />
	),
	clipboard: (
		<path
			d="M9 2.5h6V4h3a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 18 22H6a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 6 4h3Zm-.9 11.7 1.5-1.5 1.9 1.9 4.4-4.4 1.5 1.5-5.9 5.9Z"
			fillRule={E}
		/>
	),
	clock: (
		<path
			d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19ZM10.9 6.5h2.2v5l3.4 2.4-1.2 1.8-4.4-3.1Z"
			fillRule={E}
		/>
	),
	coin: (
		<path
			d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19ZM7.5 7.5h9v2.7h-3.1V17h-2.8v-6.8H7.5Z"
			fillRule={E}
		/>
	),
	coinflip: (
		<>
			<path
				d="M12 2.5c3 0 5.5 4.3 5.5 9.5S15 21.5 12 21.5 6.5 17.2 6.5 12 9 2.5 12 2.5Zm0 4c-1.2 0-2.2 2.5-2.2 5.5s1 5.5 2.2 5.5 2.2-2.5 2.2-5.5-1-5.5-2.2-5.5Z"
				fillRule={E}
			/>
			<path d="M2 9.5h3V12H2Zm17 2.5h3v2.5h-3Z" />
		</>
	),
	crown: (
		<>
			<path d="m2.5 7 5 4.2L12 3.5l4.5 7.7 5-4.2-2 11H4.5Z" />
			<path d="M4.5 19.5h15V22h-15Z" />
		</>
	),
	gauge: (
		<>
			<path
				d="M2 18a10 10 0 0 1 20 0Zm4.5 0a5.5 5.5 0 0 1 11 0Z"
				fillRule={E}
			/>
			<path d="m10.6 16.6 6.6-7.4 1.3 1.1-5.5 8.2Z" />
			<circle cx="12" cy="18" r="2.4" />
		</>
	),
	gem: (
		<path
			d="M7 3.5h10l4.5 5.5L12 21 2.5 9Zm-.8 5.6h11.6l-1.9-2.6H8.1ZM9 11l3 6 3-6Z"
			fillRule={E}
		/>
	),
	globe: (
		<path
			d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm-1 2.3A7.3 7.3 0 0 0 4.7 11H8c.1-2.4.9-4.6 3-6.2Zm2 0c2.1 1.6 2.9 3.8 3 6.2h3.3A7.3 7.3 0 0 0 13 4.8ZM10.2 11h3.6c-.1-1.9-.6-3.5-1.8-4.8-1.2 1.3-1.7 2.9-1.8 4.8Zm-5.5 2A7.3 7.3 0 0 0 11 19.2c-2.1-1.6-2.9-3.8-3-6.2Zm5.5 0c.1 1.9.6 3.5 1.8 4.8 1.2-1.3 1.7-2.9 1.8-4.8Zm5.8 0c-.1 2.4-.9 4.6-3 6.2a7.3 7.3 0 0 0 6.3-6.2Z"
			fillRule={E}
		/>
	),
	heart: (
		<path d="M12 21.3 10.6 20C5.4 15.3 2 12.2 2 8.4 2 5.3 4.4 3 7.4 3c1.7 0 3.4.8 4.6 2.1C13.2 3.8 14.9 3 16.6 3 19.6 3 22 5.3 22 8.4c0 3.8-3.4 6.9-8.6 11.6Z" />
	),
	medal: (
		<>
			<path d="M6.5 2h4l2.6 6.5h-4Zm11 0h-4l-2.6 6.5h4Z" />
			<path
				d="M12 8.5a6.75 6.75 0 1 1 0 13.5 6.75 6.75 0 0 1 0-13.5Zm0 2.4.9 2.4h2.5l-2 1.6.7 2.5-2.1-1.4-2.1 1.4.7-2.5-2-1.6h2.5Z"
				fillRule={E}
			/>
		</>
	),
	moneybag: (
		<>
			<path d="M8.5 2.5h7l-2 3.5h-3Z" />
			<path
				d="M10 7h4c3.6 2 6.5 5.6 6.5 9.2 0 3.3-2.2 5.3-5.5 5.3H9c-3.3 0-5.5-2-5.5-5.3C3.5 12.6 6.4 9 10 7Zm-.6 5.2v1.9h3.5l-2.6 5.4h2.2l2.8-5.8v-1.5Z"
				fillRule={E}
			/>
		</>
	),
	pennant: (
		<>
			<path d="M4.5 2h2.2v20H4.5Z" />
			<path d="M7.5 3H20l-3.5 4.75L20 12.5H7.5Z" />
		</>
	),
	pin: (
		<path
			d="M12 2a7.5 7.5 0 0 1 7.5 7.5c0 5.3-7.5 12.5-7.5 12.5S4.5 14.8 4.5 9.5A7.5 7.5 0 0 1 12 2Zm0 4.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z"
			fillRule={E}
		/>
	),
	robot: (
		<>
			<circle cx="12" cy="2.8" r="1.8" />
			<path d="M11 3.5h2V6h-2Zm-10 6.5h1.6v5.5H1Zm20.4 0H23v5.5h-1.6Z" />
			<path
				d="M5.5 6h13a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-8A2.5 2.5 0 0 1 5.5 6Zm2 3.5v3.2h3.2V9.5Zm5.8 0v3.2h3.2V9.5ZM8 14.6v1.6h8v-1.6Z"
				fillRule={E}
			/>
			<path d="M7 19.5h10V22H7Z" />
		</>
	),
	safe: (
		<>
			<path
				d="M4 3h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm7 3.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm6.2 1v7h1.6v-7Z"
				fillRule={E}
			/>
			<circle cx="11" cy="11" r="1.6" />
			<path d="M5 19h3.5v2.5H5Zm10.5 0H19v2.5h-3.5Z" />
		</>
	),
	server: (
		<path
			d="M4 3h16a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 3v2.2h2.2V6Zm4.5.4v1.4h7V6.4ZM4 12.8h16a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6.2a1 1 0 0 1 1-1Zm2 3v2.2h2.2v-2.2Zm4.5.4v1.4h7v-1.4Z"
			fillRule={E}
		/>
	),
	smile: (
		<path
			d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19ZM8.2 8.4v3h2.2v-3Zm5.4 0v3h2.2v-3ZM7.3 13.6a4.7 4.7 0 0 0 9.4 0Z"
			fillRule={E}
		/>
	),
	sun: (
		<>
			<circle cx="12" cy="12" r="4.8" />
			<path d="M10.9 1h2.2v4h-2.2Zm0 18h2.2v4h-2.2ZM1 10.9h4v2.2H1Zm18 0h4v2.2h-4ZM4.1 5.6l1.5-1.5 2.8 2.8-1.5 1.5Zm12.7 12.7 1.5-1.5 2.8 2.8-1.5 1.5ZM18.4 4.1l1.5 1.5-2.8 2.8-1.5-1.5ZM5.6 16.8l1.5 1.5-2.8 2.8-1.5-1.5Z" />
		</>
	),
	tank: (
		<>
			<path d="M7.5 7h7.5l1.2 3.6H6.3Z" />
			<path d="M15.5 7.6H23v1.8h-7.5Z" />
			<path d="M3.5 11.6h17l1.5 3.2H2Z" />
			<path
				d="M3.6 15.8h16.8a2.6 2.6 0 0 1 0 5.2H3.6a2.6 2.6 0 0 1 0-5.2Zm.5 1.3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5.3 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5.2 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5.3 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"
				fillRule={E}
			/>
		</>
	),
	ticket: (
		<path
			d="M2.5 6h19v4a2 2 0 0 0 0 4v4h-19v-4a2 2 0 0 0 0-4Zm12 1.5v2.2h1.6V7.5Zm0 3.4v2.2h1.6v-2.2Zm0 3.4v2.2h1.6v-2.2Z"
			fillRule={E}
		/>
	),
	tombstone: (
		<>
			<path
				d="M6 20V10a6 6 0 0 1 12 0v10Zm5-12.5V10H8.6v2H11v5h2v-5h2.4v-2H13V7.5Z"
				fillRule={E}
			/>
			<path d="M3.5 19.5h17V22h-17Z" />
		</>
	),
	trophy: (
		<>
			<path d="M7 2.5h10V8a5 5 0 0 1-10 0Z" />
			<path d="M3.5 4h3.3v2.2H5.7v.6c0 .9.5 1.6 1.4 2l-.8 2A4.2 4.2 0 0 1 3.5 7Zm17 0h-3.3v2.2h1.1v.6c0 .9-.5 1.6-1.4 2l.8 2A4.2 4.2 0 0 0 20.5 7Z" />
			<path d="M10.8 12.5h2.4V17h-2.4ZM7 18h10v3.5H7Z" />
		</>
	),
} satisfies Record<string, ReactNode>;

export type StatGlyphName = keyof typeof TF2 | keyof typeof DRAWN;

export const STAT_GLYPH_NAMES = [
	...Object.keys(TF2),
	...Object.keys(DRAWN),
] as StatGlyphName[];

/** One glyph in the current text colour; size it with `className`. */
export function StatGlyph({
	className = "size-4",
	name,
}: {
	className?: string;
	name: StatGlyphName;
}) {
	if (name in TF2) {
		const url = `url(${siteArt(TF2[name as keyof typeof TF2])})`;
		return (
			<span
				aria-hidden="true"
				className={`inline-block shrink-0 bg-current ${className}`}
				style={{
					maskImage: url,
					maskPosition: "center",
					maskRepeat: "no-repeat",
					maskSize: "contain",
					WebkitMaskImage: url,
					WebkitMaskPosition: "center",
					WebkitMaskRepeat: "no-repeat",
					WebkitMaskSize: "contain",
				}}
			/>
		);
	}
	return (
		<svg
			aria-hidden="true"
			className={`shrink-0 ${className}`}
			fill="currentColor"
			viewBox="0 0 24 24"
		>
			{DRAWN[name as keyof typeof DRAWN]}
		</svg>
	);
}
