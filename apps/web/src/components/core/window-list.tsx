"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { type ComponentProps, useState } from "react";

import { useT } from "@/i18n/provider";

/** The rows a phone shows first; the class below hides from the next one on. */
const FIRST_ROWS = 8;

/**
 * A long list in a window. On a computer it scrolls by itself, at the height
 * `className` gives it (`md:max-h-56`). On a phone the window is a drawer that
 * scrolls already, and a second scroll inside it traps the finger (#2130): the
 * first rows show there, and a button shows the rest.
 */
export function WindowList({
	className,
	count,
	...props
}: ComponentProps<"ul"> & { count: number }) {
	const t = useT();
	const [all, setAll] = useState(false);
	return (
		<div>
			<ul
				className={cn(
					"md:overflow-y-auto",
					all ? null : "max-md:[&>li:nth-child(n+9)]:hidden",
					className
				)}
				{...props}
			/>
			{count > FIRST_ROWS ? (
				<Button
					aria-expanded={all}
					className="mt-1 h-10 w-full md:hidden"
					onClick={() => setAll((on) => !on)}
					size="sm"
					variant="ghost"
				>
					{all ? t("Show fewer") : t("Show all {count}", { count })}
				</Button>
			) : null}
		</div>
	);
}
