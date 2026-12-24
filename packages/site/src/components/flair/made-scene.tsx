"use client";

// The scene of a member's own design with a finish, drawn layers or moving
// effects (#1835). What moves is loaded only when it is there and the page may
// move: scene-depth.ts for the pointer, scene-effects for the rest. With
// reduced motion or low performance mode the scene and its effects stand still.
import type { ThemeLook } from "@hype/contracts/theme-look";
import {
	DRAWN_DEPTH,
	PATTERN_TILE,
	patternPath,
	SCENE_LAYERS,
	sceneLayerPath,
	type ThemeEffect,
	type ThemeFinish,
	type ThemePattern,
} from "@hype/contracts/theme-scenery";
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useEffect,
	useSyncExternalStore,
} from "react";

import { ART } from "@/components/flair/art";
import { sceneVars } from "@/components/flair/own-theme";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";
import { siteArt } from "@/lib/platform";

import type { EffectStage } from "./scene-effects/stage";

const still = () => true;
const useCalm = (): boolean =>
	useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, still);

/** How much each layer moves with the pointer, from the back to the front. */
const NEAR = { back: 0.12, far: 0.35, mid: 0.65, near: 1 } as const;

const vars = (all: Record<`--${string}`, string | number>): CSSProperties =>
	all as CSSProperties;

/** Moves the layers of a scene with the pointer, or with a phone's scroll. */
function useDepth(root: RefObject<HTMLElement | null>, active: boolean) {
	useEffect(() => {
		const node = root.current;
		if (!(active && node)) {
			return;
		}
		let left = false;
		let stop: (() => void) | undefined;
		import("./scene-depth")
			.then(({ followPointer }) => {
				if (!left) {
					stop = followPointer(node);
				}
			})
			// Without it the scene just stands still.
			.catch(() => undefined);
		return () => {
			left = true;
			stop?.();
		};
	}, [active, root]);
}

/** The moving effects of a design, on one canvas. */
export function SceneEffects({
	effects,
	tile = false,
	time,
}: {
	effects: readonly ThemeEffect[];
	/** A small picture of the effect, which moves only when `tile` is "play". */
	tile?: boolean | "play";
	/** Drawn for this time of the day; the page's own when left out. */
	time?: "day" | "night";
}) {
	const { onScreen, ref: canvas } = useOnScreen<HTMLCanvasElement>();
	const calm = useCalm() || tile === true;
	// One text for the same effects: a page that draws again starts nothing anew.
	const wanted = JSON.stringify(effects);

	useEffect(() => {
		const node = canvas.current;
		if (!(node && onScreen)) {
			return;
		}
		let stage: EffectStage | null = null;
		let left = false;
		const play = async () => {
			const { createStage } = await import("./scene-effects/stage");
			if (!left) {
				stage = createStage(node, JSON.parse(wanted), {
					tile: tile !== false,
					time,
				});
				stage?.play(calm);
			}
		};
		play().catch(() => undefined);
		return () => {
			left = true;
			stage?.pause();
		};
	}, [calm, canvas, onScreen, tile, time, wanted]);

	return <canvas {...ART} className="theme-effects" ref={canvas} />;
}

/** A pattern in its colour; also the tiles of the designer. */
export const PatternSheet = ({ amount, color, id, size }: ThemePattern) => (
	<i
		className="theme-pattern"
		style={{
			...vars({
				"--ink": color,
				"--tile": `url("${siteArt(patternPath(id))}")`,
				"--tile-size": `${(PATTERN_TILE * size) / 100}px`,
			}),
			opacity: amount / 100,
		}}
	/>
);

/** The picture of the scene: four layers, or one. */
function Ground({ scene }: Pick<ThemeLook, "scene">) {
	if (scene.kind !== "drawn") {
		return (
			<i className="theme-ground">
				{scene.kind === "picture" ? <i className="theme-picture" /> : null}
			</i>
		);
	}
	return SCENE_LAYERS.map((layer) => (
		<i
			className="theme-ground theme-ground--layer"
			key={layer}
			style={vars({
				"--day": `url("${siteArt(sceneLayerPath(scene.id, layer, "day"))}")`,
				"--near": NEAR[layer],
				"--night": `url("${siteArt(sceneLayerPath(scene.id, layer, "night"))}")`,
			})}
		/>
	));
}

export function MadeScene({
	children,
	effects,
	finish = {},
	scene,
}: {
	/** What moved over a scene before there were effects. */
	children?: ReactNode;
	effects: readonly ThemeEffect[] | undefined;
	finish: ThemeFinish | undefined;
	scene: ThemeLook["scene"];
}) {
	const { onScreen, ref: root } = useOnScreen<HTMLDivElement>();
	const calm = useCalm();
	const drawn = scene.kind === "drawn";
	const { blur, dark, depth = drawn ? DRAWN_DEPTH : 0, pattern, tint } = finish;
	useDepth(root, depth > 0 && onScreen && !calm);
	return (
		<div
			{...ART}
			className="theme-scene theme-scene--own theme-scene--made"
			ref={root}
			style={{
				...(drawn ? {} : sceneVars(scene)),
				...vars({
					"--depth": depth / 100,
					...(blur && { "--blur": `${blur}px`, "--soft": `blur(${blur}px)` }),
				}),
			}}
		>
			<Ground scene={scene} />
			{tint ? (
				<i
					className="theme-veil"
					style={{ background: tint.color, opacity: tint.amount / 100 }}
				/>
			) : null}
			{dark ? (
				<i
					className="theme-veil"
					style={{ background: "#000", opacity: dark / 100 }}
				/>
			) : null}
			{pattern ? <PatternSheet {...pattern} /> : null}
			{children}
			{effects ? <SceneEffects effects={effects} /> : null}
		</div>
	);
}
