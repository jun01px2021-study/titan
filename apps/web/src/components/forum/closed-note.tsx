import { ArchiveIcon, LockIcon } from "lucide-react";

const NOTE =
	"flex items-center gap-2 rounded-2xl bg-card p-4 text-muted-foreground text-sm";

/** Why a thread takes no replies: archived (#451) wins over locked. */
export function ClosedNote({
	archived,
	locked,
}: {
	archived: boolean;
	locked: boolean;
}) {
	if (archived) {
		return (
			<p className={NOTE}>
				<ArchiveIcon className="size-4 shrink-0" />
				This thread is archived. It is read-only.
			</p>
		);
	}
	if (locked) {
		return (
			<p className={NOTE}>
				<LockIcon className="size-4 shrink-0" />
				This thread is locked. No further replies allowed.
			</p>
		);
	}
	return null;
}
