"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { Redo2Icon, Undo2Icon } from "lucide-react";
import { useEffect, useRef } from "react";

import type { HistoryWay } from "./look-history";
import type { Designer } from "./use-designer";

/** Fields with an undo of their own. */
const TYPING = "input:not([type=range]), textarea, [contenteditable=true]";

/** The step a key asks for: Ctrl+Z, and Ctrl+Shift+Z or Ctrl+Y. */
function wayOf(event: KeyboardEvent): HistoryWay | null {
	if (!(event.ctrlKey || event.metaKey) || event.altKey) {
		return null;
	}
	const key = event.key.toLowerCase();
	if (key === "z") {
		return event.shiftKey ? "redo" : "undo";
	}
	return key === "y" ? "redo" : null;
}

/** Undo and redo from the keyboard, anywhere on the page but in a field. */
export function useUndoKeys(go: Designer["go"]) {
	const latest = useRef(go);
	useEffect(() => {
		latest.current = go;
	});
	useEffect(() => {
		const press = (event: KeyboardEvent) => {
			const way = wayOf(event);
			const typing =
				event.target instanceof Element && event.target.closest(TYPING);
			if (way && !typing) {
				event.preventDefault();
				latest.current(way);
			}
		};
		window.addEventListener("keydown", press);
		return () => window.removeEventListener("keydown", press);
	}, []);
}

const STEPS = [
	{ icon: Undo2Icon, label: "Undo", way: "undo" },
	{ icon: Redo2Icon, label: "Redo", way: "redo" },
] as const;

export function UndoButtons({
	className,
	designer,
}: {
	className?: string;
	designer: Designer;
}) {
	return (
		<div className={cn("flex", className)}>
			{STEPS.map(({ icon: Icon, label, way }) => (
				<Button
					aria-label={label}
					className="size-11 lg:size-10"
					disabled={!designer.ways[way]}
					key={way}
					onClick={() => designer.go(way)}
					size="icon"
					variant="ghost"
				>
					<Icon aria-hidden="true" />
				</Button>
			))}
		</div>
	);
}
