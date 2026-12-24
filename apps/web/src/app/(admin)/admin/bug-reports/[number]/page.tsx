import { hasRole } from "@hype/auth/role-rank";
import type { BugReportDetail } from "@hype/contracts/bug-reports";
import type { TicketThread } from "@hype/contracts/support";
import { buttonVariants } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BugReportDetailView } from "@/components/admin/bug-reports/bug-report-detail";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { ReportReviewPanel } from "@/components/support/report-review";
import { load } from "@/components/support/server-api";
import { StaffDenied } from "@/components/support/staff-denied";
import { TicketGithubPanel } from "@/components/support/ticket-github";
import { TicketReplyBox } from "@/components/support/ticket-reply-box";
import { TicketThreadView } from "@/components/support/ticket-thread";

export const metadata: Metadata = { title: "Bug report" };

/** The conversation with the reporter: review, GitHub, replies. */
function Conversation({ thread }: { thread: TicketThread }) {
	const { ticket } = thread;
	return (
		<>
			<ReportReviewPanel number={ticket.number} owner={ticket.owner.name} />
			{ticket.github ? (
				<TicketGithubPanel
					github={ticket.github}
					number={ticket.number}
					open={ticket.status !== 0}
				/>
			) : null}
			<TicketThreadView thread={thread} />
			<TicketReplyBox
				mode="staff"
				number={ticket.number}
				status={ticket.status}
			/>
		</>
	);
}

/** One bug report (mod+; delete: admin) and its conversation. */
export default async function BugReportPage({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	const n = Number.parseInt((await params).number, 10);
	if (!(n > 0)) {
		notFound();
	}
	const me = await requireAdminRole("mod", `/admin/bug-reports/${n}`);
	const [res, thread] = await Promise.all([
		load<BugReportDetail>(`/api/support/admin/bug-reports/${n}`),
		load<TicketThread>(`/api/support/admin/tickets/${n}`),
	]);
	if (!res.ok && res.status === 404) {
		notFound();
	}
	return (
		<StaffPage title={res.ok ? `#${n} ${res.data.subject}` : "Bug report"}>
			<Link
				className={buttonVariants({
					className: "-ml-2 w-fit",
					size: "sm",
					variant: "ghost",
				})}
				href="/admin/bug-reports"
			>
				<ArrowLeftIcon /> Bug reports
			</Link>
			{res.ok ? (
				<BugReportDetailView
					canDelete={hasRole(me.user.role, "admin")}
					initial={res.data}
				/>
			) : (
				<StaffDenied status={res.status} />
			)}
			{res.ok && thread.ok ? <Conversation thread={thread.data} /> : null}
		</StaffPage>
	);
}
