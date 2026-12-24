import type { TopicState } from "@hype/contracts/support-topics";
import { Badge } from "@hype/ui/components/badge";
import { LockIcon } from "lucide-react";

/** "Public" or "Private", and "Locked" when nobody can comment. */
export function TopicStateBadges({
	topic,
}: {
	topic: Pick<TopicState, "locked" | "visibility">;
}) {
	return (
		<>
			<Badge variant="secondary">
				{topic.visibility === "public" ? "Public" : "Private"}
			</Badge>
			{topic.locked ? <TopicLockedBadge /> : null}
		</>
	);
}

export function TopicLockedBadge() {
	return (
		<Badge variant="outline">
			<LockIcon /> Locked
		</Badge>
	);
}
