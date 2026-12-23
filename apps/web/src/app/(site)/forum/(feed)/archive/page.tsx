import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("archive");

export default function ArchivedThreadsPage() {
	return <ForumListPage feed="archive" />;
}
