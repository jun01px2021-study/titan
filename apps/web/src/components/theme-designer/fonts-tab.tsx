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
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";

import { FontSheet } from "@/components/flair/font-sheet";

import { fontOf, groupOf, putFont, weightsOf, withFont } from "./font-model";
import { PickTile } from "./pick-tile";
import type { PreviewPlayer } from "./preview-profile";
import { SliderRow } from "./slider-row";
import type { Designer, Working } from "./use-designer";

const PARTS: readonly { id: ThemeFontPart; name: string }[] = [
	{ id: "head", name: "Name and headings" },
	{ id: "text", name: "Text" },
];
const SAMPLE = "Aa Bb 123";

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
}: {
	font: ThemeFont;
	onFont: (font: ThemeFont) => void;
	part: ThemeFontPart;
}) {
	const { size, spacing } = THEME_FONT_LIMITS[part];
	const weights = weightsOf(font.id);
	const [lightest = 400, second = 400] = weights;
	return (
		<div className="space-y-3">
			<SliderRow
				label="Size"
				max={size[1]}
				min={size[0]}
				onValue={(next) => onFont({ ...font, size: next })}
				shown={`${font.size}%`}
				step={5}
				value={font.size}
			/>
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

/** The fonts of the name and headings, and of the text (#1835). */
export function FontsTab({
	designer,
	player,
	working,
}: {
	designer: Designer;
	player: PreviewPlayer;
	working: Working;
}) {
	const [part, setPart] = useState<ThemeFontPart>("head");
	const font = fontOf(working.look, part);
	/** The group on show per part, until then the one of its font. */
	const [groups, setGroups] = useState<
		Partial<Record<ThemeFontPart, ThemeFontGroup>>
	>({});
	const group = groups[part] ?? groupOf(font.id);
	const put = (next: ThemeFont) =>
		designer.setLook((old) => putFont(old, part, next));
	const words = part === "head" ? player.name : SAMPLE;
	const fonts = [
		{ id: SITE_FONT, name: "Titan" },
		...THEME_FONTS.filter((item) => item.group === group),
	];

	return (
		<div className="space-y-4">
			<ToggleGroup
				aria-label="What the font is for"
				className="w-full"
				onValueChange={([next]) => {
					const found = PARTS.find(({ id }) => id === next);
					if (found) {
						setPart(found.id);
					}
				}}
				spacing={1}
				value={[part]}
			>
				{PARTS.map(({ id, name }) => (
					<ToggleGroupItem
						className="h-11 min-w-0 flex-1 px-1 lg:h-9"
						key={id}
						value={id}
					>
						{name}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<ToggleGroup
				aria-label="Kind of font"
				className="w-full flex-wrap"
				onValueChange={([next]) => {
					const found = THEME_FONT_GROUPS.find(({ id }) => id === next);
					if (found) {
						setGroups((old) => ({ ...old, [part]: found.id }));
					}
				}}
				spacing={1}
				value={[group]}
			>
				{THEME_FONT_GROUPS.map(({ id, name }) => (
					<ToggleGroupItem
						className="h-11 px-2.5 text-xs lg:h-8"
						key={id}
						value={id}
					>
						{name}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<div className="grid grid-cols-2 gap-3">
				{fonts.map(({ id, name }) => (
					<FontTile
						id={id}
						key={id}
						name={name}
						onPick={() => put(withFont(font, part, id))}
						part={part}
						selected={font.id === id}
						words={words}
					/>
				))}
			</div>
			<Sliders font={font} onFont={put} part={part} />
		</div>
	);
}
