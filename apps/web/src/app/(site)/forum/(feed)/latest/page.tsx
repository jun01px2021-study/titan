import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("new");

export default function LatestThreadsPage() {
	return <ForumListPage feed="new" />;
}
