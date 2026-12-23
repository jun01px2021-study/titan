import type { HireBoard, HireMine } from "@hype/contracts/hire";
import { HIRE_KINDS } from "@hype/contracts/hire-rules";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { HireView } from "@/components/hire/hire-view";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RememberedList } from "@/components/site/remembered-list";
import { apiGetForPage } from "@/lib/api";
import { type PageSearchParams, paramOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const ABOUT =
	"Hire a player as a target on the Idle server, paid by the minute.";

export const metadata: Metadata = pageMetadata({
	description: ABOUT,
	path: "/hire",
	title: "Player hire",
});

export default async function HirePage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const [params, me] = await Promise.all([searchParams, getMe()]);
	const asked = paramOf(params, "kind");
	const kind = HIRE_KINDS.find((k) => k === asked) ?? null;
	const steamId = me?.profile?.steamId ?? null;
	const [board, mine] = await Promise.all([
		apiGetForPage<HireBoard>("/api/hire", undefined, { callbackURL: "/hire" }),
		steamId
			? apiGetForPage<HireMine>("/api/hire/mine", undefined, {
					callbackURL: "/hire",
				})
			: null,
	]);
	return (
		<PageContainer className="max-w-7xl">
			<JsonLd data={breadcrumbList([{ name: "Player hire", path: "/hire" }])} />
			<PageHeader
				description={
					<>
						{ABOUT} Titan holds the gems until the work is done.{" "}
						<Link
							className="font-semibold text-brand-text hover:underline"
							href={"/docs/servers/hire" as Route}
						>
							How it works
						</Link>
					</>
				}
				title="Player hire"
			/>
			<RememberedList choices="kind" name="hire">
				<HireView
					board={board}
					kind={kind}
					mine={mine}
					signedIn={me !== null}
					steamId={steamId}
				/>
			</RememberedList>
		</PageContainer>
	);
}
