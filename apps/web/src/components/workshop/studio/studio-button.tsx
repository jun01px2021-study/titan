"use client";

import { Button } from "@hype/ui/components/button";
import { WandSparklesIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import type { StudioResult, StudioTool } from "./studio-types";

/** The studio is a chunk of its own: it loads when it is first opened. */
const StudioDialog = dynamic(
	() => import("./studio-dialog").then((module) => module.StudioDialog),
	{ ssr: false }
);

/** Opens the Workshop studio (#468) and hands back what it made. */
export function StudioButton({
	hint,
	itemType = "",
	label,
	onDone,
	tool,
}: {
	hint: string;
	/** The sprite's item type: it says which preview fits. */
	itemType?: string;
	label: string;
	onDone: (result: StudioResult) => void;
	tool: StudioTool;
}) {
	const [open, setOpen] = useState(false);
	const [wanted, setWanted] = useState(false);
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-tint p-3">
			<p className="min-w-0 flex-1 basis-56 text-muted-foreground text-xs">
				{hint}
			</p>
			<Button
				onClick={() => {
					setWanted(true);
					setOpen(true);
				}}
				size="sm"
				type="button"
				variant="outline"
			>
				<WandSparklesIcon aria-hidden />
				{label}
			</Button>
			{wanted ? (
				<StudioDialog
					itemType={itemType}
					onDone={(result) => {
						setOpen(false);
						onDone(result);
					}}
					onOpenChange={setOpen}
					open={open}
					tool={tool}
				/>
			) : null}
		</div>
	);
}
