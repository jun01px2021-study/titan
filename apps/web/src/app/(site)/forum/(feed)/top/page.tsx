import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("top");

export default function TopThreadsPage() {
	return <ForumListPage feed="top" />;
}
