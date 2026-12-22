"use client";

import type { MeTwoStep } from "@hype/contracts/two-step";
import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useMe } from "@/hooks/use-me";
import { formatDate } from "@/lib/format";

import { TwoStepShield } from "./shield";

/** Where the setup lives. */
const SECURITY_HREF = "/settings/security" as Route;
const CHECK_HREF = "/two-step?next=/admin" as Route;
/** These pages say it themselves. */
const OWN_PAGES: readonly string[] = ["/settings/security", "/two-step"];

interface Notice {
	action: string;
	href: Route;
	text: string;
	title: string;
}

/** What the banner says; null while there is nothing to do. */
function noticeOf({ enforceAt, state }: MeTwoStep): Notice | null {
	switch (state) {
		case "notice":
			return {
				action: "Set it up",
				href: SECURITY_HREF,
				text: "Use an authenticator app or a passkey. It takes about two minutes. Without it the staff console closes that day.",
				title: enforceAt
					? `Set up two-step sign-in before ${formatDate(enforceAt)}`
					: "Set up two-step sign-in",
			};
		case "setup":
			return {
				action: "Set it up",
				href: SECURITY_HREF,
				text: "Set up an authenticator app or a passkey to open it. If your time to set it up is over, an owner has to allow it first. The rest of the site works as before.",
				title: "The staff console is closed for you",
			};
		case "confirm":
			return {
				action: "Confirm",
				href: CHECK_HREF,
				text: "Staff tools open after your second step, once per sign-in.",
				title: "Confirm it's you to use staff tools",
			};
		default:
			return null;
	}
}

/**
 * The banner on top of every page for a staff member whose second step
 * (#484) is still to come. Nobody else gets it.
 */
export function StaffTwoStepNotice() {
	const pathname = usePathname();
	const gate = useMe().data?.twoStep;
	const notice = gate ? noticeOf(gate) : null;
	if (!notice || OWN_PAGES.includes(pathname)) {
		return null;
	}
	return (
		<section
			aria-label="Two-step sign-in"
			className="mx-4 mt-4 flex flex-col gap-3 rounded-xl bg-warning/15 p-3 sm:flex-row sm:items-center sm:p-4 md:mx-6"
		>
			<div className="flex min-w-0 flex-1 items-start gap-3">
				<TwoStepShield className="h-10 w-9" state="off" />
				<div className="min-w-0 space-y-0.5">
					<p className="font-semibold text-sm">{notice.title}</p>
					<p className="text-sm">{notice.text}</p>
				</div>
			</div>
			<Link
				className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
				href={notice.href}
			>
				{notice.action}
			</Link>
		</section>
	);
}

/**
 * What a staff member without a second step sees instead of the staff
 * console: why, how long it takes, and the way there.
 */
export function StaffTwoStepBlocked() {
	return (
		<div className="flex min-h-[70svh] flex-col items-center justify-center gap-5 px-4 py-12 text-center">
			<TwoStepShield className="h-28 w-[6.2rem]" state="off" />
			<div className="space-y-2">
				<p className="text-muted-foreground text-sm">Staff console</p>
				<h1 className="text-balance font-display font-extrabold text-[clamp(1.75rem,8.6vw,2.5rem)] uppercase leading-[0.95]">
					Closed until you set up two-step sign-in
				</h1>
			</div>
			<p className="max-w-md text-balance text-sm">
				Staff can ban players and change items and credits. Someone who gets
				into your Steam account could do the same. So every staff account needs
				a second step: an authenticator app on your phone, or a passkey. Setting
				it up takes about two minutes.
			</p>
			<div className="flex flex-wrap items-center justify-center gap-2">
				<Link
					className={cn(
						buttonVariants(),
						"h-11 rounded-full bg-brand px-5 font-bold text-[15px] text-brand-foreground hover:bg-brand/90"
					)}
					href={SECURITY_HREF}
				>
					Set up two-step sign-in
				</Link>
				<Link className={buttonVariants({ variant: "ghost" })} href="/">
					Back to the site
				</Link>
			</div>
			<p className="max-w-md text-muted-foreground text-xs">
				If your time to set it up is over, an owner has to allow it first. Your
				role and everything else on the site are unchanged. The console opens
				again as soon as it is on.
			</p>
		</div>
	);
}
