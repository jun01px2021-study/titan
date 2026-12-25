import type { HuntView } from "@hype/contracts/hunt";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

import "./hunt.css";

/** The way to The Hunt from the seasonal events, while one runs or after the last one. */
export function HuntLink({ hunt }: { hunt: HuntView }) {
	const total = hunt.cards.length;
	const last = hunt.winner
		? `${hunt.winner.name || "A player"} won the last hunt.`
		: "Nobody won the last hunt.";
	const text =
		hunt.state === "running"
			? `Nine cards are hidden on our servers. ${hunt.found} of ${total} found so far.`
			: last;
	return (
		<Link
			className="hunt-panel mb-8 flex items-center gap-4 p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring sm:p-6"
			data-tone="red"
			href="/hunt"
		>
			<span className="min-w-0 flex-1 space-y-1">
				<span className="block font-display font-extrabold text-2xl uppercase leading-none">
					The Hunt
				</span>
				<span className="block text-pretty text-sm text-white/90">{text}</span>
			</span>
			<ArrowRightIcon aria-hidden="true" className="size-6 shrink-0" />
		</Link>
	);
}
