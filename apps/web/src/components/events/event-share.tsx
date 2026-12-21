"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import {
	CalendarPlusIcon,
	DownloadIcon,
	ExternalLinkIcon,
	Share2Icon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { toast } from "@/lib/toast";

import {
	type CalendarEvent,
	downloadIcs,
	googleCalendarUrl,
	outlookCalendarUrl,
} from "./calendar-links";

/** Phone width (use-mobile's breakpoint): menus open as a bottom sheet there. */
const PHONE = "(max-width: 767px)";
const watchPhone = (onChange: () => void) => {
	const mql = window.matchMedia(PHONE);
	mql.addEventListener("change", onChange);
	return () => mql.removeEventListener("change", onChange);
};
const usePhone = () =>
	useSyncExternalStore(
		watchPhone,
		() => window.matchMedia(PHONE).matches,
		() => false
	);

const ROW =
	"flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

const NEW_TAB = { rel: "noopener noreferrer", target: "_blank" } as const;

/** Google, Outlook and Apple (an .ics file): a menu, a bottom sheet on a phone. */
export function AddToCalendar({ event }: { event: CalendarEvent }) {
	const phone = usePhone();
	const [open, setOpen] = useState(false);
	const links = [
		{ href: googleCalendarUrl(event), label: "Google Calendar" },
		{ href: outlookCalendarUrl(event), label: "Outlook" },
	];
	if (phone) {
		return (
			<>
				<Button onClick={() => setOpen(true)} size="sm" variant="secondary">
					<CalendarPlusIcon /> Add to calendar
				</Button>
				<BottomSheet onOpenChange={setOpen} open={open} title="Add to calendar">
					<SheetBody className="px-2 pt-1 pb-4">
						<ul className="space-y-0.5">
							{links.map((l) => (
								<li key={l.label}>
									<a
										className={ROW}
										href={l.href}
										onClick={() => setOpen(false)}
										{...NEW_TAB}
									>
										<ExternalLinkIcon />
										{l.label}
									</a>
								</li>
							))}
							<li>
								<button
									className={ROW}
									onClick={() => {
										downloadIcs(event);
										setOpen(false);
									}}
									type="button"
								>
									<DownloadIcon />
									Apple Calendar (.ics)
								</button>
							</li>
						</ul>
					</SheetBody>
				</BottomSheet>
			</>
		);
	}
	return (
		<DropdownMenu onOpenChange={setOpen} open={open}>
			<DropdownMenuTrigger render={<Button size="sm" variant="secondary" />}>
				<CalendarPlusIcon /> Add to calendar
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="min-w-52">
				{links.map((l) => (
					<DropdownMenuItem
						key={l.label}
						render={<a href={l.href} {...NEW_TAB} />}
					>
						<ExternalLinkIcon />
						{l.label}
					</DropdownMenuItem>
				))}
				<DropdownMenuItem onClick={() => downloadIcs(event)}>
					<DownloadIcon />
					Apple Calendar (.ics)
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** The phone's share sheet where there is one, else the link copied. */
export function ShareEvent({ title, url }: { title: string; url: string }) {
	const share = async () => {
		if (typeof navigator.share === "function") {
			try {
				await navigator.share({ title, url });
			} catch {
				// The player closed the share sheet: nothing to report.
			}
			return;
		}
		try {
			await navigator.clipboard.writeText(url);
			toast.success("Link copied");
		} catch {
			toast.error("Could not copy the link. Copy it from the address bar.");
		}
	};
	return (
		<Button onClick={share} size="sm" variant="secondary">
			<Share2Icon /> Share
		</Button>
	);
}
