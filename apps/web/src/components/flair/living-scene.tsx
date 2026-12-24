"use client";

// The scene of a Mythic profile theme (#1782): pictures in layers that shift
// with the pointer (with scrolling on a phone), and what happens between them:
// fireworks behind the hill and a clock that turns to midnight, or a rocket
// that takes off from its pad. What moves is in living-show.ts and
// living-launch.ts, loaded only when the scene may move; the look is in
// flair-theme-living.css. Until then, and with reduced motion or low
// performance mode, the theme's still picture shows instead.
import { cn } from "@hype/ui/lib/utils";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useRef,
	useSyncExternalStore,
} from "react";

import { prefersReducedMotion, subscribeReducedMotion } from "@/lib/a11y";

import type { LivingShow } from "./living-stage";
import { useOnScreen } from "./use-on-screen";

type Point = readonly [x: number, y: number];

/** Where a clock's middle, its 3 o'clock and its 12 o'clock are. */
type ClockSpot = readonly [middle: Point, three: Point, twelve: Point];

/** One view of a scene: the size its layers are drawn at, and its clock. */
interface LivingView {
	clock?: ClockSpot;
	size: Point;
}

interface LivingTheme {
	banner: LivingView;
	/** Its show is drawn in front of the land. Without: behind it. */
	front?: true;
	page: LivingView;
	/** Loads what happens in the scene. */
	show: () => Promise<{
		createLivingShow: (
			root: HTMLElement,
			view: { banner: boolean }
		) => LivingShow;
	}>;
}

/** The themes with a living scene, by slug. */
export const LIVING_VIEWS: Readonly<Record<string, LivingTheme>> = {
	doomsday: {
		banner: { size: [1728, 432] },
		front: true,
		page: { size: [2073, 1296] },
		show: () => import("./living-launch"),
	},
	midnight: {
		banner: {
			clock: [
				[1023.1, 143.8],
				[1073.7, 136.7],
				[1022.4, 82.4],
			],
			size: [1728, 432],
		},
		page: {
			clock: [
				[1126, 382.8],
				[1181.8, 375.4],
				[1126, 317.6],
			],
			size: [2073, 1296],
		},
		show: () => import("./living-show"),
	},
};

/** The layers behind the land and the ones in front of it. */
const AIR = new Set(["sky", "far"]);
const FRONT = new Set(["near", "cloud", "cloud-lit"]);

const HOURS = Array.from({ length: 12 }, (_, hour) => hour * 30);

/** A clock on the wall, drawn on a circle of radius 1 laid onto the picture. */
function Clock({ at, size }: { at: ClockSpot; size: Point }) {
	const [[x, y], [rightX, rightY], [topX, topY]] = at;
	const lay = [rightX - x, rightY - y, x - topX, y - topY, x, y].join(" ");
	return (
		<svg
			aria-hidden="true"
			className="living-clock size-full"
			focusable="false"
			viewBox={`0 0 ${size[0]} ${size[1]}`}
		>
			<g transform={`matrix(${lay})`}>
				<circle className="living-clock-rim" r="1" />
				<circle className="living-clock-dial" r="0.86" />
				{HOURS.map((turn) => (
					<rect
						className="living-clock-ink"
						height={turn % 90 === 0 ? 0.2 : 0.12}
						key={turn}
						transform={`rotate(${turn})`}
						width="0.08"
						x="-0.04"
						y="-0.8"
					/>
				))}
				<path
					className="living-clock-ink living-clock-hour"
					d="M-.07 .14 -.05-.44 0-.52 .05-.44 .07 .14Z"
				/>
				<path
					className="living-clock-ink living-clock-minute"
					d="M-.05 .18-.03-.66 0-.74 .03-.66 .05 .18Z"
				/>
				<circle className="living-clock-pin" r="0.08" />
			</g>
		</svg>
	);
}

const still = () => true;

export function LivingScene({
	banner = false,
	layer,
	layers,
	slug,
}: {
	banner?: boolean;
	/** Draws one layer of the theme by its name (theme-scene.tsx). */
	layer: (name: string) => ReactNode;
	layers: readonly string[];
	slug: string;
}) {
	const root = useRef<HTMLSpanElement>(null);
	const show = useRef<LivingShow | null>(null);
	const onScreen = useOnScreen(root);
	const calm = useSyncExternalStore(
		subscribeReducedMotion,
		prefersReducedMotion,
		still
	);

	const theme = LIVING_VIEWS[slug];

	useEffect(() => {
		const node = root.current;
		if (calm || !(onScreen && node && theme)) {
			return;
		}
		let left = false;
		const play = async () => {
			const { createLivingShow } = await theme.show();
			if (left) {
				return;
			}
			show.current ??= createLivingShow(node, { banner });
			show.current.play();
		};
		// The still picture stays when the show cannot load.
		play().catch(() => undefined);
		return () => {
			left = true;
			show.current?.pause();
		};
	}, [banner, calm, onScreen, theme]);

	if (!theme) {
		return null;
	}
	const { clock, size } = theme[banner ? "banner" : "page"];
	const [width, height] = size;
	const canvas = <canvas className="living-sky" />;
	const behind = theme.front ? null : canvas;
	const inFront = theme.front ? canvas : null;
	const land = layers.filter((name) => !(AIR.has(name) || FRONT.has(name)));
	return (
		<span className="living" ref={root}>
			<span
				className={cn("living-stage", `living-stage--${slug}`)}
				style={{ "--living-ratio": width / height } as CSSProperties}
			>
				{layers.includes("sky") ? layer("sky") : null}
				{behind}
				{layers.includes("far") ? layer("far") : null}
				<span className="living-land">
					{land.map(layer)}
					{clock ? <Clock at={clock} size={size} /> : null}
					{inFront}
				</span>
				{layers.filter((name) => FRONT.has(name)).map(layer)}
			</span>
		</span>
	);
}
