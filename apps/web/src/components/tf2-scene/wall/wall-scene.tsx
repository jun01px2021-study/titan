"use client";

import { onContextLost } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { type RefObject, useEffect, useRef, useState } from "react";

import { canRun3d, type MercStatus, useOnScreen } from "../merc/use-merc-world";
import { createWallWorld, type WallWorld } from "./wall-world";

/** A decal's usual scale: 256 pixels are 64 units, 1.6 metres. */
const SPRAY_METRES = 1.6;
/** A moving spray is redrawn this often, so its texture is not sent to the
 * GPU more than its own frames change. */
const REDRAW_MS = 66;

const PLASTER =
	"radial-gradient(circle at 30% 20%, #b9a48a, #8d7960 70%, #75634d)";

/**
 * A spray on a wall of a TF2 map. `picture` is the canvas the studio draws
 * on: the wall shows it live, moving or not. Without WebGL, on a device short
 * of memory, or when the map does not load, the spray shows on a painted wall.
 */
export function WallScene({
	className,
	label,
	picture,
}: {
	className?: string;
	label: string;
	picture: RefObject<HTMLCanvasElement | null>;
}) {
	const frame = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const flat = useRef<HTMLCanvasElement>(null);
	const started = useRef<boolean>(false);
	const [status, setStatus] = useState<MercStatus>("waiting");
	const [world, setWorld] = useState<WallWorld | null>(null);
	const onScreen = useOnScreen(frame);
	const alive = useRef<boolean>(true);

	useEffect(() => {
		alive.current = true;
		return () => {
			alive.current = false;
		};
	}, []);

	// Load once, the first time it comes on screen.
	useEffect(() => {
		const element = canvas.current;
		const drawn = picture.current;
		if (started.current || !(onScreen && element && drawn)) {
			return;
		}
		started.current = true;
		if (!canRun3d()) {
			setStatus("flat");
			return;
		}
		setStatus("loading");
		createWallWorld(element, drawn, SPRAY_METRES)
			.then((made) => {
				if (!alive.current) {
					made.dispose();
					return;
				}
				setWorld(made);
				setStatus("live");
			})
			.catch(() => {
				if (alive.current) {
					setStatus("flat");
				}
			});
	}, [onScreen, picture]);

	useEffect(() => () => world?.dispose(), [world]);

	// Without its graphics the wall draws nothing: the painted one takes over.
	useEffect(() => {
		const element = canvas.current;
		if (!(world && element)) {
			return;
		}
		return onContextLost(element, () => {
			setWorld(null);
			setStatus("flat");
		});
	}, [world]);

	useEffect(() => {
		const element = canvas.current;
		if (!(world && element)) {
			return;
		}
		const observer = new ResizeObserver(() => {
			world.resize(element.clientWidth, element.clientHeight);
			world.draw();
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [world]);

	// Follow the picture while on screen, in 3D or on the painted wall.
	useEffect(() => {
		if (!(onScreen && (world || status === "flat"))) {
			return;
		}
		const show = () => {
			if (world) {
				world.draw();
				return;
			}
			const from = picture.current;
			const to = flat.current;
			if (from && to) {
				to.width = from.width;
				to.height = from.height;
				to.getContext("2d")?.drawImage(from, 0, 0);
			}
		};
		show();
		const timer = setInterval(show, REDRAW_MS);
		return () => clearInterval(timer);
	}, [onScreen, picture, status, world]);

	return (
		<div
			aria-label={label}
			className={cn(
				"relative aspect-video w-full overflow-hidden rounded-[12px] bg-muted",
				className
			)}
			ref={frame}
			role="img"
		>
			{status === "flat" ? (
				<div className="absolute inset-0" style={{ background: PLASTER }}>
					<canvas
						className="absolute inset-0 m-auto h-3/5 w-auto opacity-90"
						ref={flat}
					/>
				</div>
			) : (
				<canvas
					className={cn(
						"absolute inset-0 size-full",
						status !== "live" && "invisible"
					)}
					ref={canvas}
				/>
			)}
			{status === "loading" ? (
				<p className="absolute inset-x-0 bottom-3 text-center text-muted-foreground text-xs">
					Loading map
				</p>
			) : null}
		</div>
	);
}
