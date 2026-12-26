"use client";

// The controls of the player settings without the settings line around them:
// that line (player-setting-rows.tsx) brings the drawing of every setting,
// which a page that only needs a colour box should not load.
import { Badge } from "@hype/ui/components/badge";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { Input } from "@hype/ui/components/input";
import { Slider } from "@hype/ui/components/slider";
import { LockIcon } from "lucide-react";
import { useState } from "react";

import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";
import { isColour, opacityOf, withOpacity } from "@/lib/hex-colour";
import { type ListedSetting, lockReason } from "@/lib/player-settings";

import { OptionSelect } from "./setting-controls";

/** The reason a setting is locked, beside its name. */
export function LockBadge({ access }: Pick<ListedSetting, "access">) {
	const t = useT();
	return (
		<Badge variant="secondary">
			<LockIcon aria-hidden="true" />
			{t(lockReason(access))}
		</Badge>
	);
}

/**
 * The hex box and the picker of a colour setting. With `alpha` an opacity
 * slider follows; the box then also takes RRGGBBAA.
 */
export function ColourInput({
	alpha = false,
	disabled,
	id,
	label,
	onChange,
	value,
}: {
	alpha?: boolean;
	disabled?: boolean;
	id?: string;
	label: string;
	onChange: (value: string) => void;
	value: string;
}) {
	const t = useT();
	const rgb = value.slice(0, 6);
	const hasRgb = rgb !== "" && isColour(rgb) && isColour(value, alpha);
	const opacity = opacityOf(value);
	const boxes = (
		<div className="flex gap-2">
			<ColorPicker
				className="w-10"
				disabled={disabled}
				label={label}
				onValueChange={(hex) =>
					onChange(withOpacity(hex.slice(1).toUpperCase(), opacity))
				}
				value={hasRgb ? rgb : null}
			/>
			<Input
				aria-invalid={!isColour(value, alpha)}
				aria-label={id ? undefined : label}
				className="font-mono"
				disabled={disabled}
				id={id}
				maxLength={alpha ? 9 : 7}
				onChange={(event) =>
					onChange(event.target.value.replace("#", "").toUpperCase())
				}
				placeholder="none"
				value={value}
			/>
		</div>
	);
	if (!alpha) {
		return boxes;
	}
	return (
		<div className="min-w-0 flex-1 space-y-1">
			{boxes}
			<div className="flex items-center gap-3">
				<span className="text-muted-foreground text-xs">{t("Opacity")}</span>
				<Slider
					className="min-w-0 flex-1 py-2"
					disabled={disabled || !hasRgb}
					max={100}
					min={0}
					onValueChange={(next) =>
						onChange(withOpacity(rgb, thumbValue(next, opacity)))
					}
					step={5}
					thumbLabel={t("{setting} opacity", { setting: label })}
					value={[opacity]}
				/>
				<span
					aria-hidden="true"
					className="w-12 shrink-0 text-right text-sm tabular-nums"
				>
					{opacity}%
				</span>
			</div>
		</div>
	);
}

type ChoiceSetting = Extract<ListedSetting, { type: "choice" | "integer" }>;
type RangeSetting = Extract<ListedSetting, { type: "integer" }>;
/** Where a slider is while it is dragged; null when it is let go. */
export type OnMoving = (value: number | null) => void;

/**
 * Every option of a choice; locked ones say why. One the player still has to
 * earn (a guild tag, a season badge) is left out until they have it, and one
 * staff switched off for everyone too, unless it is the saved one.
 */
function optionsOf(
	t: Translate,
	setting: Extract<ListedSetting, { type: "choice" }>,
	lockedOptions: readonly (number | string)[],
	current: number | string
) {
	return setting.options
		.filter(
			({ flag, needs, value }) =>
				!((flag || needs) && lockedOptions.includes(value)) || value === current
		)
		.map(({ access, label, needs, value }) =>
			lockedOptions.includes(value)
				? {
						disabled: true,
						label: t(label),
						note: needs ? t("You have none now") : t(lockReason(access)),
						value,
					}
				: { label: t(label), value }
		);
}

/** Base UI hands a one-thumb slider's value over as a number or a list. */
const thumbValue = (next: number | readonly number[], fallback: number) =>
	typeof next === "number" ? next : (next[0] ?? fallback);

/**
 * A stepped number (a volume, a percent) as a slider within the setting's own
 * min, max and step, its value beside it. Dragging or the arrow keys move it
 * at once; the change is saved when the thumb is let go, not on every step.
 */
export function SettingSlider({
	disabled,
	label,
	onChange,
	onMoving,
	setting,
	value,
}: {
	disabled?: boolean;
	label: string;
	onChange: (value: number) => void;
	onMoving?: OnMoving;
	setting: RangeSetting;
	value: number;
}) {
	// Where the thumb is while it moves; the saved value otherwise.
	const [moving, setMoving] = useState<number | null>(null);
	const shown = moving ?? value;
	return (
		<div className="flex w-full items-center gap-3 sm:w-80 sm:grow">
			<Slider
				className="min-w-0 flex-1 py-2"
				disabled={disabled}
				max={setting.max}
				min={setting.min}
				onValueChange={(next) => {
					const at = thumbValue(next, shown);
					setMoving(at);
					onMoving?.(at);
				}}
				onValueCommitted={(next) => {
					const picked = thumbValue(next, shown);
					setMoving(null);
					onMoving?.(null);
					if (picked !== value) {
						onChange(picked);
					}
				}}
				step={setting.step}
				thumbLabel={label}
				value={[shown]}
			/>
			<span
				aria-hidden="true"
				className="w-12 shrink-0 text-right text-sm tabular-nums"
			>
				{shown}
				{setting.unit}
			</span>
		</div>
	);
}

/** A choice as a dropdown (locked options say why), a stepped number as a slider. */
export function SettingSelect({
	disabled,
	label,
	lockedOptions = [],
	onChange,
	onMoving,
	setting,
	value,
}: {
	disabled?: boolean;
	label: string;
	lockedOptions?: readonly (number | string)[];
	onChange: (value: number | string) => void;
	onMoving?: OnMoving;
	setting: ChoiceSetting;
	value: number | string;
}) {
	const t = useT();
	if (setting.type === "integer") {
		return (
			<SettingSlider
				disabled={disabled}
				label={label}
				onChange={onChange}
				onMoving={onMoving}
				setting={setting}
				value={Number(value)}
			/>
		);
	}
	return (
		<OptionSelect
			aria-label={label}
			disabled={disabled}
			onChange={onChange}
			options={optionsOf(t, setting, lockedOptions, value)}
			value={value}
		/>
	);
}
