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

import type { WornClassLook, WornLooks } from "@hype/contracts/worn-look";
import type { ClassCatalog, TfClass } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { prefersDataSaver } from "@/components/core/coin/coin-3d";
import { useReached } from "@/components/worn-look/use-reached";
import { prefersReducedMotion } from "@/lib/a11y";
import { api } from "@/lib/api-client";

import type { GroupWorld, Guest, Head } from "./group-world";
import { cosmeticsOf, lookNear, type Team } from "./guest-look";
import { GATHERING, type GatheringGuest, GUESTS } from "./guests";

/** Looks fetched at once, and mercs stood up at once. */
const LOOK_LANES = 6;
const MERC_LANES = 4;
/** How near (CSS px) the pointer must be to a head to show its name. */
const NEAR = 56;
/** A press that moves less than this is a tap, not a drag. */
const TAP = 6;

const CLASSES: readonly TfClass[] = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
];

export function guestKey(guest: GatheringGuest): string {
	return guest.steamId ?? `discord:${guest.name}`;
}

/** The name hash stays an unsigned 32-bit number (what `>>> 0` gave). */
const HASH_RANGE = 2 ** 32;

/** A Discord-only guest's class: from their name, the same every visit. */
function classOfName(name: string): TfClass {
	let hash = 0;
	for (const char of name) {
		// Below 2^37 before the wrap: exact in a double, so the same as `>>> 0`.
		hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % HASH_RANGE;
	}
	return CLASSES[hash % CLASSES.length] ?? "scout";
}

function prefersCalm(): boolean {
	return (
		prefersReducedMotion() ||
		document.documentElement.hasAttribute("data-quiet")
	);
}

/** Runs `work` on every item, `lanes` at a time. */
async function inLanes<T>(
	items: readonly T[],
	lanes: number,
	work: (item: T) => Promise<void>
): Promise<void> {
	let next = 0;
	const lane = async () => {
		while (next < items.length) {
			const item = items[next] as T;
			next += 1;
			// biome-ignore lint/performance/noAwaitInLoops: a lane takes one item at a time on purpose, so only `lanes` requests run at once
			await work(item).catch(() => undefined);
		}
	};
	await Promise.all(Array.from({ length: lanes }, lane));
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

interface Dressed {
	cls: TfClass;
	guest: GatheringGuest;
	key: string;
	look: WornClassLook | null;
	team: Team;
}

/** What every guest stands as: their look that night, else their own class. */
function dressAll(looks: ReadonlyMap<string, WornLooks>): Map<string, Dressed> {
	return new Map(
		GUESTS.map((guest, i): [string, Dressed] => {
			const key = guestKey(guest);
			const look = lookNear(looks.get(key), GATHERING.startedAt);
			const team: Team = look?.team ?? (i % 2 === 0 ? "red" : "blu");
			return [
				key,
				{ cls: look?.class ?? classOfName(guest.name), guest, key, look, team },
			];
		})
	);
}

export function GroupScene({
	cheerRef,
	focus,
	onDressed,
	onFocus,
}: {
	/** Set to a function that makes a guest cheer, for the name list. */
	cheerRef: { current: ((key: string) => void) | null };
	/** The guest picked in the name list: their name shows. */
	focus: string | null;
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
			const guests: Guest[] = [...dressed.values()].map((guest) => ({
				cls: guest.cls,
				cosmetics: [],
				key: guest.key,
				team: guest.team,
			}));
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

			// Catalogs once a class; then everyone, a few at a time.
			const catalogs = new Map<TfClass, Promise<ClassCatalog | null>>();
			const catalogOf = (cls: TfClass) => {
				let pending = catalogs.get(cls);
				if (!pending) {
					pending = stageModule
						.fetchCatalog(stageModule.DEFAULT_ASSET_BASE, cls)
						.catch(() => null);
					catalogs.set(cls, pending);
				}
				return pending;
			};
			await inLanes([...dressed.values()], MERC_LANES, async (guest) => {
				const catalog = guest.look ? await catalogOf(guest.cls) : null;
				if (cancelled || !world) {
					return;
				}
				await world.add({
					cls: guest.cls,
					cosmetics: guest.look ? cosmeticsOf(catalog, guest.look) : [],
					key: guest.key,
					team: guest.team,
				});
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
							{guest.name}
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
