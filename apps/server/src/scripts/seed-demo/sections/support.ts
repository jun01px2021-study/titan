// Support: tickets with staff replies (open/answered/closed), reports,
// staff application, sponsorship request, sponsored-server orders and
// invoices.
import { GameServerModel, StartupOrderModel } from "@hype/db";

import { storeOf } from "../../../services/support/cases";
import type { Seeder } from "../context";

const TICKETS: [string, string, string, "open" | "answered" | "closed"][] = [
	["u06", "Missing Items", "Chest items disappeared after a crash", "answered"],
	[
		"u07",
		"Titan Plus Not Assigned",
		"Bought Titan+ but no perks in-game",
		"closed",
	],
	[
		"u08",
		"Mann vs Machine Bug",
		"Wave 5 tank never spawns on Coaltown",
		"open",
	],
	["u09", "Missing Items", "My unusual hat never arrived", "answered"],
	["u10", "Website Bug", "Inventory page is blank on Safari", "open"],
	["u11", "Gems", "Gem exchange order stuck", "closed"],
];

export async function seedSupport(s: Seeder): Promise<void> {
	const admin = s.user("u01");
	const mod = s.user("u03");

	for (const [key, category, subject] of TICKETS) {
		await s.attempt(s.user(key), "POST", "/support/tickets", {
			category,
			message: `${subject}.\n\nSteps: logged in, opened the page, it happened again. Screenshots attached in Discord.`,
			subject,
		});
	}
	for (const [key, category, subject, state] of TICKETS) {
		// Bugs are kept apart from the tickets (#1629).
		const ticket = await storeOf(category).records.findOne({ subject }).lean();
		const number = ticket?.number;
		const owner = s.user(key);
		if (state === "open" || number === undefined) {
			continue;
		}
		await s.attempt(mod, "POST", `/support/admin/tickets/${number}/replies`, {
			close: false,
			message:
				"Thanks for the report — we're looking into it. Can you share your Steam profile link?",
		});
		await s.attempt(owner, "POST", `/support/tickets/${number}/replies`, {
			message: "Sure, it's on my profile. Thanks!",
		});
		if (state === "closed") {
			await s.attempt(
				admin,
				"POST",
				`/support/admin/tickets/${number}/replies`,
				{
					close: true,
					message: "Fixed and items restored. Closing this ticket.",
				}
			);
		}
	}

	// Reports, application, sponsorship.
	await s.attempt(s.user("u13"), "POST", "/support/reports/player", {
		description: "Aimbotting on MvM #1, instant headshots on every robot.",
		evidence: "https://example.com/demo-clip",
		identity: s.user("u33").steamId,
		nickname: "Griefer Gus",
	});
	await s.attempt(s.user("u14"), "POST", "/support/reports/bug", {
		description:
			"The upgrade station refunds the wrong amount after a failed wave.",
		evidence: "Happens every time on mvm_coaltown wave 3.",
	});
	await s.attempt(s.user("u16"), "POST", "/support/sponsorships/youtube", {
		description: "MvM guides channel, 12k subscribers.",
		link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
		youtubeHandle: "@MvMGuides",
	});

	// Sponsored servers: two orders; admin invoices one (paid) and one (unpaid).
	for (const [key, gamemode, plan, slots] of [
		["u06", "Mann vs Machine", "Monthly", 10],
		["u19", "Dodgeball", "Annually", 24],
	] as const) {
		await s.attempt(s.user(key), "POST", "/support/startups/orders", {
			files: "Custom mission pack (link in ticket)",
			gamemode,
			plan,
			region: "Singapore, Singapore",
			settings: "sv_cheats 0\nmp_timelimit 30",
			slots,
		});
	}
	// Orders carry their first invoice (pending payment); the first one is
	// marked paid by root, which activates that sponsored server.
	const invoices = await s.call<{ items?: { number: number }[] }>(
		s.user("root"),
		"GET",
		"/support/admin/startups/invoices"
	);
	const [first] = [...(invoices.items ?? [])].sort(
		(a, b) => a.number - b.number
	);
	if (first) {
		await s.attempt(
			s.user("root"),
			"PATCH",
			`/support/admin/startups/invoices/${first.number}`,
			{
				paidAt: new Date().toISOString(),
				status: "paid",
				txAmount: "25.00 USD",
				txGateway: "Paypal",
				txId: "DEMO-TX-0001",
			}
		);
	}
	// Staff set the paid order up: the sponsor's server goes live.
	const order = await StartupOrderModel.findOne({
		userId: s.user("u06").id,
	}).lean();
	const orderNumber = (order as { number?: number } | null)?.number;
	if (orderNumber !== undefined) {
		await s.attempt(
			s.user("root"),
			"PATCH",
			`/support/admin/startups/servers/${orderNumber}`,
			{
				hostname: "Pyrolysis' MvM | Sponsored by titan.tf",
				ip: "sponsor1.demo.titan.tf:27015",
				status: "active",
			}
		);
	}
	// A game server with an owner: the panel at /servers/sponsored/manage/[id].
	const owned = await GameServerModel.findOne({ enabled: true })
		.sort({ _id: -1 })
		.lean();
	if (owned) {
		await s.attempt(
			s.user("root"),
			"PUT",
			`/servers/admin/registry/${String(owned._id)}/sponsor`,
			{ ownerId: s.user("u06").id }
		);
	}
}
