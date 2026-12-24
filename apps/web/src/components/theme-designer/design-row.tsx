"use client";

import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import {
	CopyIcon,
	EllipsisIcon,
	LinkIcon,
	PencilIcon,
	Trash2Icon,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { NameField } from "./name-field";

/**
 * One design in the list: open it, or rename, copy and delete it. For themes
 * (#1783) and for nameplates, frames and name styles (#1630).
 */
export function DesignRow({
	actions,
	current,
	disabled,
	full = false,
	name,
	onCopy,
	onDelete,
	onOpen,
	onRename,
	onShare,
	readOnly,
	status,
	thumb,
}: {
	/** What else the menu offers, first in it. */
	actions?: ReactNode;
	current: boolean;
	disabled: boolean;
	/** No room for a copy. */
	full?: boolean;
	name: string;
	/** Left out where a design is not copied. */
	onCopy?: () => void;
	onDelete: () => void;
	onOpen: () => void;
	onRename: (name: string) => void;
	/** Copies a link that brings the design to anyone; left out where there is none. */
	onShare?: () => void;
	/** Without Titan+ a design can only be opened and deleted. */
	readOnly: boolean;
	status: string;
	/** The design's small picture. */
	thumb: ReactNode;
}) {
	const [naming, setNaming] = useState(false);
	if (naming) {
		return (
			<li className="flex min-h-14 items-center gap-3 px-2">
				{thumb}
				<NameField
					name={name}
					onDone={(next) => {
						setNaming(false);
						if (next !== null) {
							onRename(next);
						}
					}}
				/>
			</li>
		);
	}
	return (
		<li
			className={cn(
				"flex min-h-14 items-center gap-1 rounded-xl",
				current && "bg-muted"
			)}
		>
			<button
				aria-current={current ? "true" : undefined}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60"
				disabled={disabled}
				onClick={onOpen}
				type="button"
			>
				{thumb}
				<span className="min-w-0">
					<span className="block truncate font-medium text-sm">{name}</span>
					<span className="block text-muted-foreground text-xs">{status}</span>
				</span>
			</button>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							aria-label={`More for ${name}`}
							className="size-11 lg:size-9"
							disabled={disabled}
							size="icon"
							variant="ghost"
						/>
					}
				>
					<EllipsisIcon aria-hidden="true" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					{actions}
					{readOnly ? null : (
						<>
							<DropdownMenuItem onClick={() => setNaming(true)}>
								<PencilIcon aria-hidden="true" />
								Rename
							</DropdownMenuItem>
							{onCopy ? (
								<DropdownMenuItem disabled={full} onClick={onCopy}>
									<CopyIcon aria-hidden="true" />
									Copy
								</DropdownMenuItem>
							) : null}
						</>
					)}
					{onShare ? (
						<DropdownMenuItem onClick={onShare}>
							<LinkIcon aria-hidden="true" />
							Copy link
						</DropdownMenuItem>
					) : null}
					<DropdownMenuItem onClick={onDelete} variant="destructive">
						<Trash2Icon aria-hidden="true" />
						Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</li>
	);
}
