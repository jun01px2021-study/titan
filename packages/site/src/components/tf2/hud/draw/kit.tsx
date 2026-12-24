// The small pieces the board draws TF2's panels with: text in a scheme font
// (with the theme's role font swapped in), plates, bars, class emblems and
// the health cross. Every length is in TF2's units (units()), so a drawing scales
// with the board the way the HUD scales with the screen.

import type { SchemeFontDefaults } from "@hype/tf-hud/server";
import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

import { ClassIcon } from "@/components/core/class-icon";
import {
	faceFont,
	type PanelFont,
	textStyle,
	units,
} from "@/lib/tf2/hud/paint";

import type { DrawContext } from "./context";
import { Picture } from "./pictures";

/** Scheme faces the drawings use where a panel names none in TF2's files. */
export const FACES = {
	/** HudFontMediumSmall: the round timers. */
	clock: { family: "TF2", tall: 18, weight: 500 },
	/** DefaultVerySmall at 1080 lines: the heads over the scoreboard's columns. */
	columnHead: { family: "Verdana", tall: 6.2, weight: 400 },
	/** HudFontSmallest: small labels. */
	label: { family: "TF2 Secondary", tall: 11, weight: 500 },
	/** HudFontSmall: names and headings. */
	name: { family: "TF2 Secondary", tall: 14, weight: 500 },
	/** HudFontMedium: big numbers. */
	number: { family: "TF2", tall: 24, weight: 500 },
	/** Default: Verdana bold, the kill feed and small print. */
	small: { family: "Verdana", tall: 8.9, weight: 900 },
	/** HudFontSmallBold: short numbers. */
	smallNumber: { family: "TF2 Build", tall: 14, weight: 500 },
	/** SpectatorVerySmall: the number in a small health cross. */
	tiny: { family: "Verdana", tall: 7, weight: 400 },
} as const satisfies Record<string, SchemeFontDefaults>;

/** Text in a font as the board draws it. */
export function Words({
	children,
	className,
	colour,
	font,
	style,
}: {
	children: ReactNode;
	className?: string;
	colour?: string;
	font: PanelFont;
	style?: CSSProperties;
}) {
	return (
		<span
			className={cn("hb-words", className)}
			style={{ ...textStyle(font, colour), ...style }}
		>
			{children}
		</span>
	);
}

/** Text in one of TF2's scheme faces, with the theme's role font swapped in. */
export function FaceWords({
	children,
	className,
	colour,
	ctx,
	face,
	style,
}: {
	children: ReactNode;
	className?: string;
	colour?: string;
	ctx: DrawContext;
	face: SchemeFontDefaults;
	style?: CSSProperties;
}) {
	return (
		<Words
			className={className}
			colour={colour}
			font={faceFont(face, ctx.layout)}
			style={style}
		>
			{children}
		</Words>
	);
}

export type Tone = "dark" | "deep" | "tan" | "blu" | "red";

/** A rounded panel background in one of TF2's HUD tones. */
export function Plate({
	children,
	className,
	style,
	tone = "dark",
}: {
	children?: ReactNode;
	className?: string;
	style?: CSSProperties;
	tone?: Tone;
}) {
	return (
		<span
			className={cn("hb-plate", `hb-plate--${tone}`, className)}
			style={style}
		>
			{children}
		</span>
	);
}

/** A progress bar filled from the left, in the colour given. */
export function Bar({ colour, fill }: { colour?: string; fill: number }) {
	const style = {
		"--fill": `${Math.round(fill * 100)}%`,
		...(colour ? { color: colour } : {}),
	} as CSSProperties;
	return <i className="hb-bar" style={style} />;
}

/** TF2's class icon; "random" is TF2's question mark coin. */
export function Coin({ cls }: { cls: TfClass | "random" }) {
	if (cls === "random") {
		return <i className="hb-coin hb-coin--random">?</i>;
	}
	return (
		<span className="hb-coin">
			<ClassIcon className="size-full dark:drop-shadow-none" tfClass={cls} />
		</span>
	);
}

/** The health cross with a number on it, as target IDs and the freeze panel show it. */
export function HealthCross({
	ctx,
	value,
}: {
	ctx: DrawContext;
	value: number;
}) {
	return (
		<span className="hb-cross">
			<Picture name="health-bg" />
			<Picture name="health-color" style={{ inset: "4%" }} />
			<FaceWords ctx={ctx} face={FACES.tiny}>
				{value}
			</FaceWords>
		</span>
	);
}

/** A box placed inside a panel, in TF2's units. */
export function at(
	left: number,
	top: number,
	wide?: number,
	tall?: number
): CSSProperties {
	return {
		left: units(left),
		position: "absolute",
		top: units(top),
		...(wide === undefined ? {} : { width: units(wide) }),
		...(tall === undefined ? {} : { height: units(tall) }),
	};
}
