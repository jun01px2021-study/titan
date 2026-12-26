"use client";

// A pet egg to turn by hand (#2001), in the item window, the shop and the
// market. Its picture, a render of the same egg, stands there while three.js
// loads, without WebGL, and in low performance mode until the player asks.
import { petEggOf } from "@hype/contracts/pets/eggs";
import { cn } from "@hype/ui/lib/utils";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { useStill3d } from "@/hooks/use-lite";
import { prefersReducedMotion } from "@/lib/a11y";
import { itemImageUrl } from "@/lib/items";

import { eggLook } from "./egg-looks";
import type { EggScene } from "./egg-scene";

export function EggStage({
	className,
	fn,
	image,
	name,
}: {
	className?: string;
	/** The item's function: which egg it is. */
	fn: string | null | undefined;
	image: string | null | undefined;
	name: string;
}) {
	const host = useRef<HTMLDivElement>(null);
	const scene = useRef<EggScene | null>(null);
	const dragged = useRef<number | null>(null);
	const [ready, setReady] = useState(false);
	/** How often the graphics were lost; each time the egg starts again. */
	const [losses, setLosses] = useState(0);
	const { hold, offer, show } = useStill3d();
	const egg = petEggOf(fn);

	useEffect(() => {
		const box = host.current;
		if (!box || hold) {
			return;
		}
		// A canvas whose context was given back can't be used again.
		const canvas = document.createElement("canvas");
		canvas.className = "absolute inset-0 size-full";
		let gone = false;
		let onScreen = false;
		let forget: (() => void) | undefined;
		const watcher = new IntersectionObserver(([entry]) => {
			onScreen = entry?.isIntersecting === true;
			scene.current?.setVisible(onScreen);
		});
		const sizer = new ResizeObserver(([entry]) => {
			if (entry) {
				const { height, width } = entry.contentRect;
				scene.current?.resize(width, height);
			}
		});
		Promise.all([import("@hype/tf-stage"), import("./egg-scene")])
			.then(async ([tf, { createEggScene }]) => {
				const draws = tf.hasWebGL() && losses <= tf.MOST_LOSSES;
				const kit = gone || !draws ? null : await tf.loadStageKit();
				if (gone || !kit) {
					return;
				}
				box.append(canvas);
				forget = tf.onContextLost(canvas, () => setLosses(losses + 1));
				scene.current = createEggScene({
					calm:
						prefersReducedMotion() ||
						document.documentElement.hasAttribute("data-quiet"),
					canvas,
					kit,
					look: eggLook(egg),
				});
				sizer.observe(box);
				watcher.observe(box);
				setReady(true);
			})
			// The picture stays.
			.catch(() => canvas.remove());
		return () => {
			gone = true;
			forget?.();
			watcher.disconnect();
			sizer.disconnect();
			scene.current?.dispose();
			scene.current = null;
			canvas.remove();
			setReady(false);
		};
	}, [egg, hold, losses]);

	const move = (event: PointerEvent) => {
		if (dragged.current !== null) {
			scene.current?.drag(event.clientX - dragged.current);
			dragged.current = event.clientX;
		}
	};
	const letGo = () => {
		dragged.current = null;
	};
	return (
		<figure
			aria-label={ready ? `${name}, drag to turn` : name}
			className={cn(
				"relative aspect-video max-h-[440px] min-h-[260px] w-full overflow-hidden rounded-xl bg-muted",
				ready && "cursor-grab touch-pan-y active:cursor-grabbing",
				className
			)}
			onPointerCancel={letGo}
			onPointerDown={(event) => {
				dragged.current = event.clientX;
				event.currentTarget.setPointerCapture(event.pointerId);
			}}
			onPointerMove={move}
			onPointerUp={letGo}
		>
			{ready ? null : (
				// biome-ignore lint/performance/noImgElement: static pictures from public/art/items
				<img
					alt=""
					className="absolute inset-0 size-full object-contain p-4"
					height={512}
					src={itemImageUrl(image)}
					width={512}
				/>
			)}
			<div className="absolute inset-0" ref={host} />
			{offer ? <ShowIn3dButton onClick={show} /> : null}
		</figure>
	);
}
