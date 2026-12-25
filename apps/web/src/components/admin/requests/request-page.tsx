import type { TicketThread } from "@hype/contracts/support";
import { buttonVariants } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { adminTicketPath } from "@/components/support/format";
import { load } from "@/components/support/server-api";
import { StaffConversation } from "@/components/support/staff-conversation";
import { StaffDenied } from "@/components/support/staff-denied";
import { parseRouteNumber } from "@/lib/route-params";

/**
 * One request that left the support tickets (mod+, #1629), with its
 * conversation, under its own section `path`. A number of another section
 * goes to that section's page.
 */
export async function RequestPage({
	back,
	params,
	path,
}: {
	/** The list the page belongs to. */
	back: { href: Route; label: string };
	params: Promise<{ number: string }>;
	path: string;
}) {
	const n = parseRouteNumber((await params).number);
	if (n === null) {
		notFound();
	}
	const here = `${path}/${n}`;
	await requireAdminRole("mod", here);
	const res = await load<TicketThread>(`/api/support/admin/tickets/${n}`);
	if (!res.ok && res.status === 404) {
		notFound();
	}
	if (res.ok && res.data.ticket.section !== here) {
		redirect((res.data.ticket.section ?? adminTicketPath(n)) as Route);
	}
	return (
		<StaffPage title={res.ok ? `#${n} ${res.data.ticket.subject}` : `#${n}`}>
			<Link
				className={buttonVariants({
					className: "-ml-2 w-fit",
					size: "sm",
					variant: "ghost",
				})}
				href={back.href}
			>
				<ArrowLeftIcon /> {back.label}
			</Link>
			{res.ok ? (
				<StaffConversation number={n} />
			) : (
				<StaffDenied status={res.status} />
			)}
		</StaffPage>
	);
}
