import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("solved");

export default function SolvedThreadsPage() {
	return <ForumListPage feed="solved" />;
}
