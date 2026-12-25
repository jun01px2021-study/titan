import type { MapRating } from "@hype/contracts/maps";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";
import { Num } from "@/components/core/num";
import { formatStars, ratingLabel } from "./format";
import "./stars.css";

/** The size of one star in rem. */
const STAR_SIZE = { lg: 1, md: 0.875, sm: 0.75 } as const;

/**
 * Five stars filled to `value` (0 to 5, fractions fill part of a star), in
 * the player's accent. Decorative: pair it with text or pass `label`.
 */
export function Stars({
	value,
	label,
	className,
	size = "md",
}: {
	value: number;
	label?: string;
	className?: string;
	size?: keyof typeof STAR_SIZE;
}) {
	const share = Math.max(0, Math.min(5, value)) / 5;
	return (
		<span
			aria-hidden={label ? undefined : true}
			aria-label={label}
			className={cn("map-stars", className)}
			role="img"
			style={
				{
					"--star": `${STAR_SIZE[size]}rem`,
					"--stars-full": `${Math.round(share * 1000) / 10}%`,
				} as CSSProperties
			}
		/>
	);
}

/**
 * Stars, average and count on one line ("4.3 (812)"), or "Not rated yet".
 * Screen readers hear one sentence: "Rated 4.3 of 5 by 812 players".
 */
export function RatingLine({
	rating,
	className,
}: {
	rating: Pick<MapRating, "average" | "count">;
	className?: string;
}) {
	if (rating.count <= 0) {
		return (
			<p className={cn("text-muted-foreground text-xs", className)}>
				Not rated yet
			</p>
		);
	}
	return (
		<p
			className={cn("flex min-w-0 items-center gap-1.5 text-xs", className)}
			title={ratingLabel(rating)}
		>
			<span className="sr-only">{ratingLabel(rating)}</span>
			<Stars size="sm" value={rating.average} />
			<span aria-hidden="true" className="font-semibold tabular-nums">
				{formatStars(rating.average)}
			</span>
			<span aria-hidden="true" className="text-muted-foreground tabular-nums">
				(<Num value={rating.count} />)
			</span>
		</p>
	);
}
