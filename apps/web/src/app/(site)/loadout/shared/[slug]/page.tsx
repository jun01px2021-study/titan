import type { Loadout } from "@hype/contracts/tf2-creations/index";
import type { Metadata } from "next";

import {
	askedOf,
	linkIn,
	linkTitle,
	type SearchParams,
} from "@/components/inventory/shared-loadout/asked-link";
import { SharedGone } from "@/components/inventory/shared-loadout/shared-gone";
import { SharedLink } from "@/components/inventory/shared-loadout/shared-link";
import { SharedLoadout } from "@/components/inventory/shared-loadout/shared-loadout";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { classTitle } from "@/components/tf2/classes";
import { writeLoadout } from "@/components/tf2/loadout-link";
import { openHref } from "@/components/tf2/loadouts/loadout-payload";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { LOADOUTS_API_PATH } from "@/lib/tf2/loadouts";

interface Props {
	params: Promise<{ slug: string }>;
	searchParams: Promise<SearchParams>;
}

/** Null for one that is gone, or another player's private one. */
const loadoutOf = (slug: string) =>
	apiGetOrNull<Loadout["Detail"]>(
		`${LOADOUTS_API_PATH}/${encodeURIComponent(slug)}`
	);

const lead = (cls: Loadout["Payload"]["class"]) =>
	`A TF2 loadout for the ${classTitle(cls)}.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { slug } = await params;
	const loadout = await loadoutOf(slug);
	return pageMetadata({
		description: loadout
			? `${lead(loadout.payload.class)} See it in 3D and wear it on Titan servers for free.`
			: "This TF2 loadout is private or no longer there.",
		image: null,
		noindex: true,
		path: openHref(slug),
		title: loadout?.name ?? "TF2 loadout",
	});
}

/** A saved loadout by its link (#2031). An older link also has items in it:
 * where those differ from the saved loadout, they are what was shared. */
export default async function SharedLoadoutPage({
	params,
	searchParams,
}: Props) {
	const [{ slug }, query] = await Promise.all([params, searchParams]);
	const loadout = await loadoutOf(slug);
	const { link, team } = askedOf(linkIn(query), loadout?.payload ?? null);
	if (link) {
		return (
			<PageContainer>
				<PageHeader description={lead(link.cls)} title={linkTitle(link)} />
				<SharedLink
					from={loadout ? { name: loadout.name, slug } : undefined}
					key={writeLoadout(link)}
					link={link}
				/>
			</PageContainer>
		);
	}
	return (
		<PageContainer>
			{loadout ? (
				<>
					<PageHeader
						description={lead(loadout.payload.class)}
						title={loadout.name}
					/>
					<SharedLoadout initial={loadout} key={slug} team={team} />
				</>
			) : (
				<>
					<PageHeader title="TF2 loadout" />
					<SharedGone what="loadout" />
				</>
			)}
		</PageContainer>
	);
}
