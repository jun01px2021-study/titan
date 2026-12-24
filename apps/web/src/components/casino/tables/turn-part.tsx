"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * The part with the buttons of a turn. The button that had the keyboard may be
 * gone by now: then the keyboard starts here, and never leaves another field.
 * `asked` is for a part the player opened from somewhere else on the page.
 */
export function TurnPart({
	asked = false,
	children,
	label,
}: {
	asked?: boolean;
	children: ReactNode;
	label: string;
}) {
	const ref = useRef<HTMLElement>(null);
	useEffect(() => {
		if (asked || document.activeElement === document.body) {
			ref.current?.focus({ preventScroll: true });
		}
	}, [asked]);
	return (
		<section
			aria-label={label}
			className="space-y-2 outline-none"
			ref={ref}
			tabIndex={-1}
		>
			{children}
		</section>
	);
}
