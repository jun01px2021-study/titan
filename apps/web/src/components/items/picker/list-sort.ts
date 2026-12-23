/** A list of sort choices as `ListBar` takes it. */
export const sortList = (
	choices: readonly { label: string; value: string }[]
) => ({
	labels: Object.fromEntries(choices.map(({ label, value }) => [value, label])),
	options: choices.map(({ value }) => value),
});
