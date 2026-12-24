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

/** A ticket with its own staff section (#1363) opens there. */
async function openInSection(
	thread: TicketThread,
	n: number,
	showThread: boolean
) {
	if (thread.ticket.section) {
		redirect(thread.ticket.section as Route);
	}
	if (showThread) {
		return;
	}
	const to =
		(isSponsorship(thread) ? await sponsorshipPage(n) : null) ??
		(isApplication(thread) ? await applicationPage(n) : null);
	if (to) {
		redirect(to as Route);
	}
}

/** The review panels for the ticket's kind, above its conversation. */
function TicketPanels({ thread }: { thread: TicketThread }) {
	const { ticket } = thread;
	const sponsorship = isSponsorship(thread);
	const cardDesigner = isCardDesigner(thread);
	return (
		<>
			{sponsorship ? (
				<div className="mb-6">
					<SponsorshipReviewPanel
						number={ticket.number}
						owner={ticket.owner.name}
					/>
				</div>
			) : null}
			{cardDesigner ? (
				<div className="mb-6">
					<CardDesignerReviewPanel
						number={ticket.number}
						owner={ticket.owner.name}
					/>
				</div>
			) : null}
			{sponsorship || cardDesigner ? null : (
				<>
					<ReportReviewPanel number={ticket.number} owner={ticket.owner.name} />
					<ReportedCommentPanel
						number={ticket.number}
						refType={ticket.ref?.type}
						status={ticket.status}
					/>
				</>
			)}
			{ticket.github ? (
				<TicketGithubPanel
					github={ticket.github}
					number={ticket.number}
					open={ticket.status !== 0}
				/>
			) : null}
		</>
	);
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
		// Ban appeals were tickets before #1629: an old link opens the appeal.
		const appeal = await load<{ number: number }>(
			`/api/admin/ban-appeals/${n}`
		);
		if (appeal.ok) {
			redirect(`/admin/ban-appeals/${n}` as Route);
		}
		notFound();
	}
	if (res.ok) {
		await openInSection(res.data, n, Boolean((await searchParams).thread));
	}
	return (
		<PageContainer>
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
					<TicketPanels thread={res.data} />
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
