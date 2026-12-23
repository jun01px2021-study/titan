import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("recent");

export default function RecentThreadsPage() {
	return <ForumListPage feed="recent" />;
}
