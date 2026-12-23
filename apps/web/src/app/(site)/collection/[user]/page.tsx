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
	return playerCollectionMetadata(decodeURIComponent(user), "book");
}

/** collection/{id}: a player's collection book. */
export default async function UserCollectionPage({ params }: Props) {
	const { user } = await params;
	return <PlayerCollection user={decodeURIComponent(user)} view="book" />;
}
