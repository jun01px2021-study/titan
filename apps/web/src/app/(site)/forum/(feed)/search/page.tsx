import { feedMetadata } from "@/components/forum/feed-metadata";
import {
	ForumListPage,
	type ForumSearchParams,
} from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("search");

export default function ForumSearchPage({
	searchParams,
}: {
	searchParams: ForumSearchParams;
}) {
	return <ForumListPage feed="search" searchParams={searchParams} />;
}
