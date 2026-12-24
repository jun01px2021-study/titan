"use client";

import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import {
	CopyIcon,
	EllipsisIcon,
	LinkIcon,
	PencilIcon,
	Trash2Icon,
} from "lucide-react";
import { useRef, useState } from "react";

import { DesignThumb } from "@/components/flair/theme-scene";
import { isSubmitEnter } from "@/lib/keys";

import { DESIGN_NAME_MAX } from "./design-model";
import type { Working } from "./use-designer";

/** The name as a field: Enter or leaving it keeps, Escape does not. */
function NameField({
	name,
	onDone,
}: {
	name: string;
	/** The new name, or null when it stays. */
	onDone: (name: string | null) => void;
}) {
	const done = useRef(false);
	const finish = (next: string | null) => {
		// biome-ignore lint/suspicious/noUnnecessaryConditions: the first call sets it, a later one reads it
		if (!done.current) {
			done.current = true;
			onDone(next);
		}
	};
	return (
		<Input
			aria-label="Name of the design"
			className="h-10 min-w-0 flex-1"
			defaultValue={name}
			maxLength={DESIGN_NAME_MAX}
			onBlur={(event) => finish(event.target.value)}
			onKeyDown={(event) => {
				if (isSubmitEnter(event)) {
					finish(event.currentTarget.value);
				} else if (event.key === "Escape") {
					// Only the field closes, not the list around it.
					event.stopPropagation();
					finish(null);
				}
			}}
			ref={(input) => input?.focus()}
		/>
	);
}

/** One design in the list: open it, or rename, copy and delete it. */
export function DesignRow({
	current,
	design,
	disabled,
	full,
	onCopy,
	onDelete,
	onOpen,
	onRename,
	onShare,
	readOnly,
	status,
}: {
	current: boolean;
	design: Working;
	disabled: boolean;
	/** No room for a copy. */
	full: boolean;
	onCopy: () => void;
	onDelete: () => void;
	onOpen: () => void;
	onRename: (name: string) => void;
	/** Copies a link that brings the design to anyone. */
	onShare: () => void;
	/** Without Titan+ a design can only be opened and deleted. */
	readOnly: boolean;
	status: string;
}) {
	const [naming, setNaming] = useState(false);
	const thumb = (
		<DesignThumb
			className="h-10 w-16 shrink-0 rounded-md"
			scene={design.look.scene}
		/>
	);
	if (naming) {
		return (
			<li className="flex min-h-14 items-center gap-3 px-2">
				{thumb}
				<NameField
					name={design.name}
					onDone={(name) => {
						setNaming(false);
						if (name !== null) {
							onRename(name);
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
					<span className="block truncate font-medium text-sm">
						{design.name}
					</span>
					<span className="block text-muted-foreground text-xs">{status}</span>
				</span>
			</button>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							aria-label={`More for ${design.name}`}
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
					{readOnly ? null : (
						<>
							<DropdownMenuItem onClick={() => setNaming(true)}>
								<PencilIcon aria-hidden="true" />
								Rename
							</DropdownMenuItem>
							<DropdownMenuItem disabled={full} onClick={onCopy}>
								<CopyIcon aria-hidden="true" />
								Copy
							</DropdownMenuItem>
						</>
					)}
					<DropdownMenuItem onClick={onShare}>
						<LinkIcon aria-hidden="true" />
						Copy link
					</DropdownMenuItem>
					<DropdownMenuItem onClick={onDelete} variant="destructive">
						<Trash2Icon aria-hidden="true" />
						Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</li>
	);
}
