import {
	OwnCollection,
	ownCollectionMetadata,
} from "@/components/inventory/own-collection";

export const metadata = ownCollectionMetadata("book");

/** /collection: your collection book. */
export default function CollectionPage() {
	return <OwnCollection view="book" />;
}
