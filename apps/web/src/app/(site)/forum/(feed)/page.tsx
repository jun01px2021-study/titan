// Legacy forum.php (list view).
import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("overview");

export default function ForumPage() {
	return <ForumListPage feed="overview" />;
}
