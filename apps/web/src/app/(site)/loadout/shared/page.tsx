import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";

import {
	linkIn,
	linkTitle,
	type SearchParams,
} from "@/components/inventory/shared-loadout/asked-link";
import { SharedLink } from "@/components/inventory/shared-loadout/shared-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { classTitle } from "@/components/tf2/classes";
import { writeLoadout } from "@/components/tf2/loadout-link";
import { loadoutHref } from "@/components/tf2/loadouts/loadout-payload";
import { OG_SIZE } from "@/lib/og/theme";
import { pageMetadata } from "@/lib/seo";

interface Props {
	searchParams: Promise<SearchParams>;
}

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	const link = linkIn(await searchParams);
	if (!link) {
		return {};
	}
	const title = linkTitle(link);
	return pageMetadata({
		description: `A TF2 loadout for the ${classTitle(link.cls)}. See it in 3D and wear it on Titan servers for free.`,
		image: {
			...OG_SIZE,
			alt: `${title}, a TF2 loadout for the ${classTitle(link.cls)}`,
			url: `/loadout-card?${writeLoadout(link)}`,
		},
		noindex: true,
		path: loadoutHref(link),
		title,
	});
}

/** A loadout whose items are in its link (#2031): nobody had to save it. */
export default async function SharedLinkPage({ searchParams }: Props) {
	const link = linkIn(await searchParams);
	if (!link) {
		redirect("/loadout" as Route);
	}
	return (
		<PageContainer>
			<PageHeader
				description={`A TF2 loadout for the ${classTitle(link.cls)}.`}
				title={linkTitle(link)}
			/>
			<SharedLink key={writeLoadout(link)} link={link} />
		</PageContainer>
	);
}
