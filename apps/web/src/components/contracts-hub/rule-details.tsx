"use client";

import { Button } from "@hype/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { RuleDisclosure } from "./rule-disclosure";
import type { HubContract } from "./types";

/**
 * The last row of a contract: "How this is counted" and, beside it, what can
 * still be done with it. The rule opens under the row on a computer or
 * tablet, and in a drawer from the bottom on a phone, so a long rule never
 * pushes the next card off the screen (#1667).
 */
export function RuleDetails({
	contract,
	className,
	children,
}: {
	contract: HubContract;
	className?: string;
	children?: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const words =
		contract.tasks.length === 1
			? "How this is counted"
			: "How tasks are counted";
	return (
		<Collapsible>
			<div
				className={cn(
					"flex items-center justify-between gap-2 border-t px-2 py-1.5",
					className
				)}
			>
				<CollapsibleTrigger
					render={
						<Button
							className="group text-muted-foreground max-md:hidden"
							size="sm"
							variant="ghost"
						/>
					}
				>
					{words}
					<ChevronDownIcon className="transition-transform group-data-[panel-open]:rotate-180 motion-reduce:transition-none" />
				</CollapsibleTrigger>
				<Button
					className="text-muted-foreground md:hidden"
					onClick={() => setOpen(true)}
					size="sm"
					variant="ghost"
				>
					{words}
				</Button>
				{children}
			</div>
			<CollapsibleContent className="max-md:hidden">
				<RuleDisclosure contract={contract} />
			</CollapsibleContent>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{words}</DialogTitle>
					</DialogHeader>
					<RuleDisclosure contract={contract} />
				</DialogContent>
			</Dialog>
		</Collapsible>
	);
}
