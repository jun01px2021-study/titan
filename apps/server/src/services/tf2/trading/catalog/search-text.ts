// Search words of the item catalog: lower case without punctuation, so "bills
// hat" finds "Bill's Hat".

const PUNCTUATION = /[^a-z0-9 ]+/g;
const SPACES = / +/g;

export function searchText(text: string): string {
	return text
		.toLowerCase()
		.replace(PUNCTUATION, "")
		.replace(SPACES, " ")
		.trim();
}
