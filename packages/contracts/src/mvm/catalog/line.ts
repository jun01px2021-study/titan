// The catalog files hold one text line per entry, its fields split by " | ".

const FIELD = " | ";

/** The fields of a catalog line, trimmed. */
export const parts = (line: string): string[] =>
	`${line} `.split(FIELD).map((field) => field.trim());

/** A comma separated field as a list; empty for an empty field. */
export const listOf = (field: string): string[] =>
	field ? field.split(",").map((part) => part.trim()) : [];
