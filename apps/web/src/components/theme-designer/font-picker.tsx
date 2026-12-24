"use client";

import {
	THEME_FONT_GROUPS,
	THEME_FONTS,
	type ThemeFontGroup,
} from "@hype/contracts/theme-fonts";
import {
	SITE_FONT,
	THEME_FONT_LIMITS,
	type ThemeFont,
	type ThemeFontPart,
	themeFontFamily,
	themeFontHref,
} from "@hype/contracts/theme-lettering";
import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";

import { FontSheet } from "@/components/flair/font-sheet";

import { groupOf, weightsOf, withFont } from "./font-model";
import { GroupToggle } from "./group-toggle";
import { PickTile } from "./pick-tile";
import { SliderRow } from "./slider-row";

/** One font, shown with the words it will be used for. */
function FontTile({
	id,
	name,
	onPick,
	part,
	selected,
	words,
}: {
	id: string;
	name: string;
	onPick: () => void;
	part: ThemeFontPart;
	selected: boolean;
	words: string;
}) {
	const own = id !== SITE_FONT;
	return (
		<PickTile
			className="flex aspect-[5/2] items-center justify-center px-2"
			label={name}
			onPick={onPick}
			selected={selected}
		>
			{own ? <FontSheet href={themeFontHref(id)} /> : null}
			<span
				className={cn(
					"truncate py-1 text-xl",
					part === "head" && !own && "font-bold"
				)}
				style={
					own
						? { fontFamily: `"${themeFontFamily(id)}", var(--font-hanken)` }
						: undefined
				}
			>
				{words}
			</span>
		</PickTile>
	);
}

/** Size, weight and space between letters. */
function Sliders({
	font,
	onFont,
	part,
	sizes,
}: {
	font: ThemeFont;
	onFont: (font: ThemeFont) => void;
	part: ThemeFontPart;
	sizes: boolean;
}) {
	const { size, spacing } = THEME_FONT_LIMITS[part];
	const weights = weightsOf(font.id);
	const [lightest = 400, second = 400] = weights;
	return (
		<div className="space-y-3">
			{sizes ? (
				<SliderRow
					label="Size"
					max={size[1]}
					min={size[0]}
					onValue={(next) => onFont({ ...font, size: next })}
					shown={`${font.size}%`}
					step={5}
					value={font.size}
				/>
			) : null}
			{weights.length > 1 ? (
				<SliderRow
					label="Weight"
					max={weights.at(-1) ?? lightest}
					min={lightest}
					onValue={(next) => onFont({ ...font, weight: next })}
					shown={String(font.weight)}
					step={second - lightest}
					value={font.weight}
				/>
			) : null}
			<SliderRow
				label="Letter spacing"
				max={spacing[1]}
				min={spacing[0]}
				onValue={(next) => onFont({ ...font, spacing: next })}
				shown={`${font.spacing}%`}
				value={font.spacing}
			/>
		</div>
	);
}

/** Picks one of the shared fonts and sets it: for a theme and for one piece. */
export function FontPicker({
	font,
	onFont,
	part,
	sizes = true,
	words,
}: {
	font: ThemeFont;
	onFont: (font: ThemeFont) => void;
	/** Its limits: a name and headings can be bigger than text. */
	part: ThemeFontPart;
	/** False for a piece whose text has one size, such as a name style. */
	sizes?: boolean;
	/** What the tiles say. */
	words: string;
}) {
	const [group, setGroup] = useState<ThemeFontGroup>(() => groupOf(font.id));
	const fonts = [
		{ id: SITE_FONT, name: "Titan" },
		...THEME_FONTS.filter((item) => item.group === group),
	];
	return (
		<div className="space-y-4">
			<GroupToggle
				groups={THEME_FONT_GROUPS}
				label="Kind of font"
				onGroup={setGroup}
				value={group}
			/>
			<div className="grid grid-cols-2 gap-3">
				{fonts.map(({ id, name }) => (
					<FontTile
						id={id}
						key={id}
						name={name}
						onPick={() => onFont(withFont(font, part, id))}
						part={part}
						selected={font.id === id}
						words={words}
					/>
				))}
			</div>
			<Sliders font={font} onFont={onFont} part={part} sizes={sizes} />
		</div>
	);
}
