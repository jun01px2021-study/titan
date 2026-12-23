"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import {
	type ComponentProps,
	cloneElement,
	Fragment,
	type ReactElement,
	type ReactNode,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";

/** One row of an actions menu. */
export interface MenuAction {
	/** Red: it deletes or removes. */
	destructive?: boolean;
	disabled?: boolean;
	/** The name of the group it starts, over it ("Move under…"). */
	heading?: string;
	/** One of the site's own pages (opens in this tab) instead of `onSelect`. */
	href?: string;
	icon: ReactNode;
	id: string;
	label: ReactNode;
	onSelect?: () => void;
	/** Starts a group: a line before it in the drop menu, a gap on phones. */
	section?: boolean;
}

interface ActionMenuProps {
	actions: MenuAction[];
	/** Drop menu width and the like (wider screens). */
	className?: string;
	/** The sheet's heading on phones ("Post actions"). */
	title: string;
	/** The button that opens it; the stand-in LazyMenu drew is the same one. */
	trigger: ReactElement<ComponentProps<"button">>;
}

/** Phones: the site's mobile breakpoint (as feed-filter-menu.tsx). */
const PHONE = "(max-width: 767px)";
const onPhoneChange = (notify: () => void) => {
	const query = window.matchMedia(PHONE);
	query.addEventListener("change", notify);
	return () => query.removeEventListener("change", notify);
};

const HEADING = "font-semibold text-muted-foreground text-xs";

const ROW =
	"flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

function SheetMenu({ actions, title, trigger }: ActionMenuProps) {
	const [open, setOpen] = useState(true);
	const button = useRef<HTMLButtonElement>(null);
	return (
		<>
			{cloneElement(trigger, {
				"aria-expanded": open,
				"aria-haspopup": "dialog",
				onClick: () => setOpen(true),
				ref: button,
			})}
			<BottomSheet
				className="max-h-fit"
				finalFocus={button}
				onOpenChange={setOpen}
				open={open}
				title={title}
			>
				<SheetBody className="flex-auto px-2 pt-2 pb-4">
					{actions.map((action, i) => {
						const className = cn(
							ROW,
							action.section && i > 0 && "mt-2",
							action.destructive && "text-destructive"
						);
						const content = (
							<>
								{action.icon}
								<span className="min-w-0 flex-1 truncate">{action.label}</span>
							</>
						);
						return (
							<Fragment key={action.id}>
								{action.heading ? (
									<p className={cn(HEADING, "px-3 pt-3 pb-1")}>
										{action.heading}
									</p>
								) : null}
								{action.href ? (
									<Link
										className={className}
										href={action.href as Route}
										onClick={() => setOpen(false)}
									>
										{content}
									</Link>
								) : (
									<button
										className={className}
										disabled={action.disabled}
										onClick={() => {
											setOpen(false);
											action.onSelect?.();
										}}
										type="button"
									>
										{content}
									</button>
								)}
							</Fragment>
						);
					})}
				</SheetBody>
			</BottomSheet>
		</>
	);
}

function DropMenu({ actions, className, trigger }: ActionMenuProps) {
	return (
		<DropdownMenu defaultOpen>
			<DropdownMenuTrigger render={trigger} />
			<DropdownMenuContent align="end" className={cn("w-48", className)}>
				{actions.map((action, i) => (
					<Fragment key={action.id}>
						{action.section && i > 0 ? <DropdownMenuSeparator /> : null}
						{action.heading ? (
							<p className={cn(HEADING, "px-1.5 pt-2 pb-1")}>
								{action.heading}
							</p>
						) : null}
						<DropdownMenuItem
							disabled={action.disabled}
							onClick={action.onSelect}
							render={
								action.href ? <Link href={action.href as Route} /> : undefined
							}
							variant={action.destructive ? "destructive" : "default"}
						>
							{action.icon}
							<span className="min-w-0 truncate">{action.label}</span>
						</DropdownMenuItem>
					</Fragment>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * An actions menu, already open: a drop menu, on phones a bottom sheet (half
 * the screen at most, its list scrolls inside). Meant as a LazyMenu popup
 * (./lazy-menu.tsx), which mounts it on the trigger's first press.
 */
export function ActionMenu(props: ActionMenuProps) {
	const phone = useSyncExternalStore(
		onPhoneChange,
		() => window.matchMedia(PHONE).matches,
		() => false
	);
	return phone ? <SheetMenu {...props} /> : <DropMenu {...props} />;
}
