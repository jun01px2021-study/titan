import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { type CollectionView, collectionHref } from "@/config/collection-views";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

import { CardDesignerBanner } from "./card-designer-banner";
import { CollectionBook } from "./collection-book";
import { UserSearch } from "./user-search";

const TEXT: Record<
	CollectionView,
	{ about: string; signIn: string; title: string }
> = {
	book: {
		about: "Your collection book: every item you slotted in for good.",
		signIn: "Sign in to fill your own collection book.",
		title: "Collection",
	},
	checklist: {
		about: "Your collection checklist: every item you own right now.",
		signIn: "Sign in to see your own checklist.",
		title: "Collection Checklist",
	},
};

/** The viewer's own collection is about nobody in particular: not indexed. */
export function ownCollectionMetadata(view: CollectionView): Metadata {
	return pageMetadata({
		description: TEXT[view].about,
		noindex: true,
		path: collectionHref(view),
		title: TEXT[view].title,
	});
}

/** /collection and /collection/checklist: the viewer's own, or a player search. */
export async function OwnCollection({ view }: { view: CollectionView }) {
	const me = await getMe();
	return (
		<PageContainer>
			{me ? (
				<div className="space-y-6">
					<CollectionBook user="me" view={view} />
					<CardDesignerBanner />
					<UserSearch basePath="/collection" />
				</div>
			) : (
				<>
					<PageHeader
						description="Look up any player's collection book."
						title={TEXT[view].title}
					/>
					<div className="space-y-6">
						<CardDesignerBanner />
						<UserSearch basePath="/collection" />
						<SignInRequired
							callbackURL={collectionHref(view)}
							description={TEXT[view].signIn}
						/>
					</div>
				</>
			)}
		</PageContainer>
	);
}
