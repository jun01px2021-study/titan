"use client";

import {
	type EffectItem,
	freshEffect,
	THEME_EFFECT_GROUPS,
	THEME_EFFECTS,
	type ThemeEffectGroup,
} from "@hype/contracts/theme-effects";
import {
	THEME_MOTIONS,
	type ThemeLook,
	type ThemeMotion,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import {
	sceneThumbPath,
	THEME_EFFECT_LIMITS,
	THEME_EFFECTS_MAX,
	type ThemeEffect,
} from "@hype/contracts/theme-scenery";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";

import { SceneEffects } from "@/components/flair/made-scene";
import { DesignScene, DesignThumb } from "@/components/flair/theme-scene";

import { ColorRow } from "./color-row";
import { toggleEffect, withEffects } from "./effect-model";
import { GroupToggle } from "./group-toggle";
import { PickTile } from "./pick-tile";
import { SliderRow } from "./slider-row";
import type { Designer, Working } from "./use-designer";

const LABELS: Readonly<Record<ThemeMotion, string>> = {
	fog: "Fog",
	none: "None",
	snow: "Snow",
	sparks: "Sparks",
	stars: "Stars",
};
/** The first four effects there were; they are pictures, not a canvas. */
const CLASSIC = "classic";
type Group = ThemeEffectGroup | typeof CLASSIC;
const GROUPS: readonly { id: Group; name: string }[] = [
	...THEME_EFFECT_GROUPS,
	{ id: CLASSIC, name: "Classic" },
];

/** A blend in the colors of one time of the day. */
function sceneAt(scene: ThemeScene, dark: boolean): ThemeScene {
	if (scene.kind !== "blend") {
		return scene;
	}
	const blend = dark ? scene.night : scene.day;
	return { ...scene, day: blend, night: blend };
}

/** The effect in the colors on show: a tile has no light and dark of its own. */
function tileLook(look: ThemeLook, motion: ThemeMotion, dark: boolean) {
	const { effects: _effects, finish: _finish, scene, ...rest } = look;
	if (scene.kind === "drawn") {
		return { ...rest, finish: { depth: 0 }, motion, scene };
	}
	return { ...rest, motion, scene: sceneAt(scene, dark) };
}

/** A small still picture of the scene. */
function Backdrop({ dark, scene }: { dark: boolean; scene: ThemeScene }) {
	return scene.kind === "drawn" ? (
		<span
			className="absolute inset-0 bg-center bg-cover"
			style={{
				backgroundImage: `url("${sceneThumbPath(scene.id, dark ? "night" : "day")}")`,
			}}
		/>
	) : (
		<DesignThumb
			className="absolute inset-0 size-full"
			scene={sceneAt(scene, dark)}
		/>
	);
}

/** One effect on the member's scene; it moves under the pointer. */
function EffectTile({
	dark,
	item,
	onPick,
	scene,
	worn,
}: {
	dark: boolean;
	item: EffectItem;
	onPick: () => void;
	scene: ThemeScene;
	/** The effect as it is set, once it was picked. */
	worn: ThemeEffect | undefined;
}) {
	const [near, setNear] = useState(false);
	return (
		<div
			onPointerEnter={() => setNear(true)}
			onPointerLeave={() => setNear(false)}
		>
			<PickTile label={item.name} onPick={onPick} selected={Boolean(worn)}>
				<Backdrop dark={dark} scene={scene} />
				<SceneEffects
					effects={[worn ?? freshEffect(item)]}
					tile={near || worn ? "play" : true}
					time={dark ? "night" : "day"}
				/>
			</PickTile>
		</div>
	);
}

/** How much, how fast, how big, which way and in which color. */
function EffectSettings({
	effect,
	item,
	onEffect,
	onRemove,
}: {
	effect: ThemeEffect;
	item: EffectItem;
	onEffect: (effect: ThemeEffect) => void;
	onRemove: () => void;
}) {
	const slider = (
		key: "amount" | "size" | "speed",
		label: string,
		step: number
	) => (
		<SliderRow
			label={label}
			max={THEME_EFFECT_LIMITS[key][1]}
			min={THEME_EFFECT_LIMITS[key][0]}
			onValue={(value) => onEffect({ ...effect, [key]: value })}
			shown={`${effect[key]}%`}
			step={step}
			value={effect[key]}
		/>
	);
	const { color: _color, ...plain } = effect;
	return (
		<section className="space-y-1">
			<div className="flex min-h-11 items-center justify-between gap-3">
				<h2 className="font-medium text-sm">{item.name}</h2>
				<Button
					aria-label={`Remove: ${item.name}`}
					className="h-11 lg:h-8"
					onClick={onRemove}
					variant="ghost"
				>
					Remove
				</Button>
			</div>
			{slider("amount", "Amount", 5)}
			{slider("speed", "Speed", 5)}
			{slider("size", "Size", 5)}
			{item.direction === undefined ? null : (
				<SliderRow
					label="Direction"
					max={355}
					min={THEME_EFFECT_LIMITS.direction[0]}
					onValue={(direction) => onEffect({ ...effect, direction })}
					shown={`${effect.direction}°`}
					step={5}
					value={effect.direction}
				/>
			)}
			<ColorRow
				id={`theme-effect-${effect.id}`}
				label={effect.color ? "Color" : "Color: its own"}
				onClear={effect.color ? () => onEffect(plain) : undefined}
				onColor={(color) => onEffect({ ...effect, color })}
				value={effect.color ?? "#ffffff"}
			/>
		</section>
	);
}

/** What moves over the scene, each tile on the member's own scene. */
export function MotionTab({
	dark,
	designer,
	working,
}: {
	dark: boolean;
	designer: Designer;
	working: Working;
}) {
	const { look } = working;
	const effects = look.effects ?? [];
	const [group, setGroup] = useState<Group>(
		() =>
			THEME_EFFECTS.find(({ id }) => id === effects[0]?.id)?.group ?? "weather"
	);
	const change = (next: (now: readonly ThemeEffect[]) => ThemeEffect[]) =>
		designer.setLook((old) => withEffects(old, next(old.effects ?? [])));
	return (
		<div className="space-y-5">
			<div className="space-y-4">
				<GroupToggle
					groups={GROUPS}
					label="Kind of effect"
					onGroup={setGroup}
					value={group}
				/>
				<div className={cn("grid grid-cols-2 gap-3", dark && "dark")}>
					{group === CLASSIC
						? THEME_MOTIONS.map((motion) => (
								<PickTile
									// The scene is fixed to the window; a tile that is its own layer holds it.
									className="[&_.theme-scene::after]:hidden! isolate transform-gpu [contain:paint]"
									key={motion}
									label={LABELS[motion]}
									onPick={() => designer.setLook((old) => ({ ...old, motion }))}
									selected={look.motion === motion}
								>
									<DesignScene look={tileLook(look, motion, dark)} />
								</PickTile>
							))
						: THEME_EFFECTS.filter((item) => item.group === group).map(
								(item) => (
									<EffectTile
										dark={dark}
										item={item}
										key={item.id}
										onPick={() => change((now) => toggleEffect(now, item))}
										scene={look.scene}
										worn={effects.find(({ id }) => id === item.id)}
									/>
								)
							)}
				</div>
				<p className="text-muted-foreground text-xs">
					Up to {THEME_EFFECTS_MAX} effects move at once. They stand still for
					players who asked for less motion.
				</p>
			</div>
			{effects.map((effect) => {
				const item = THEME_EFFECTS.find(({ id }) => id === effect.id);
				return item ? (
					<EffectSettings
						effect={effect}
						item={item}
						key={effect.id}
						onEffect={(next) =>
							change((now) =>
								now.map((one) => (one.id === next.id ? next : one))
							)
						}
						onRemove={() =>
							change((now) => now.filter(({ id }) => id !== effect.id))
						}
					/>
				) : null;
			})}
		</div>
	);
}
