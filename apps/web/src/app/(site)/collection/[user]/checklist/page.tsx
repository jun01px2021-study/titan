import type { Metadata } from "next";

import {
	PlayerCollection,
	playerCollectionMetadata,
} from "@/components/inventory/player-collection";

interface Props {
	params: Promise<{ user: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { user } = await params;
	return playerCollectionMetadata(decodeURIComponent(user), "checklist");
}

/** collection/{id}/checklist: what a player owns right now, slotted or not. */
export default async function UserChecklistPage({ params }: Props) {
	const { user } = await params;
	return <PlayerCollection user={decodeURIComponent(user)} view="checklist" />;
}
