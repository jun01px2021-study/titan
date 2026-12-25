// What is still to translate, language by language (docs: Community >
// Translations). Reads the files only.
//
//   bun run i18n:missing [language]     (from apps/web)
import { LANGUAGE_NAMES, REVIEWED_LANGUAGES } from "@hype/contracts/languages";

import { type Area, CATALOGUES, ENGLISH } from "../src/i18n/catalogues";

const [, , only] = process.argv;

for (const [code, catalogue] of Object.entries(CATALOGUES)) {
	if (only && only !== code) {
		continue;
	}
	const reviewed = REVIEWED_LANGUAGES.some((language) => language === code);
	console.log(
		`${LANGUAGE_NAMES[code as keyof typeof CATALOGUES]} (${code}), ${reviewed ? "reviewed" : "draft: players don't see it"}`
	);
	for (const area of Object.keys(ENGLISH) as Area[]) {
		const missing = ENGLISH[area].filter((text) => !catalogue[area][text]);
		console.log(
			`  ${area}.json: ${ENGLISH[area].length - missing.length} of ${ENGLISH[area].length}`
		);
		for (const text of missing) {
			console.log(`    ${JSON.stringify(text)}`);
		}
	}
}
