"use client";

import { Slider } from "@hype/ui/components/slider";

/** A slider with its name and its value above it. */
export function SliderRow({
	label,
	max,
	min,
	onValue,
	shown,
	step = 1,
	value,
}: {
	label: string;
	max: number;
	min: number;
	onValue: (value: number) => void;
	/** The value in words, "110%". */
	shown: string;
	step?: number;
	value: number;
}) {
	return (
		<div className="space-y-1">
			<p className="flex justify-between gap-3 text-sm">
				{label}
				<span className="text-muted-foreground tabular-nums">{shown}</span>
			</p>
			<Slider
				className="py-3"
				max={max}
				min={min}
				onValueChange={(next) => {
					const [first] = Array.isArray(next) ? next : [next];
					onValue(first ?? value);
				}}
				step={step}
				thumbLabel={label}
				value={[value]}
			/>
		</div>
	);
}
