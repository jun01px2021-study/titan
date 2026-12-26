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
import { type KeyboardEvent, useState } from "react";
import { useStoredValue } from "@/hooks/use-stored-value";
import { padCode } from "./format";
import { CODES_IN_BLOCK, codeAfterKey, tabStop } from "./safe-codes-keys";

const BLOCKS = Array.from({ length: 10 }, (_, i) => i);
/** The first digit on show, for after Back or a reload. */
const BLOCK_KEY = "titan-arcade:safe:codes";

/** How many codes stand in one row: the room decides. */
function columnsOf(list: HTMLElement): number {
	const codes = Array.from(list.children) as HTMLElement[];
	const second = codes.findIndex((c) => c.offsetTop !== codes[0]?.offsetTop);
	return second < 1 ? codes.length : second;
}

/**
 * Every code, a thousand at a time. Picking one puts it on the wheels. The
 * codes are one stop for the Tab key; the arrow keys move between them.
 */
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
	const [stored, setStored] = useStoredValue(BLOCK_KEY);
	const block = BLOCKS.find((b) => String(b) === stored) ?? 0;
	const first = block * CODES_IN_BLOCK;
	const [at, setAt] = useState<number | null>(null);
	const stop = tabStop({ at, chosen, first, taken });
	const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		const list = event.currentTarget.parentElement;
		if (stop === null || !list) {
			return;
		}
		const next = codeAfterKey({
			columns: columnsOf(list),
			first,
			from: stop,
			key: event.key,
			taken,
		});
		if (next === null) {
			return;
		}
		event.preventDefault();
		setAt(next);
		(list.children[next - first] as HTMLElement | undefined)?.focus();
	};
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
							onClick={() => setStored(String(b))}
							type="button"
							variant={b === block ? "default" : "outline"}
						>
							{b}
						</Button>
					))}
				</fieldset>
				<section
					aria-label="Codes. The arrow keys move between them."
					className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1 overflow-y-auto rounded-lg p-1"
				>
					{Array.from({ length: CODES_IN_BLOCK }, (_, i) => {
						const code = first + i;
						const used = taken.has(code);
						return (
							<button
								aria-pressed={code === chosen}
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
								onFocus={() => setAt(code)}
								onKeyDown={onKeyDown}
								tabIndex={code === stop ? 0 : -1}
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
