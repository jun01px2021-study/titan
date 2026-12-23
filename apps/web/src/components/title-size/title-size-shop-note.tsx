import {
	TITLE_RESIZER_TYPE,
	TITLE_SIZE_MAX,
	TITLE_SIZE_MIN,
} from "@hype/contracts/title-size";

/** A Title Resizer in the shop (#1676): what buying it does. */
export function TitleSizeShopNote({ type }: { type: string }) {
	if (type !== TITLE_RESIZER_TYPE) {
		return null;
	}
	return (
		<p className="rounded-lg bg-tint p-3 text-muted-foreground text-xs">
			Use it from your inventory on a title you own: pick a size from{" "}
			{TITLE_SIZE_MIN}% to {TITLE_SIZE_MAX}% and see it above your character
			first. The size stays on that title, together with its paint. Resizing it
			again changes the size; going back to the normal size is free, but does
			not give the Title Resizer back.
		</p>
	);
}
