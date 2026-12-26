# Translating the game plugins

The plan for the text our plugins show in the game (titantf/titan#223). Steps 1 and 2 are done:
titan-store takes its texts from a phrase file, in English. Every other Titan message is still in the code. The website
side is in `apps/web/src/i18n`, and translators read `apps/fumadocs/content/docs/community/translations.mdx`.

## What there was at the start

Lines in `game/tf/addons/sourcemod/scripting/titan*`, counted in December 2026:

| Kind | Lines |
| --- | --- |
| Chat (`PrintToChat` and the helpers named after it) | 745 |
| Menu rows (`AddMenuItem`, `AddItem`) | 493 |
| Hint and centre text | 82 |
| HUD text | 52 |

- The most text is in titan-consumables (379 lines of chat and menus), titan-mvm (257), titan-players (136),
  titan-items (135) and titan-store (122).
- `LoadTranslations` was used 13 times, always for `common.phrases`. Those files are Titan's English wording of the
  stock ones (#682). Only NativeVotes has other languages.
- The chat helpers in `include/titan/common/chat.inc` already call `SetGlobalTransTarget`, so `%t` works in
  `Titan_PrintToChat`, `Titan_PrintPlain`, `Titan_PrintNamed`, `Titan_PrintHint` and their "All" versions.
- `Titan_FitText` (`include/titan/common/fit.inc`) measures a text after it is translated.

## The choice: SourceMod phrase files

One file for each plugin, `translations/titan-<plugin>.phrases.txt`, English first:

```text
"Phrases"
{
	"Cart added"
	{
		"#format"	"{1:s},{2:d}"
		"en"		"Added {1} to your cart ({2} items)."
	}
}
```

```sourcepawn
LoadTranslations("titan-store.phrases");
Titan_PrintToChat(client, "%t", "Cart added", itemName, count);
```

Other languages go in `translations/<code>/titan-<plugin>.phrases.txt`, so a translator edits one file and English
stays small. SourceMod shows English when a language lacks a phrase, and it needs no request to the API.

**Which language a player gets**

1. First, the language of their game. SourceMod reads it by itself, and it needs no setting.
2. Later, the language saved on titan.tf (`settings.language`, empty = automatic). It would reach the server with the
   other player settings, and `SetClientLanguage` applies it. Only do this once both sides offer the same languages.

**Text from the API** (item names, quests, news, errors) is not in the phrase files. It stays English until the API can
answer in a language. A plugin prints it as an argument (`%s`), never as a phrase.

## Rules for a phrase

- The English text must stay exactly as it is when a plugin moves to phrases. That is a change of its own, without new
  wording.
- A function that takes the name of a phrase calls that parameter `phrase` (`Store_AddItem` in titan-store). The test
  follows it to the callers. Any other variable as a phrase fails the test.
- `%t` works only in the print helpers. A menu row, a title, a panel and HUD text use `%T` with the client they are for.
- A percent sign is `%%` in a phrase, and each value is used once in a text. A phrase never has a name that
  `common.phrases` has (`Yes`, `No`).
- Line breaks and `Titan_FitText` marks stay in the code, as colours do.
- Whole sentences only. Never build one from pieces: the order of words differs. Two phrases for one and for many
  ("1 item", "{1} items").
- Every value is in `#format`, and every language uses the same ones. A wrong one is an error in the game, not an odd
  text.
- Colour codes stay in the code or come in as an argument. A translator does not see `\x07`.
- A chat line holds `TITAN_CHAT_PRINT_BYTES` (250) or `TITAN_CHAT_LINE_BYTES` (253) **bytes**. Cyrillic letters take
  two each. Other languages are often a third longer than English, so keep room.
- HUD text keeps the line limits and places in [HUD.md](HUD.md). Use `Titan_FitText` where a text has a limit.
- A menu row's info string is never translated, only what it shows. The same goes for commands and convars.
- A text for everyone is formatted for each player, not once: the `All` helpers do that. HUD text sent to several
  players needs the same loop with `%T` and the client.
- Constants that hold a whole message (such as `AUTO_TEXT_CARRIED` in titan-mvm) become phrase names.
- Staff messages, logs and server console text stay English.

## The order

| Step | What | Why there |
| --- | --- | --- |
| 1 (done) | A test that reads the plugins and the phrase files | A phrase that is missing or has other values stops the command that prints it, so CI must find it first |
| 2 (done) | titan-store: English phrases only | Mid-sized, has chat, menus and hints, and is easy to try |
| 3 | titan-players, titan-chat, titan-contracts, titan-missions, titan-challenges, titan-quests | What a player sees most in normal play |
| 4 | titan-mvm, titan-legends, titan-supply | Much HUD text with tight limits |
| 5 | titan-consumables, titan-items, titan-cosmetics, titan-economy, titan-casino and the rest | The most lines, mostly menus |
| 6 | The first other language, for the plugins that are done | Only after a native speaker has read it |
| 7 | The language saved on titan.tf, then text from the API | Needs both sides |

The test in step 1, `scripts/game/plugin-phrases.test.ts`, checks that:

- each phrase a plugin prints is in a file it loads, and each phrase in the file is used,
- each language uses the same values as English,
- no phrase is longer than the chat limit before its values are filled in,
- colours follow the same rule as `scripts/game/chat-tag.test.ts`.

titan-admin and the staff parts of other plugins are not on the list. The loading panel (`include/titan`: "Retry",
"Cancel", "This is taking longer than usual.") belongs to every plugin and is still English. It needs a phrase file of
its own before step 6.

## Getting the files to the servers

`game/server/setup.sh` installs the translations. A plugin release carries new and changed `titan-*.phrases.txt` files,
also those in the language folders, and puts them in place before the plugins (`game/server/PLUGIN-UPDATES.md`). Other
phrase files on a server stay its own.

- An updater installed before December 2026 only adds a file that the server does not have. Run
  `plugin-pull-install.sh` once on each server before a release that **changes** a phrase file or brings a language.
- `LoadTranslations` does not stop a plugin whose file is missing: it logs an error and the plugin loads. Then each
  text that is missing stops the command or the menu that prints it. So print no phrase in `OnPluginStart`, and look
  for "Language phrase" in the error log after a release.
- A plugin uploaded by hand brings no phrase file.

## Translators

The same rules as on the website: a machine's draft is marked as a draft and is not installed, a native speaker reads
all of a file before it ships, and a phrase nobody is sure of stays out, so players see English.
