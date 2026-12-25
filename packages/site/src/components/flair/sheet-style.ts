import { SHEET_COLUMNS } from "@hype/contracts/avatar-look";
import type { CSSProperties } from "react";

/** The style that plays a sheet of `frames` moments in `ms` (flair-avatar.css). */
export const sheetStyle = (
	address: string,
	frames: number,
	ms: number
): CSSProperties =>
	({
		"--look-ms": `${ms}ms`,
		"--look-rows": frames / SHEET_COLUMNS,
		backgroundImage: `url("${address}")`,
	}) as CSSProperties;
