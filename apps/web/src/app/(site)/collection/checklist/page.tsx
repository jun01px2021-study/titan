import {
	OwnCollection,
	ownCollectionMetadata,
} from "@/components/inventory/own-collection";

export const metadata = ownCollectionMetadata("checklist");

/** /collection/checklist: what you own right now, slotted or not. */
export default function CollectionChecklistPage() {
	return <OwnCollection view="checklist" />;
}
