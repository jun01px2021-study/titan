"use client";

import { PAINT_CANS } from "@hype/contracts/item-paint";
import {
	blendTitleGradient,
	formatTitleGradient,
	mixTitleColours,
	parseTitleGradient,
	TITLE_GRADIENT_MAX_PERIOD,
	TITLE_GRADIENT_MAX_STOPS,
	TITLE_GRADIENT_MIN_PERIOD,
	TITLE_GRADIENT_MIN_STOPS,
	type TitleGradientMode,
	titleGradient,
} from "@hype/contracts/title-gradient";
import { Button } from "@hype/ui/components/button";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { Slider } from "@hype/ui/components/slider";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { MinusIcon, PlusIcon, SparklesIcon } from "lucide-react";

import { specSolid } from "./paint-look";

type Look = "solid" | TitleGradientMode;

const LOOKS: readonly { label: string; look: Look }[] = [
	{ label: "One colour", look: "solid" },
	{ label: "Flowing", look: "sweep" },
	{ label: "Pulsing", look: "pulse" },
];

const ON =
	"bg-tint aria-pressed:bg-brand aria-pressed:text-brand-foreground aria-pressed:hover:bg-brand";

/** TF2's and titan's one colour paints, as the colour picker's swatches. */
const SOLID_SWATCHES = PAINT_CANS.flatMap((can) => {
	const hex = specSolid(can.spec);
	return hex ? [{ hex, name: can.name }] : [];
});

const isLook = (value: unknown): value is Look =>
	value === "solid" || value === "sweep" || value === "pulse";

/**
 * The Custom Paint Can's colour (#1357): one colour (TF2's paints one tap
 * away), or a gradient that flows or pulses, with 2 to 8 colours and its
 * speed, the same choices a title's colour has (#1343). Writes a paint spec:
 * "RRGGBB" or "sweep 7 RRGGBB RRGGBB...".
 */
export function CustomPaintEditor({
	value,
	onChange,
}: {
	value: string;
	onChange: (spec: string) => void;
}) {
	const gradient = parseTitleGradient(value);
	const solid = specSolid(value)?.slice(1) ?? gradient?.stops[0] ?? "4FE3D0";
	const look: Look = gradient ? gradient.mode : "solid";

	function write(
		mode: TitleGradientMode,
		stops: readonly string[],
		period?: number
	) {
		const next = titleGradient(mode, stops, period ?? gradient?.period);
		if (next) {
			onChange(formatTitleGradient(next));
		}
	}

	const pickLook = (next: Look) => {
		if (next === look) {
			return;
		}
		if (next === "solid") {
			onChange(solid);
			return;
		}
		// From one colour: that colour and a lighter shade of it to start.
		const start = gradient
			? [...gradient.stops]
			: [solid, mixTitleColours(solid, "FFFFFF", 0.6)];
		write(next, start);
	};

	return (
		<div className="grid gap-3">
			<ToggleGroup
				aria-label="Paint style"
				className="w-full"
				onValueChange={(next) => {
					if (isLook(next[0])) {
						pickLook(next[0]);
					}
				}}
				size="sm"
				value={[look]}
			>
				{LOOKS.map((item) => (
					<ToggleGroupItem
						className={`${ON} flex-1`}
						key={item.look}
						value={item.look}
					>
						{item.label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{gradient ? (
				<div className="grid gap-3">
					<div className="flex flex-wrap items-center gap-2">
						{gradient.stops.map((stop, index) => (
							<ColorPicker
								className="size-9"
								// biome-ignore lint/suspicious/noArrayIndexKey: stops are positional
								key={index}
								label={`Colour ${index + 1}`}
								onValueChange={(hex) =>
									write(
										gradient.mode,
										gradient.stops.map((s, i) =>
											i === index ? hex.slice(1).toUpperCase() : s
										)
									)
								}
								swatches={SOLID_SWATCHES}
								value={`#${stop}`}
							/>
						))}
						{gradient.stops.length < TITLE_GRADIENT_MAX_STOPS ? (
							<Button
								aria-label="Add a colour"
								onClick={() =>
									write(gradient.mode, [
										...gradient.stops,
										mixTitleColours(
											gradient.stops.at(-1) ?? solid,
											gradient.stops[0] ?? solid,
											0.5
										),
									])
								}
								size="icon-sm"
								type="button"
								variant="outline"
							>
								<PlusIcon />
							</Button>
						) : null}
						{gradient.stops.length > TITLE_GRADIENT_MIN_STOPS ? (
							<Button
								aria-label="Remove the last colour"
								onClick={() =>
									write(gradient.mode, gradient.stops.slice(0, -1))
								}
								size="icon-sm"
								type="button"
								variant="ghost"
							>
								<MinusIcon />
							</Button>
						) : null}
						<Button
							className="ml-auto"
							onClick={() =>
								write(
									gradient.mode,
									blendTitleGradient(gradient.stops, TITLE_GRADIENT_MAX_STOPS)
								)
							}
							size="sm"
							type="button"
							variant="ghost"
						>
							<SparklesIcon />
							Smooth it out
						</Button>
					</div>
					<div className="grid gap-1.5">
						<div className="flex items-center justify-between text-muted-foreground text-xs">
							<span>{gradient.mode === "pulse" ? "Pulse" : "Flow"} speed</span>
							<span className="font-mono tabular-nums">
								{gradient.period}s a loop
							</span>
						</div>
						<Slider
							max={TITLE_GRADIENT_MAX_PERIOD}
							min={TITLE_GRADIENT_MIN_PERIOD}
							onValueChange={(next) => {
								const period = Array.isArray(next) ? next[0] : next;
								if (typeof period === "number") {
									write(gradient.mode, gradient.stops, period);
								}
							}}
							step={0.5}
							thumbLabel="Seconds a loop"
							value={[gradient.period]}
						/>
					</div>
				</div>
			) : (
				<div className="flex items-center gap-3">
					<ColorPicker
						className="size-10"
						label="Paint colour"
						onValueChange={(hex) => onChange(hex.slice(1).toUpperCase())}
						swatches={SOLID_SWATCHES}
						value={`#${solid}`}
					/>
					<p className="text-muted-foreground text-xs">
						Any colour, or one of TF2's paints from the swatches.
					</p>
				</div>
			)}
		</div>
	);
}
