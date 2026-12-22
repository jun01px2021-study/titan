"use client";

// The 2026 Gathering's group photo (#1354), live in 3D: every guest as a
// TF2 merc in the class and cosmetics they wore on our servers that night
// (GET /api/worn-look/players/:id), in rows on snowy risers. Guests who were
// only in the Discord stand as a class of their own (one per name, always
// the same). Names: the nearest head to the pointer, the one picked in the
// name list and anyone cheering show theirs; a tap or click cheers. A
// sideways drag turns the camera a little.
//
// three.js loads only once the photo nears the screen; data saver and no
// WebGL keep the night card with the count, and the name list below still
// names everyone. Draws only while on screen in a visible tab. Reduced
// motion and the Quiet look: no sway, snow or cheering on its own.

import type { WornLooks } from "@hype/contracts/worn-look";
import type { TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { prefersDataSaver } from "@/components/core/coin/coin-3d";
import { useReached } from "@/components/worn-look/use-reached";
import { prefersReducedMotion } from "@/lib/a11y";
import { api } from "@/lib/api-client";

import { bare, createWardrobe, dressAll, inLanes } from "./dressing";
import type { GroupWorld, Head } from "./group-world";
import { type GatheringGuest, GUESTS, guestKey } from "./guests";

/** Looks fetched at once, and mercs stood up at once. */
const LOOK_LANES = 6;
const MERC_LANES = 4;
/** How near (CSS px) the pointer must be to a head to show its name. */
const NEAR = 56;
/** A press that moves less than this is a tap, not a drag. */
const TAP = 6;

function prefersCalm(): boolean {
	return (
		prefersReducedMotion() ||
		document.documentElement.hasAttribute("data-quiet")
	);
}

/** Each guest's look on the night, or none. */
async function fetchLooks(
	guests: readonly GatheringGuest[]
): Promise<Map<string, WornLooks>> {
	const looks = new Map<string, WornLooks>();
	const players = guests.filter((guest) => guest.steamId);
	await inLanes(players, LOOK_LANES, async (guest) => {
		looks.set(
			guestKey(guest),
			await api.get<WornLooks>(`/api/worn-look/players/${guest.steamId}`)
		);
	});
	return looks;
}

export function GroupScene({
	cheerRef,
	focus,
	nameOf,
	onDressed,
	onFocus,
}: {
	/** Set to a function that makes a guest cheer, for the name list. */
	cheerRef: { current: ((key: string) => void) | null };
	/** The guest picked in the name list: their name shows. */
	focus: string | null;
	/** The name over a guest's head, the same as in the list. */
	nameOf: (guest: GatheringGuest) => string;
	/** Told each guest's class once the looks are in. */
	onDressed: (classes: ReadonlyMap<string, TfClass>) => void;
	onFocus: (key: string | null) => void;
}) {
	const box = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const tags = useRef(new Map<string, HTMLSpanElement>());
	const pointer = useRef<{ x: number; y: number } | null>(null);
	const worldRef = useRef<GroupWorld | null>(null);
	const headsRef = useRef<readonly Head[]>([]);
	const latest = useRef({ focus, onDressed, onFocus });
	latest.current = { focus, onDressed, onFocus };
	const reached = useReached(box);
	const [arrived, setArrived] = useState(0);
	const [live, setLive] = useState(false);
	const [dead, setDead] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		const holder = box.current;
		if (!(reached && canvas && holder)) {
			return;
		}
		if (prefersDataSaver()) {
			setDead(true);
			return;
		}
		let world: GroupWorld | null = null;
		let cancelled = false;
		let frameId = 0;
		let onScreen = true;
		let last = performance.now();
		const calm = prefersCalm();
		const watchers: { disconnect: () => void }[] = [];

		const draw = (now: number) => {
			frameId = 0;
			if (!world || cancelled) {
				return;
			}
			const dt = Math.min(0.1, (now - last) / 1000);
			last = now;
			const heads = world.frame(dt, calm);
			headsRef.current = heads;
			const near = nearest(heads, pointer.current);
			for (const head of heads) {
				const tag = tags.current.get(head.key);
				if (!tag) {
					continue;
				}
				const on =
					head.shown &&
					(head.cheering ||
						head.key === near ||
						head.key === latest.current.focus);
				tag.dataset.on = on ? "true" : "false";
				tag.style.transform = `translate(${head.x}px, ${head.y}px) translate(-50%, -100%)`;
			}
			schedule();
		};
		const schedule = () => {
			if (!frameId && onScreen && document.visibilityState === "visible") {
				last = performance.now();
				frameId = requestAnimationFrame(draw);
			}
		};
		const onVisibility = () => schedule();

		(async () => {
			const [stageModule, worldModule, looks] = await Promise.all([
				import("@hype/tf-stage"),
				import("./group-world"),
				fetchLooks(GUESTS).catch(() => new Map<string, WornLooks>()),
			]);
			if (cancelled) {
				return;
			}
			const dressed = dressAll(looks);
			const classes = new Map<string, TfClass>();
			for (const [key, guest] of dressed) {
				classes.set(key, guest.cls);
			}
			latest.current.onDressed(classes);
			if (!stageModule.hasWebGL()) {
				setDead(true);
				return;
			}
			const guests = [...dressed.values()].map(bare);
			try {
				world = await worldModule.createGroupWorld(canvas, guests);
			} catch {
				setDead(true);
				return;
			}
			if (cancelled) {
				world.dispose();
				return;
			}
			worldRef.current = world;
			cheerRef.current = (key) => world?.cheer(key);
			const resizer = new ResizeObserver(([entry]) => {
				if (entry) {
					world?.resize(entry.contentRect.width, entry.contentRect.height);
				}
			});
			resizer.observe(canvas);
			const seen = new IntersectionObserver(([entry]) => {
				onScreen = entry?.isIntersecting === true;
				schedule();
			});
			seen.observe(holder);
			watchers.push(resizer, seen);
			document.addEventListener("visibilitychange", onVisibility);
			setLive(true);
			schedule();

			const wardrobe = createWardrobe((cls) =>
				stageModule.fetchCatalog(stageModule.DEFAULT_ASSET_BASE, cls)
			);
			await inLanes([...dressed.values()], MERC_LANES, async (guest) => {
				const cosmetics = await wardrobe(guest);
				if (cancelled || !world) {
					return;
				}
				await world.add({ ...bare(guest), cosmetics });
				if (!cancelled) {
					setArrived((n) => n + 1);
				}
			});
		})();

		return () => {
			cancelled = true;
			if (frameId) {
				cancelAnimationFrame(frameId);
			}
			document.removeEventListener("visibilitychange", onVisibility);
			for (const watcher of watchers) {
				watcher.disconnect();
			}
			cheerRef.current = null;
			worldRef.current = null;
			headsRef.current = [];
			world?.dispose();
			world = null;
		};
	}, [reached, cheerRef]);

	// Pointer: hover shows the nearest name, a tap cheers him, a drag turns.
	const press = useRef<{ x: number; y: number; last: number } | null>(null);
	const local = (event: PointerEvent<HTMLCanvasElement>) => {
		const rect = event.currentTarget.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	};

	const total = GUESTS.length;
	return (
		<div className="thx-stage" ref={box}>
			<canvas
				aria-label={`The 2026 Gathering group photo: ${total} guests as TF2 mercs. Every name is in the list below.`}
				className={cn("thx-canvas", live && "thx-canvas--live")}
				onPointerDown={(event) => {
					const at = local(event);
					press.current = { ...at, last: at.x };
					event.currentTarget.setPointerCapture(event.pointerId);
				}}
				onPointerLeave={() => {
					pointer.current = null;
				}}
				onPointerMove={(event) => {
					const at = local(event);
					pointer.current = at;
					const held = press.current;
					if (held && Math.abs(at.x - held.x) > TAP) {
						worldRef.current?.drag(at.x - held.last);
						held.last = at.x;
					}
				}}
				onPointerUp={(event) => {
					const held = press.current;
					press.current = null;
					const at = local(event);
					if (held && Math.abs(at.x - held.x) <= TAP) {
						const key = nearest(headsRef.current, at);
						if (key) {
							cheerRef.current?.(key);
							latest.current.onFocus(key);
						}
					}
				}}
				ref={canvasRef}
			/>
			<div aria-hidden="true" className="thx-tags">
				{GUESTS.map((guest) => {
					const key = guestKey(guest);
					return (
						<span
							className="thx-tag"
							data-on="false"
							key={key}
							ref={(element) => {
								if (element) {
									tags.current.set(key, element);
								} else {
									tags.current.delete(key);
								}
							}}
						>
							{nameOf(guest)}
						</span>
					);
				})}
			</div>
			{live ? null : (
				<p className="thx-stage-note">
					{dead
						? `${total} guests. Every name is in the list below.`
						: "Gathering everyone"}
				</p>
			)}
			{live && arrived < total ? (
				<p className="thx-stage-count">
					{arrived} of {total} here
				</p>
			) : null}
		</div>
	);
}

/** The key of the head nearest `at`, within NEAR pixels. */
function nearest(
	heads: readonly Head[],
	at: { x: number; y: number } | null
): string | null {
	if (!at) {
		return null;
	}
	let best: string | null = null;
	let gap = NEAR;
	for (const head of heads) {
		if (!head.shown) {
			continue;
		}
		const away = Math.hypot(head.x - at.x, head.y - at.y);
		if (away < gap) {
			gap = away;
			best = head.key;
		}
	}
	return best;
}
