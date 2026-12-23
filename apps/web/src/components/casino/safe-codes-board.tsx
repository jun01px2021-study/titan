"use client";

import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";
import { padCode } from "./format";

const BLOCKS = Array.from({ length: 10 }, (_, i) => i);

/** Every code, a thousand at a time. Picking one puts it on the wheels. */
export function CodesBoard({
	chosen,
	onPick,
	taken,
}: {
	/** The code on the wheels, null while it is not complete. */
	chosen: number | null;
	onPick: (code: number) => void;
	taken: ReadonlySet<number>;
}) {
	const [block, setBlock] = useState(0);
	return (
		<Card>
			<CardHeader>
				<CardTitle>All codes</CardTitle>
				<CardDescription>
					Pick one to put it on the wheels. Codes with a line through them were
					already tried.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<fieldset
					aria-label="First digit"
					className="grid min-w-0 grid-cols-5 gap-1 sm:grid-cols-10"
				>
					{BLOCKS.map((b) => (
						<Button
							aria-label={`Codes starting with ${b}`}
							aria-pressed={b === block}
							className="h-10 tabular-nums"
							key={b}
							onClick={() => setBlock(b)}
							type="button"
							variant={b === block ? "default" : "outline"}
						>
							{b}
						</Button>
					))}
				</fieldset>
				<section
					aria-label="Codes"
					className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1 overflow-y-auto rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
					// biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-reachable
					tabIndex={0}
				>
					{Array.from({ length: 1000 }, (_, i) => {
						const code = block * 1000 + i;
						const used = taken.has(code);
						return (
							<button
								className={cn(
									"h-9 rounded-md text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
									used
										? "cursor-not-allowed text-muted-foreground line-through"
										: "bg-tint hover:bg-tint-strong",
									code === chosen &&
										!used &&
										"bg-primary text-primary-foreground hover:bg-primary"
								)}
								disabled={used}
								key={code}
								onClick={() => onPick(code)}
								type="button"
							>
								{padCode(code)}
							</button>
						);
					})}
				</section>
			</CardContent>
		</Card>
	);
}
