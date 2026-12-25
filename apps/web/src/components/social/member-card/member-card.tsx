"use client";

import { padMemberNumber } from "@hype/contracts/member-card";
import { cn } from "@hype/ui/lib/utils";
import { type CSSProperties, useRef } from "react";

import { useCardTilt } from "@/components/items/brand-cards/use-card-tilt";
import type { NumberedCard } from "./numbered";
import "@/member-card.css";

/**
 * The Titan 3 player card (#967): brushed metal (gold for #1 to #100, silver
 * to #1000, steel after) with the number pressed into it, the plain name
 * bottom left and the role bottom right. It turns toward the pointer or the
 * phone's tilt and catches the light (use-card-tilt.ts, member-card.css);
 * still for reduced motion and the Quiet look.
 */
export function MemberCard({
	card,
	className,
}: {
	card: NumberedCard;
	className?: string;
}) {
	const ref = useRef<HTMLDivElement>(null);
	useCardTilt(ref);
	const label = `#${padMemberNumber(card.number)}`;
	return (
		<div
			aria-label={`Titan 3 player card ${label}: ${card.name}, ${card.role}`}
			className={cn("mc", className)}
			data-finish={card.finish}
			ref={ref}
			role="img"
		>
			<div className="mc-body">
				<span aria-hidden="true" className="mc-grain" />
				<div
					aria-hidden="true"
					className="mc-face"
					style={{ "--mc-chars": label.length } as CSSProperties}
				>
					<span className="mc-top">
						<span>titan.tf</span>
						<span>Titan 3</span>
					</span>
					<span className="mc-number">{label}</span>
					<span className="mc-bottom">
						<span className="mc-name">{card.name}</span>
						<span className="mc-role">{card.role}</span>
					</span>
				</div>
				<span aria-hidden="true" className="mc-light" />
				<span aria-hidden="true" className="mc-glint" />
			</div>
		</div>
	);
}
