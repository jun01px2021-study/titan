// rss_tickets.php: the staff feed of the latest support tickets and bug
// reports.
import { everyCase } from "./cases";
import { statusLabel } from "./ticket-list";
import { adminTicketHref } from "./ticket-replies";

const XML_ESCAPES: Record<string, string> = {
	"'": "&apos;",
	'"': "&quot;",
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
};
const xml = (s: string) => s.replace(/[&<>"']/g, (c) => XML_ESCAPES[c] ?? c);

/** rss_tickets.php: 10 latest tickets as RSS 2.0 (staff only). */
export async function ticketsRss(siteUrl: string): Promise<string> {
	const latest = await everyCase(({ records }, own) =>
		records
			.find(own, {
				category: 1,
				createdAt: 1,
				message: 1,
				number: 1,
				status: 1,
				subject: 1,
			})
			.sort({ number: -1 })
			.limit(10)
			.lean()
	);
	const docs = latest.sort((a, b) => b.number - a.number).slice(0, 10);
	const items = docs
		.map((t) => {
			const link = `${siteUrl}${adminTicketHref(t.number)}`;
			return `<item><title>${xml(`${t.subject} (${t.category}) [${statusLabel(t.status)}]`)}</title><link>${xml(link)}</link><guid>${xml(link)}</guid><pubDate>${new Date(t.createdAt).toUTCString()}</pubDate><description>${xml(t.message)}</description></item>`;
		})
		.join("");
	return `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>Support Tickets</title><link>${xml(`${siteUrl}/admin/support/tickets`)}</link><description>Latest support tickets</description>${items}</channel></rss>`;
}
