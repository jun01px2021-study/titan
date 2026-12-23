"use client";

// The settings most missions leave alone (#1618): out of the way until they
// are wanted, opened in place, with how many of them are set. It stays open
// for the next robot, tank or squad once it is opened.

import { Button } from "@hype/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useStoredValue } from "@/hooks/use-stored-value";

import { OptionIcon } from "./options/look";

export function Advanced({
	children,
	count,
	kind,
}: {
	children: ReactNode;
	/** How many of the settings inside are set. */
	count: number;
	/** What the settings are for: each remembers whether it is open. */
	kind: "robot" | "squad" | "tank";
}) {
	const [stored, setStored] = useStoredValue(
		`titan:mission-maker:advanced:${kind}`
	);
	return (
		<Collapsible
			className="grid min-w-0"
			data-advanced={kind}
			onOpenChange={(open) => setStored(open ? "1" : null)}
			open={stored === "1"}
		>
			<CollapsibleTrigger
				render={
					<Button
						className="group/advanced h-11 justify-self-start pl-1.5"
						variant="outline"
					/>
				}
			>
				<OptionIcon group="attributes" />
				Advanced
				{count > 0 ? (
					<span className="rounded-full bg-brand/30 px-1.5 text-xs tabular-nums">
						{count}
						<span className="sr-only"> set</span>
					</span>
				) : null}
				<ChevronDownIcon
					className="transition-transform group-data-panel-open/advanced:rotate-180"
					data-icon="inline-end"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="grid min-w-0 gap-6 pt-5">{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
