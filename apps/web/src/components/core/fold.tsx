"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

/** The cut fades out instead of ending in the middle of a line. */
const FADE =
	"[mask-image:linear-gradient(to_bottom,black_calc(100%-4rem),transparent)]";

/**
 * Something that can be long: cut at `limit` pixels, with a button that opens
 * the rest in place. What fits stands as it is, without a button.
 */
export function Fold({
	children,
	className,
	limit = 320,
}: {
	children: ReactNode;
	className?: string;
	limit?: number;
}) {
	const id = useId();
	const inner = useRef<HTMLDivElement>(null);
	const [long, setLong] = useState(false);
	const [open, setOpen] = useState(false);
	useEffect(() => {
		const node = inner.current;
		if (!node) {
			return;
		}
		// Pictures load and the page turns: its height changes.
		const observer = new ResizeObserver(() =>
			setLong(node.offsetHeight > limit)
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [limit]);
	return (
		<div className={cn("grid min-w-0 gap-2", className)}>
			<div
				className={cn("min-w-0 overflow-hidden", long && !open && FADE)}
				id={id}
				style={open ? undefined : { maxHeight: limit }}
			>
				<div className="flow-root" ref={inner}>
					{children}
				</div>
			</div>
			{long ? (
				<Button
					aria-controls={id}
					aria-expanded={open}
					className="w-fit"
					onClick={() => setOpen(!open)}
					size="sm"
					variant="outline"
				>
					{open ? "Show less" : "Show all"}
				</Button>
			) : null}
		</div>
	);
}
