// support.report (legacy titan/report.sp, rows 112–114 and quest reports row
// 270). The weddings (social.propose / accept / decline / cancelProposal /
// divorce, #764) are in weddings.ts.
import { SupportReportModel } from "@hype/db";
import { supportReport } from "@hype/game-contract";

import { SITE_URL } from "../../support/constants";
import { alertStaff, DISCORD_COLORS } from "../../support/discord";
import { queueTicketIssue } from "../../support/github-issues";
import { openTicket, ticketHref } from "../../support/tickets";
import { registerEvent } from "../core/registry";

export function registerSocial(): void {
	registerEvent(supportReport, async (ctx, payload, session) => {
		const steamId = ctx.steamId as string;
		// The server's name (its address when it has none, see trust.ts).
		const server = ctx.server.name || ctx.server.address;
		const where =
			payload.wave > 0
				? `${payload.map} Wave ${payload.wave} @ ${server}`
				: `${payload.map} @ ${server}`;
		const subject = `${payload.category} (${where})`.slice(0, 200);
		const ticket = await openTicket({
			actor: {
				name: ctx.profile?.name ?? steamId,
				role: "user",
				steamId,
				userId: String(ctx.userId),
			},
			category: payload.category,
			message: payload.message,
			ref: { id: ctx.eventId, type: "bug" },
			session,
			source: "game",
			subject,
		});
		await SupportReportModel.create(
			[
				{
					createdAt: ctx.occurredAt,
					kind: "bug",
					steamId,
					ticketId: ticket._id,
					type: subject,
					userId: ctx.userId ?? undefined,
				},
			],
			{ session }
		);
		ctx.afterCommit(() => {
			alertStaff({
				color: DISCORD_COLORS.created,
				// Staff still get the address to connect to.
				description:
					server === ctx.server.address
						? payload.message
						: `${payload.message}\n\nServer: ${server} (${ctx.server.address})`,
				ticketNumber: ticket.number,
				title: `New Ticket #${ticket.number}: ${payload.category} (in-game report)`,
			});
			queueTicketIssue(ticket.number, payload.category);
		});
		return {
			ticket: ticket.number,
			url: `${SITE_URL}${ticketHref(ticket.number)}`,
		};
	});
}
