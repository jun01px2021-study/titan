"use client";

import { Button } from "@hype/ui/components/button";
import { type ReactNode, useState } from "react";

import type { HubContract } from "./types";

/** Finished contracts shown before "Show all". */
const SHOWN = 6;

/** Everything done on a tab, dimmed, each with when it was claimed. */
export function CompletedContracts({
	children,
	list,
}: {
	/** Draws the cards of the contracts it gets. */
	children: (list: HubContract[]) => ReactNode;
	list: HubContract[];
}) {
	const [all, setAll] = useState(false);
	if (list.length === 0) {
		return null;
	}
	return (
		<section aria-labelledby="completed-contracts" className="space-y-4">
			<h2
				className="rounded-2xl bg-tint px-4 py-3 text-center font-display font-extrabold text-xl uppercase leading-none"
				id="completed-contracts"
			>
				Completed
			</h2>
			<div className="opacity-75 transition-opacity focus-within:opacity-100 hover:opacity-100 motion-reduce:transition-none">
				{children(all ? list : list.slice(0, SHOWN))}
			</div>
			{all || list.length <= SHOWN ? null : (
				<div className="text-center">
					<Button onClick={() => setAll(true)} size="sm" variant="outline">
						Show all {list.length}
					</Button>
				</div>
			)}
		</section>
	);
}
