import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("trending");

export default function TrendingThreadsPage() {
	return <ForumListPage feed="trending" />;
}
