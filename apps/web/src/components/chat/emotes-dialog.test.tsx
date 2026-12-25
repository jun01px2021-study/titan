import { describe, expect, test } from "bun:test";
import type { EmotesResponse } from "@hype/contracts/chat";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { SAMPLE_EMOTES } from "@/components/chat/chat-samples";
import { EmotesPanel } from "@/components/chat/emotes-dialog";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";

const LONG = "For the end of a good match. ".repeat(12).trim();

const draw = (
	quota: EmotesResponse["quota"],
	{ role, waiting = [] }: Partial<EmotesResponse> & { role?: string } = {}
) => {
	const client = new QueryClient();
	client.setQueryData(ME_QUERY_KEY, role ? { user: { role } } : null);
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<EmotesPanel data={{ items: SAMPLE_EMOTES, quota, waiting }} />
		</QueryClientProvider>
	);
};

describe("EmotesPanel", () => {
	test("adds, lists and stars emotes without the emotes page (#1525)", () => {
		const html = draw({ limit: 10, used: 8 });
		expect(html).toContain("New emote");
		expect(html).toContain("My emotes (8/10)");
		expect(html).toContain("My favourites");
		expect(html).toContain('aria-label="Favourite"');
		expect(html).toContain('aria-label="Search emotes"');
	});

	test("signed out it only lists the emotes", () => {
		const html = draw(null);
		expect(html).toContain("All emotes");
		expect(html).not.toContain("New emote");
		expect(html).not.toContain('aria-label="Favourite"');
		expect(html).not.toContain("Waiting for approval");
	});

	test("a player sees what waits, staff can decide on it (#529)", () => {
		const waiting = SAMPLE_EMOTES.slice(0, 1).map((e) => ({
			...e,
			description: LONG,
			name: "fresh",
		}));
		const quota = { limit: 5, used: 1 };
		const player = draw(quota, { role: "user", waiting });
		expect(player).toContain("Waiting for approval (1)");
		expect(player).toContain('aria-label="Delete fresh"');
		expect(player).not.toContain('aria-label="Approve fresh"');
		const staff = draw(quota, { role: "mod", waiting });
		expect(staff).toContain('aria-label="Approve fresh"');
		expect(staff).toContain('aria-label="Reject fresh"');
		// All they decide on, not cut off as in a list (#2002).
		expect(staff).toContain(LONG);
		const card = staff.slice(
			staff.indexOf("Waiting for approval"),
			staff.indexOf('aria-label="Reject fresh"')
		);
		expect(card).not.toContain("line-clamp");
	});
});
