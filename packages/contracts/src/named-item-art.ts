// Painted art for items that had no picture on the old site, by item name:
// files in apps/web/public/art/items. The server gives it to the item
// definitions (services/commerce/item-gaps.ts), and the web still finds it by
// name for an old item sent without a picture (generated-art.tsx).

export const NAMED_ITEM_ART: Readonly<Record<string, string>> = {
	"Bank Note": "art/items/bank-note.webp",
	"Emote Spray": "art/items/emote-spray.webp",
	"Kick Yourself": "art/items/kick-yourself.webp",
	"Slender Special Round Disc": "art/items/slender-disc.webp",
};
