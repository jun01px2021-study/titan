import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { JackpotView } from "@/components/coinflip/jackpot-view";
import { JACKPOT_LINKS } from "@/components/coinflip/nav";
import type { JackpotCurrent } from "@/components/coinflip/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Titan's Super Jackpot: put lucky coins in one pot and one player wins them all. The more you put in, the higher your chance. Provably fair, every half hour.",
	path: "/arcade/jackpot",
	title: "Super Jackpot",
});

const HASH = /^[a-f0-9]{64}$/i;

export default async function JackpotPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	// Legacy deep links: superjackpot?history, ?fair=<hash>.
	const params = await searchParams;
	if (params.history !== undefined) {
		redirect("/arcade/jackpot/history" as Route);
	}
	if (typeof params.fair === "string" && HASH.test(params.fair)) {
		redirect(`/arcade/jackpot/fair?hash=${params.fair}` as Route);
	}
	const current = await apiGetOrNull<JackpotCurrent>(
		"/api/coinflip/jackpot/current"
	).catch(() => null);
	return (
		<PageContainer className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Super Jackpot", path: "/arcade/jackpot" },
				])}
			/>
			<PageHeader
				description="One pot of lucky coins, one winner. The more you put in, the higher your chance. Provably fair."
				title="Super Jackpot"
			/>
			<CasinoSubNav links={JACKPOT_LINKS} />
			<JackpotView initial={current} />
		</PageContainer>
	);
}
