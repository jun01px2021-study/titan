"use client";

import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@hype/ui/components/command";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { selectTriggerClass } from "@hype/ui/components/select";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { useState } from "react";

import { countLabel } from "@/lib/format";

import { nameOptions } from "./name-options";

/**
 * A text field with a list of known names: pick one, or type another one. A
 * menu with a search box on a computer, a drawer on a phone. The browser's own
 * list for this (`<datalist>`) looks like nothing else here and is hard to use
 * on a phone. For a fixed list use `OptionSelect`.
 */
export function NamePicker({
	id,
	label,
	maxLength,
	names,
	onPick,
	placeholder,
	search,
	value,
	...invalid
}: {
	"aria-describedby"?: string;
	"aria-invalid"?: true;
	/** Of the button, for the field's label. */
	id: string;
	/** What is picked ("Map"), the drawer's title. */
	label: string;
	maxLength?: number;
	names: readonly string[];
	onPick: (name: string) => void;
	/** On the button while nothing is picked. */
	placeholder: string;
	/** The search box's hint. */
	search: string;
	value: string;
}) {
	const [open, setOpen] = useState(false);
	const [text, setText] = useState("");
	const { free, more, names: shown } = nameOptions(names, text);

	const change = (next: boolean) => {
		setOpen(next);
		if (next) {
			// A name that is not in the list opens ready to be corrected.
			setText(names.includes(value) ? "" : value);
		}
	};
	const pick = (name: string) => {
		setOpen(false);
		onPick(name);
	};

	return (
		<PopoverSheet
			align="start"
			className="w-(--anchor-width) min-w-72 gap-0 p-0"
			label={
				<>
					<span className="min-w-0 flex-1 truncate text-left">
						{value || placeholder}
					</span>
					<ChevronDownIcon aria-hidden className="text-muted-foreground" />
				</>
			}
			onOpenChange={change}
			open={open}
			title={label}
			trigger={
				<button
					{...invalid}
					className={cn(selectTriggerClass, "w-full")}
					data-placeholder={value ? undefined : ""}
					data-size="default"
					id={id}
					type="button"
				/>
			}
		>
			{(sheet) => (
				<Command
					className="min-h-0 flex-1 bg-transparent"
					label={label}
					shouldFilter={false}
				>
					<CommandInput
						aria-label={search}
						maxLength={maxLength}
						onValueChange={setText}
						placeholder={search}
						value={text}
					/>
					<CommandList
						className={sheet ? "max-h-none flex-1" : "max-h-[min(20rem,45dvh)]"}
						data-sheet-body=""
					>
						<CommandEmpty>Type a name to use it.</CommandEmpty>
						<CommandGroup>
							{shown.map((name) => (
								<CommandItem
									data-checked={name === value}
									key={name}
									onSelect={() => pick(name)}
									value={`name ${name}`}
								>
									<span className="wrap-anywhere min-w-0">{name}</span>
								</CommandItem>
							))}
							{free ? (
								<CommandItem onSelect={() => pick(free)} value={`use ${free}`}>
									<span className="wrap-anywhere min-w-0">Use "{free}"</span>
								</CommandItem>
							) : null}
						</CommandGroup>
						{more > 0 ? (
							<p className="px-4 pb-3 text-muted-foreground text-xs">
								{countLabel(more, "more name")}. Type to find them.
							</p>
						) : null}
					</CommandList>
				</Command>
			)}
		</PopoverSheet>
	);
}
