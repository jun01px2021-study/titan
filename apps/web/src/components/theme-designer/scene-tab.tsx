"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { type FlairItem, THEME_FLAIR } from "@hype/contracts/flair-catalog";
import {
	plainScene,
	readyScenePath,
	type ThemeBlend,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { Button } from "@hype/ui/components/button";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { Slider } from "@hype/ui/components/slider";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";

import { SITE_SHELF_HREF } from "@/components/commerce/shop-filters";
import { ThemeThumb } from "@/components/flair/theme-scene";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { seasonAt } from "@/lib/seasonal-theme";

import { readyScenes } from "./design-model";
import { PickTile } from "./pick-tile";
import type { PictureScene } from "./picture-crop";
import { PicturePart } from "./picture-part";
import type { Designer, Working } from "./use-designer";

type Kind = ThemeScene["kind"];
type BlendScene = Extract<ThemeScene, { kind: "blend" }>;

const KINDS: readonly { kind: Kind; label: string }[] = [
	{ kind: "ready", label: "Ready-made" },
	{ kind: "blend", label: "Blend" },
	{ kind: "picture", label: "Picture" },
	{ kind: "theme", label: "My themes" },
];
const isKind = (value: unknown): value is Kind =>
	KINDS.some(({ kind }) => kind === value);

interface PartProps {
	onPick: (scene: ThemeScene) => void;
	scene: ThemeScene;
}

function ReadyPart({ onPick, scene }: PartProps) {
	const [scenes] = useState(() => readyScenes(seasonAt() === "christmas"));
	return (
		<div className="grid grid-cols-2 gap-3">
			{scenes.map((ready) => (
				<PickTile
					key={ready.id}
					label={ready.name}
					onPick={() => onPick({ id: ready.id, kind: "ready" })}
					selected={scene.kind === "ready" && scene.id === ready.id}
				>
					<span
						className="absolute inset-0 bg-center bg-cover"
						style={{
							backgroundImage: `url("${readyScenePath(ready, "phone")}")`,
						}}
					/>
				</PickTile>
			))}
		</div>
	);
}

function BlendPart({
	dark,
	onPick,
	scene,
}: {
	dark: boolean;
	onPick: (scene: ThemeScene) => void;
	scene: BlendScene;
}) {
	const time = dark ? "night" : "day";
	const blend = scene[time];
	const ends: readonly { key: keyof ThemeBlend; label: string }[] = [
		{ key: "from", label: "From" },
		{ key: "to", label: "To" },
	];
	return (
		<div className="space-y-4">
			<p className="text-muted-foreground text-sm">
				{dark ? "The blend for dark mode." : "The blend for light mode."}
			</p>
			{ends.map(({ key, label }) => (
				<label
					className="flex min-h-11 items-center justify-between gap-3 text-sm"
					htmlFor={`theme-blend-${key}`}
					key={key}
				>
					{label}
					<ColorPicker
						id={`theme-blend-${key}`}
						label={label}
						onValueChange={(hex) =>
							onPick({ ...scene, [time]: { ...blend, [key]: hex } })
						}
						value={blend[key]}
					/>
				</label>
			))}
			<div className="space-y-2">
				<p className="text-sm">Angle</p>
				<Slider
					className="py-2"
					max={360}
					min={0}
					onValueChange={(next) => {
						const angle = Array.isArray(next) ? next[0] : next;
						onPick({ ...scene, angle: angle ?? 0 });
					}}
					step={5}
					thumbLabel="Angle"
					value={[scene.angle]}
				/>
			</div>
		</div>
	);
}

/** The shop themes in `owned`. */
export const ownedThemes = (owned: ReadonlySet<string>): FlairItem[] =>
	THEME_FLAIR.filter(({ id }) => owned.has(id));

function ThemesPart({
	onPick,
	owned,
	scene,
}: PartProps & { owned: ReadonlySet<string> }) {
	const themes = ownedThemes(owned);
	if (themes.length === 0) {
		return (
			<div className="space-y-3">
				<p className="text-muted-foreground text-sm">
					You do not own a theme yet. The scene of every theme you own shows
					here.
				</p>
				<Button
					className="h-11 lg:h-10"
					nativeButton={false}
					render={<Link href={SITE_SHELF_HREF as Route} />}
					variant="outline"
				>
					See themes in the shop
				</Button>
			</div>
		);
	}
	return (
		<div className="grid grid-cols-2 gap-3">
			{themes.map(({ id, name }) => (
				<PickTile
					key={id}
					label={plainText(name)}
					onPick={() => onPick({ kind: "theme", theme: id })}
					selected={scene.kind === "theme" && scene.theme === id}
				>
					<ThemeThumb className="absolute inset-0 size-full" id={id} />
				</PickTile>
			))}
		</div>
	);
}

/** What is behind the profile: ready-made, a blend, a picture or a theme. */
export function SceneTab({
	dark,
	designer,
	working,
}: {
	dark: boolean;
	designer: Designer;
	working: Working;
}) {
	const { look } = working;
	const { scene } = look;
	// The kind pressed last counts until another scene comes on.
	const [pressed, setPressed] = useState<{
		kind: Kind;
		scene: ThemeScene;
	} | null>(null);
	const kind = pressed?.scene === scene ? pressed.kind : scene.kind;
	/** The blend and the picture made here, for the way back to them. */
	const blend = useRef<BlendScene | null>(null);
	const picture = useRef<PictureScene | null>(null);

	const put = (next: ThemeScene) => {
		if (next.kind === "blend") {
			blend.current = next;
		} else if (next.kind === "picture") {
			picture.current = next;
		}
		designer.setLook((old) => ({ ...old, scene: next }));
	};
	const press = (next: Kind) => {
		if (scene.kind === "blend") {
			blend.current = scene;
		} else if (scene.kind === "picture") {
			picture.current = scene;
		}
		if (next === "blend" && scene.kind !== "blend") {
			put(blend.current ?? plainScene(look));
		} else if (
			next === "picture" &&
			scene.kind !== "picture" &&
			picture.current
		) {
			put(picture.current);
		} else {
			setPressed({ kind: next, scene });
		}
	};

	return (
		<div className="space-y-4">
			<ToggleGroup
				aria-label="Kind of scene"
				className="w-full"
				onValueChange={([next]) => {
					if (isKind(next)) {
						press(next);
					}
				}}
				spacing={1}
				value={[kind]}
			>
				{KINDS.map((item) => (
					<ToggleGroupItem
						className="h-11 min-w-0 flex-1 px-1 text-xs lg:h-9"
						key={item.kind}
						value={item.kind}
					>
						{item.label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{kind === "ready" ? <ReadyPart onPick={put} scene={scene} /> : null}
			{kind === "blend" && scene.kind === "blend" ? (
				<BlendPart dark={dark} onPick={put} scene={scene} />
			) : null}
			{kind === "picture" && designer.me ? (
				<PicturePart
					designer={designer}
					picture={scene.kind === "picture" ? scene : null}
				/>
			) : null}
			{kind === "picture" && !designer.me ? (
				<div className="space-y-3">
					<p className="text-muted-foreground text-sm">
						Sign in to add your own picture.
					</p>
					<SteamSignInButton />
				</div>
			) : null}
			{kind === "theme" ? (
				<ThemesPart onPick={put} owned={designer.owned} scene={scene} />
			) : null}
		</div>
	);
}
