"use client";

import { cn } from "@hype/ui/lib/utils";

import { toast } from "@/lib/toast";
import { hexColor } from "./author-chip";
import type { Category } from "./types";

export const MAX_TAGS = 3;

/** The forum's tags as buttons, to put on a thread. */
export function TagSelect({
	categories,
	value,
	onChange,
}: {
	categories: Category[];
	value: string[];
	onChange: (ids: string[]) => void;
}) {
	const toggle = (id: string) => {
		if (value.includes(id)) {
			onChange(value.filter((v) => v !== id));
		} else if (value.length < MAX_TAGS) {
			onChange([...value, id]);
		} else {
			toast.error(`You can select up to ${MAX_TAGS} tags.`);
		}
	};
	return (
		<div className="flex flex-wrap gap-1.5">
			{categories.map((c) => {
				const active = value.includes(c.id);
				return (
					<button
						aria-pressed={active}
						className={cn(
							"inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors",
							active
								? "border-foreground bg-foreground text-background"
								: "text-muted-foreground hover:bg-tint-strong hover:text-foreground"
						)}
						key={c.id}
						onClick={() => toggle(c.id)}
						type="button"
					>
						<span
							aria-hidden
							className="size-1.5 rounded-full bg-current"
							style={
								active ? undefined : { backgroundColor: hexColor(c.color) }
							}
						/>
						{c.name}
					</button>
				);
			})}
			{categories.length === 0 ? (
				<p className="text-muted-foreground text-xs">No tags yet.</p>
			) : null}
		</div>
	);
}
