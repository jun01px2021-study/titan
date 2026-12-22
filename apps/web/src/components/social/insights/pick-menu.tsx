"use client";

// A small "Label ▾" menu that picks one of a few values (insights filters,
// reply sort, activity sort). A dropdown on a computer, a bottom sheet (half
// the screen at most) on a phone.
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ROW_BUTTON, ROW_TEXT } from "@/components/social/action-row";
import { TAP_AREA } from "@/lib/tap-area";

const ROW =
	"flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

export function PickMenu<T extends string>({
	title,
	value,
	labels,
	onChange,
	icon,
	className,
	align = "start",
	size = "xs",
}: {
	/** What is picked ("Sort replies"): the menu's heading and the button's name. */
	title: string;
	value: T;
	labels: Record<T, string>;
	onChange: (next: T) => void;
	icon?: ReactNode;
	className?: string;
	align?: "start" | "end";
	/** "row": as large as the buttons of a post's action row (#1415). */
	size?: "row" | "xs";
}) {
	const phone = useIsMobile();
	const [open, setOpen] = useState(false);
	const options = Object.keys(labels) as T[];
	const row = size === "row";
	const buttonProps = {
		"aria-label": `${title}: ${labels[value]}`,
		className: cn(
			row
				? cn(ROW_BUTTON, ROW_TEXT, "gap-1.5 px-2.5 text-foreground")
				: "gap-1 px-2 text-muted-foreground",
			TAP_AREA,
			className
		),
		size: row ? ("default" as const) : ("xs" as const),
		variant: "ghost" as const,
	};
	const face = (
		<>
			{icon}
			{labels[value]}
			<ChevronDownIcon className={row ? "size-4" : "size-3.5"} />
		</>
	);

	if (phone) {
		return (
			<>
				<Button
					{...buttonProps}
					aria-haspopup="dialog"
					onClick={() => setOpen(true)}
				>
					{face}
				</Button>
				<BottomSheet onOpenChange={setOpen} open={open} title={title}>
					<SheetBody className="px-2 pt-1 pb-4">
						<ul className="space-y-0.5">
							{options.map((option) => (
								<li key={option}>
									<button
										aria-pressed={option === value}
										className={ROW}
										onClick={() => {
											onChange(option);
											setOpen(false);
										}}
										type="button"
									>
										{labels[option]}
										{option === value ? (
											<CheckIcon aria-hidden className="size-4" />
										) : null}
									</button>
								</li>
							))}
						</ul>
					</SheetBody>
				</BottomSheet>
			</>
		);
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button {...buttonProps} />}>
				{face}
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} className="w-48 rounded-xl p-1.5">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="px-2.5">{title}</DropdownMenuLabel>
					<DropdownMenuRadioGroup
						onValueChange={(next) => onChange(next as T)}
						value={value}
					>
						{options.map((option) => (
							<DropdownMenuRadioItem closeOnClick key={option} value={option}>
								{labels[option]}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
