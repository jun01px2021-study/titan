import { CARD_DESIGNER_POSITION } from "@hype/contracts/card-designers";
import type { SponsorshipReview } from "@hype/contracts/creator";
import {
	applicationCategory,
	STAFF_POSITIONS,
} from "@hype/contracts/staff-applications";
import type { TicketThread } from "@hype/contracts/support";
import { buttonVariants } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { CardDesignerReviewPanel } from "@/components/support/card-designer-review";
import { ReportReviewPanel } from "@/components/support/report-review";
import { ReportedCommentPanel } from "@/components/support/reported-comment";
import { load } from "@/components/support/server-api";
import { SponsorshipReviewPanel } from "@/components/support/sponsorship-review";
import { StaffDenied } from "@/components/support/staff-denied";
import { TicketGithubPanel } from "@/components/support/ticket-github";
import { TicketReplyBox } from "@/components/support/ticket-reply-box";
import { TicketThreadView } from "@/components/support/ticket-thread";

export const metadata: Metadata = { title: "Ticket" };

const isSponsorship = ({ ticket }: TicketThread) =>
	ticket.ref?.type === "sponsorship" ||
	ticket.category === "Sponsorship Request";

const isCardDesigner = ({ ticket }: TicketThread) =>
	(ticket.ref?.type === "application" &&
		ticket.ref.id === CARD_DESIGNER_POSITION) ||
	ticket.category === applicationCategory(CARD_DESIGNER_POSITION);

const isApplication = ({ ticket }: TicketThread) =>
	ticket.ref?.type === "application" ||
	STAFF_POSITIONS.some((p) => applicationCategory(p) === ticket.category);

/**
 * A sponsorship's ticket opens its page in /admin/sponsorships (#1363);
 * `?thread=1` (the link from that page) shows the conversation here.
 */
async function sponsorshipPage(n: number): Promise<string | null> {
	const res = await load<SponsorshipReview>(
		`/api/support/admin/tickets/${n}/sponsorship`
	);
	return res.ok ? `/admin/sponsorships/${res.data.id}` : null;
}

/** Same for a staff application's ticket: /admin/applications (#1363). */
async function applicationPage(n: number): Promise<string | null> {
	const res = await load<{ id: string }>(
		`/api/admin/applications/by-ticket/${n}`
	);
	return res.ok ? `/admin/applications/${res.data.id}` : null;
}

export default async function AdminTicketPage({
	params,
	searchParams,
}: {
	params: Promise<{ number: string }>;
	searchParams: Promise<{ thread?: string }>;
}) {
	const n = Number.parseInt((await params).number, 10);
	if (!(n > 0)) {
		notFound();
	}
	const res = await load<TicketThread>(`/api/support/admin/tickets/${n}`);
	if (!res.ok && res.status === 404) {
		notFound();
	}
	// Tickets with their own staff section (bug reports, #1363) open there.
	if (res.ok && res.data.ticket.section) {
		redirect(res.data.ticket.section as Route);
	}
	if (res.ok && isSponsorship(res.data) && !(await searchParams).thread) {
		const to = await sponsorshipPage(n);
		if (to) {
			redirect(to as Route);
		}
	}
	if (res.ok && isApplication(res.data) && !(await searchParams).thread) {
		const to = await applicationPage(n);
		if (to) {
			redirect(to as Route);
		}
	}
	return (
		<PageContainer className="max-w-4xl">
			<Link
				className={buttonVariants({
					className: "mb-3 -ml-2",
					size: "sm",
					variant: "ghost",
				})}
				href="/admin/support/tickets"
			>
				<ArrowLeftIcon /> Support tickets
			</Link>
			{res.ok ? (
				<>
					<PageHeader title={res.data.ticket.subject} />
					{isSponsorship(res.data) ? (
						<div className="mb-6">
							<SponsorshipReviewPanel
								number={res.data.ticket.number}
								owner={res.data.ticket.owner.name}
							/>
						</div>
					) : null}
					{isCardDesigner(res.data) ? (
						<div className="mb-6">
							<CardDesignerReviewPanel
								number={res.data.ticket.number}
								owner={res.data.ticket.owner.name}
							/>
						</div>
					) : null}
					{isSponsorship(res.data) || isCardDesigner(res.data) ? null : (
						<>
							<ReportReviewPanel
								number={res.data.ticket.number}
								owner={res.data.ticket.owner.name}
							/>
							<ReportedCommentPanel
								number={res.data.ticket.number}
								refType={res.data.ticket.ref?.type}
								status={res.data.ticket.status}
							/>
						</>
					)}
					{res.data.ticket.github ? (
						<TicketGithubPanel
							github={res.data.ticket.github}
							number={res.data.ticket.number}
						/>
					) : null}
					<TicketThreadView thread={res.data} />
					<div className="mt-6">
						<TicketReplyBox
							mode="staff"
							number={res.data.ticket.number}
							status={res.data.ticket.status}
						/>
					</div>
				</>
			) : (
				<StaffDenied status={res.status} />
			)}
		</PageContainer>
	);
}
