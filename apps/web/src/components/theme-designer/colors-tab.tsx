"use client";

import {
	THEME_PALETTE_KEYS,
	type ThemePalette,
	type ThemePaletteKey,
} from "@hype/contracts/theme-look";
import { readablePalette } from "@hype/contracts/theme-readable";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { Skeleton } from "@hype/ui/components/skeleton";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRightIcon } from "lucide-react";

import { correctedTo } from "./design-model";
import { setsOfScene } from "./designs-api";
import { PickTile } from "./pick-tile";
import { type NamedSet, scenePicture } from "./scene-colors";
import type { Designer, Working } from "./use-designer";

const LABELS: Readonly<Record<ThemePaletteKey, string>> = {
	button: "Buttons and links",
	card: "Cards",
	page: "Page",
	text: "Text",
};
const LOADING_SETS = [1, 2, 3, 4] as const;
const SETS_KEPT_MS = 60_000;

/** The color sets of the scene on the page. */
function useSceneSets({ look }: Working) {
	const { scene } = look;
	return useQuery({
		gcTime: SETS_KEPT_MS,
		placeholderData: keepPreviousData,
		queryFn: () => setsOfScene(scene, look),
		// A picture that is only moved keeps its colors.
		queryKey: ["theme-designer", "sets", scenePicture(scene) ?? scene],
		staleTime: Number.POSITIVE_INFINITY,
	});
}

const samePalette = (a: ThemePalette, b: ThemePalette) =>
	THEME_PALETTE_KEYS.every((key) => a[key] === b[key]);

function Chip({ color }: { color: string }) {
	return (
		<span
			aria-hidden="true"
			className="size-4 shrink-0 rounded-full ring-1 ring-border"
			style={{ backgroundColor: color }}
		/>
	);
}

/** What was picked, and what players see instead. */
function Correction({
	id,
	picked,
	shown,
}: {
	id: string;
	picked: string;
	shown: string;
}) {
	return (
		<span
			className="flex items-center gap-1.5 text-muted-foreground text-xs"
			id={id}
		>
			<Chip color={picked} />
			<ArrowRightIcon aria-hidden="true" className="size-3" />
			<Chip color={shown} />
			Shown a little {correctedTo(picked, shown)}
		</span>
	);
}

/** Four sets that suit the scene, then the four colors one by one. */
export function ColorsTab({
	dark,
	designer,
	working,
}: {
	dark: boolean;
	designer: Designer;
	working: Working;
}) {
	const time = dark ? "night" : "day";
	const { look } = working;
	const palette = look[time];
	const { fixed, palette: shown } = readablePalette(palette, time);
	const { data: sets } = useSceneSets(working);

	const putSet = ({ day, night }: NamedSet) =>
		designer.setLook((old) => ({ ...old, day, night }));
	const putColor = (key: ThemePaletteKey, hex: string) =>
		designer.setLook((old) => ({
			...old,
			[time]: { ...old[time], [key]: hex },
		}));
	const swatches = (key: ThemePaletteKey) =>
		(sets ?? []).map((set) => ({ hex: set[time][key], name: set.name }));

	return (
		<div className="space-y-5">
			<section className="space-y-2">
				<h2 className="font-medium text-sm">From your scene</h2>
				<div className="grid grid-cols-2 gap-3">
					{sets
						? sets.map((set) => (
								<PickTile
									className="flex aspect-[5/2]"
									key={set.name}
									label={set.name}
									onPick={() => putSet(set)}
									selected={
										samePalette(set.day, look.day) &&
										samePalette(set.night, look.night)
									}
								>
									{THEME_PALETTE_KEYS.map((key) => (
										<span
											className="flex-1"
											key={key}
											style={{ backgroundColor: set[time][key] }}
										/>
									))}
								</PickTile>
							))
						: LOADING_SETS.map((tile) => (
								<Skeleton className="aspect-[5/2] rounded-xl" key={tile} />
							))}
				</div>
			</section>
			<section className="space-y-1">
				<h2 className="font-medium text-sm">
					{dark ? "Colors in dark mode" : "Colors in light mode"}
				</h2>
				{THEME_PALETTE_KEYS.map((key) => {
					const id = `theme-color-${key}`;
					const corrected = fixed.includes(key);
					return (
						<label
							className="flex min-h-12 items-center justify-between gap-3 text-sm"
							htmlFor={id}
							key={key}
						>
							<span className="min-w-0 space-y-1">
								<span className="block">{LABELS[key]}</span>
								{corrected ? (
									<Correction
										id={`${id}-note`}
										picked={palette[key]}
										shown={shown[key]}
									/>
								) : null}
							</span>
							<ColorPicker
								describedBy={corrected ? `${id}-note` : undefined}
								id={id}
								label={LABELS[key]}
								onValueChange={(hex) => putColor(key, hex)}
								swatches={swatches(key)}
								value={palette[key]}
							/>
						</label>
					);
				})}
				<p className="pt-1 text-muted-foreground text-xs">
					Players always see a version they can read. Your own choice is kept.
				</p>
			</section>
		</div>
	);
}
