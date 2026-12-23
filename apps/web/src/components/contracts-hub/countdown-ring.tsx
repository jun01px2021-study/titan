import { shareLeft } from "@hype/contracts/contract-time";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import { displayState, ms } from "./hub-model";
import { spanText } from "./hub-words";
import type { HubContract } from "./types";

const RADIUS = 44;
const ROUND = 2 * Math.PI * RADIUS;
/** Less of the time limit left than this turns the ring to its warning. */
const SHORT = 0.15;

interface Dial {
	/** For screen readers, where the ring is one picture. */
	label: string;
	share: number;
	tone: string;
	words: ReactNode;
}

function Words({ big, small }: { big: string; small: string }) {
	return (
		<>
			<span className="text-balance font-display font-extrabold text-xl uppercase tabular-nums leading-none sm:text-2xl">
				{big}
			</span>
			<span className="text-muted-foreground text-xs">{small}</span>
		</>
	);
}

function dialOf(contract: HubContract, nowMs: number): Dial {
	const state = displayState(contract, nowMs);
	const end = ms(contract.deadline);
	if (state === "ready") {
		return {
			label: "Finished",
			share: 1,
			tone: "text-success",
			words: <CheckIcon aria-hidden="true" className="size-14 stroke-[3]" />,
		};
	}
	if (end === null) {
		return {
			label: "No time limit",
			share: 1,
			tone: "text-success",
			words: <Words big="No" small="time limit" />,
		};
	}
	if (state === "late") {
		const grace = ms(contract.graceEndsAt) ?? nowMs;
		const left = spanText(grace - nowMs);
		return {
			label: `Late, ${left} until the late fee`,
			share: shareLeft(end, grace, nowMs),
			tone: "text-destructive",
			words: <Words big={left} small="until the fee" />,
		};
	}
	const share = shareLeft(ms(contract.startedAt), end, nowMs);
	const left = spanText(end - nowMs);
	return {
		label: `${left} left`,
		share,
		tone: share < SHORT ? "text-warning" : "text-success",
		words: <Words big={left} small="left" />,
	};
}

/**
 * The time left of the contract the player holds, as a ring that empties: a
 * check once it is finished, the time until the late fee once it is late.
 */
export function CountdownRing({
	contract,
	nowMs,
	className,
}: {
	contract: HubContract;
	nowMs: number;
	className?: string;
}) {
	const { label, share, tone, words } = dialOf(contract, nowMs);
	return (
		<div
			aria-label={label}
			className={cn(
				"relative grid size-32 shrink-0 place-items-center sm:size-40",
				tone,
				className
			)}
			role="img"
		>
			<svg
				aria-hidden="true"
				className="absolute inset-0 size-full -rotate-90"
				focusable="false"
				viewBox="0 0 100 100"
			>
				<circle
					className="stroke-tint-strong"
					cx="50"
					cy="50"
					fill="none"
					r={RADIUS}
					strokeWidth="8"
				/>
				<circle
					className="stroke-current"
					cx="50"
					cy="50"
					fill="none"
					r={RADIUS}
					strokeDasharray={`${ROUND * share} ${ROUND}`}
					strokeWidth="8"
				/>
			</svg>
			<span
				className={cn(
					"relative flex max-w-[70%] flex-col items-center gap-1 text-center",
					tone === "text-success" && label !== "Finished" && "text-foreground"
				)}
			>
				{words}
			</span>
		</div>
	);
}
