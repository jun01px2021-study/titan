import { cn } from "cn";
import { ZapIcon } from "lucide-react";

/**
 * Servers beside PLAY (#1266), the way the bell sits beside the account: the
 * server list (titan.tf/servers, #944) is no longer a row of the sidebar's
 * list. The lightning is the website's own sign for its server list
 * (apps/web/src/components/site/rail-play.tsx and the phone bar's centre
 * button); it fills in while the list is open, as it does there. Theme
 * tokens only, so it reads the same in light and dark.
 */
export function ServersButton({
	active,
	onOpen,
	rail = false,
}: {
	/** The server list is the open page. */
	active: boolean;
	onOpen: () => void;
	/** The narrow window's icon rail (#736): a square under PLAY. */
	rail?: boolean;
}) {
	return (
		<button
			aria-current={active ? "page" : undefined}
			className={cn(
				"group flex shrink-0 items-center justify-center rounded-2xl text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
				rail ? "size-12" : "@max-[14.5rem]:w-12 w-14 self-stretch",
				active
					? "bg-brand/15 hover:bg-brand/20"
					: "bg-foreground/[0.06] hover:bg-foreground/10"
			)}
			data-hold-tip=""
			data-tip-side={rail ? "right" : undefined}
			onClick={onOpen}
			title="Servers"
			type="button"
		>
			<ZapIcon
				aria-hidden="true"
				className={cn(
					"size-5 transition-transform duration-200 group-hover:-rotate-12 group-active:scale-90",
					active && "fill-current"
				)}
				strokeWidth={active ? 2.4 : 2.2}
			/>
			<span className="sr-only">Servers</span>
		</button>
	);
}
