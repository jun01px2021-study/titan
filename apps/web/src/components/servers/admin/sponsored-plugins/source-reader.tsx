"use client";

import { SPONSORED_PLUGIN_SOURCE_NOTE } from "@hype/contracts/sponsored-plugin-uploads";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@hype/ui/components/dialog";
import { useQuery } from "@tanstack/react-query";
import { CodeIcon } from "lucide-react";
import { useState } from "react";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { pluginSourceQuery } from "./review-queries";

/** Opens one source file of a sponsor's plugin; a drawer on a phone. */
export function SourceReader({
	className,
	id,
	index,
	name,
}: {
	className: string;
	id: string;
	/** The place of the file in the plugin's list. */
	index: number;
	name: string;
}) {
	const [open, setOpen] = useState(false);
	const source = useQuery(pluginSourceQuery(id, index, open));
	const { data, error } = source;
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger
				render={
					<Button
						aria-label={`Read ${name}`}
						className={className}
						type="button"
						variant="outline"
					/>
				}
			>
				<CodeIcon data-icon="inline-start" />
				Read
			</DialogTrigger>
			<DialogContent className="sm:max-w-4xl">
				<DialogHeader>
					<DialogTitle className="break-all pr-8">{name}</DialogTitle>
					<DialogDescription>{SPONSORED_PLUGIN_SOURCE_NOTE}</DialogDescription>
				</DialogHeader>
				{data ? (
					<pre
						className="overflow-x-auto rounded-lg bg-muted/50 p-3 font-mono text-xs leading-relaxed md:max-h-[65dvh] md:overflow-y-auto"
						// biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll box must take focus to scroll with the keyboard.
						tabIndex={0}
					>
						{data.text || "This file is empty."}
					</pre>
				) : null}
				{!data && error ? (
					<LoadError
						error={error}
						onRetry={() => source.refetch()}
						title="Could not load the source"
					/>
				) : null}
				{data || error ? null : (
					<SkeletonRows className="h-5 rounded" count={6} />
				)}
			</DialogContent>
		</Dialog>
	);
}
