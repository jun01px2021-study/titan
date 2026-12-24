"use client";

import { EVENT_RATING_MAX } from "@hype/contracts/event-feedback-limits";
import { cn } from "@hype/ui/lib/utils";
import { StarIcon } from "lucide-react";
import { useId } from "react";

import { countLabel } from "@/lib/format";

const STARS = Array.from({ length: EVENT_RATING_MAX }, (_, i) => i + 1);

/** Pick 1 to 5 stars: a radio group, so the arrow keys work. 0 = none picked. */
export function StarInput({
	label,
	onChange,
	value,
}: {
	label: string;
	onChange: (stars: number) => void;
	value: number;
}) {
	const name = useId();
	return (
		<fieldset>
			<legend className="sr-only">{label}</legend>
			<div className="-ml-2 flex">
				{STARS.map((stars) => (
					<label
						className="relative flex size-11 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-tint has-focus-visible:ring-2 has-focus-visible:ring-ring"
						key={stars}
					>
						<input
							checked={value === stars}
							className="sr-only"
							name={name}
							onChange={() => onChange(stars)}
							type="radio"
							value={stars}
						/>
						<StarIcon
							aria-hidden
							className={cn(
								"size-7 fill-current",
								stars <= value ? "text-brand-text" : "text-muted-foreground/35"
							)}
						/>
						<span className="sr-only">{countLabel(stars, "star")}</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}
