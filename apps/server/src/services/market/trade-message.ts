/**
 * The message of a trade offer as it reads. Offers taken over from the old
 * site keep a line break as the two characters `\n`; new ones keep what the
 * player typed.
 */
export const offerMessage = (offer: {
	legacyId?: number | string | null;
	message?: string | null;
}): string => {
	const text = offer.message ?? "";
	return (offer.legacyId ?? null) === null
		? text
		: text.replaceAll("\\r", "").replaceAll("\\n", "\n").trim();
};
