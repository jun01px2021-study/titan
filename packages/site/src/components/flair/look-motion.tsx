"use client";

import {
	type LookMotion as Film,
	SHEET_COLUMNS,
} from "@hype/contracts/avatar-look";
import { type CSSProperties, type RefObject, useEffect, useState } from "react";

import { useLite } from "@/hooks/use-lite";
import { useOnScreen } from "@/hooks/use-on-screen";
import { prefersReducedMotion } from "@/lib/a11y";
import type { FlairContext } from "./flair-model";

/** The mouse has to stay this long: moving over a list loads nothing. */
const HOVER_MS = 100;

/** What has to be pointed at: the whole row, or else what can be pressed. */
const rowOf = (node: Element): Element =>
	node.closest('li, tr, [role="row"]') ?? node.closest("a, button") ?? node;

/** Whether the row that `ref` is in is pointed at, or has the keyboard. */
function useRowHover(ref: RefObject<Element | null>, watch: boolean): boolean {
	const [on, setOn] = useState(false);
	useEffect(() => {
		const node = ref.current;
		if (!(node && watch)) {
			return;
		}
		const row = rowOf(node);
		let timer: number | undefined;
		const enter = (event: Event) => {
			// A finger only passes by on its way down the page.
			if ((event as PointerEvent).pointerType !== "touch") {
				window.clearTimeout(timer);
				timer = window.setTimeout(() => setOn(true), HOVER_MS);
			}
		};
		const focus = ({ target }: Event) => {
			if (target instanceof Element && target.matches(":focus-visible")) {
				setOn(true);
			}
		};
		const leave = () => {
			window.clearTimeout(timer);
			setOn(false);
		};
		row.addEventListener("pointerenter", enter);
		row.addEventListener("pointerleave", leave);
		row.addEventListener("focusin", focus);
		row.addEventListener("focusout", leave);
		return () => {
			leave();
			row.removeEventListener("pointerenter", enter);
			row.removeEventListener("pointerleave", leave);
			row.removeEventListener("focusin", focus);
			row.removeEventListener("focusout", leave);
		};
	}, [ref, watch]);
	return on;
}

/** Quiet look: no flair in lists, so nothing moves there either. */
const isQuiet = () => document.documentElement.hasAttribute("data-quiet");

/**
 * A Titan 3D avatar in the pose its player wears (#1969), moving: the film
 * their browser made once, played by the stylesheet over the still beside it.
 * A large avatar plays while it is on screen, one in a list while its row is
 * pointed at, and nothing is loaded before that. With reduced motion or low
 * performance mode the still stays.
 */
export function LookMotion({
	context,
	motion: { frames, ms, sheet },
}: {
	context: FlairContext;
	motion: Film;
}) {
	const lite = useLite();
	const large = context === "profile";
	const { onScreen, ref } = useOnScreen<HTMLSpanElement>(large);
	const pointed = useRowHover(ref, !large);
	const wanted = lite === false && (large ? onScreen : pointed);
	const [ready, setReady] = useState<string | null>(null);
	useEffect(() => {
		if (!wanted || prefersReducedMotion() || (!large && isQuiet())) {
			return;
		}
		let gone = false;
		const image = new Image();
		image.src = sheet;
		image
			.decode()
			.then(() => {
				if (!gone) {
					setReady(sheet);
				}
			})
			// The sheet or the connection is gone: the still stays.
			.catch(() => undefined);
		return () => {
			gone = true;
			setReady(null);
		};
	}, [large, sheet, wanted]);
	const playing = ready === sheet;
	return (
		<span
			aria-hidden="true"
			className="look-motion"
			data-playing={playing ? "" : undefined}
			ref={ref}
			style={
				playing
					? ({
							"--look-ms": `${ms}ms`,
							"--look-rows": frames / SHEET_COLUMNS,
							backgroundImage: `url("${sheet}")`,
						} as CSSProperties)
					: undefined
			}
		/>
	);
}
