// The subtitles of every Machine Attacks map, in the order of the story (#1706).
// `bun run balance:base` makes the JSON files; a new map gets its line here.
import ep1 from "./ma-subtitles/mvm_ma_ep1_3_v4.json";
import ep2 from "./ma-subtitles/mvm_ma_ep2_3_v4.json";
import ep3 from "./ma-subtitles/mvm_ma_ep3_3_v5.json";
import ep4 from "./ma-subtitles/mvm_ma_ep4_3_v5.json";
import ep5 from "./ma-subtitles/mvm_ma_ep5_3_v7.json";
import ep6 from "./ma-subtitles/mvm_ma_ep6_3_v4.json";
import ep7 from "./ma-subtitles/mvm_ma_ep7_3_v3.json";
import ep8 from "./ma-subtitles/mvm_ma_ep8_3_v4.json";
import ep9 from "./ma-subtitles/mvm_ma_ep9_3_v4.json";
import ep10 from "./ma-subtitles/mvm_ma_ep10_3_v4.json";
import ep10b from "./ma-subtitles/mvm_ma_ep10b_3_v3.json";
import ep11 from "./ma-subtitles/mvm_ma_ep11_3_v5.json";
import ep12 from "./ma-subtitles/mvm_ma_ep12_3_v6.json";
import ep12b1 from "./ma-subtitles/mvm_ma_ep12b1_3_v3.json";
import ep12b2 from "./ma-subtitles/mvm_ma_ep12b2_3_v3.json";
import ep12b3 from "./ma-subtitles/mvm_ma_ep12b3_3_v3.json";
import ep13 from "./ma-subtitles/mvm_ma_ep13_3_v3.json";
import ep14 from "./ma-subtitles/mvm_ma_ep14_3_v5.json";
import ep15 from "./ma-subtitles/mvm_ma_ep15_3_v5a.json";
import ep16 from "./ma-subtitles/mvm_ma_ep16_3_v4.json";
import ep16b from "./ma-subtitles/mvm_ma_ep16b_3_v6.json";

/** By map, the text of each line by its name in the map. */
export const SUBTITLES: Readonly<
	Record<string, Readonly<Record<string, string>>>
> = {
	mvm_ma_ep1_3_v4: ep1,
	mvm_ma_ep2_3_v4: ep2,
	mvm_ma_ep3_3_v5: ep3,
	mvm_ma_ep4_3_v5: ep4,
	mvm_ma_ep5_3_v7: ep5,
	mvm_ma_ep6_3_v4: ep6,
	mvm_ma_ep7_3_v3: ep7,
	mvm_ma_ep8_3_v4: ep8,
	mvm_ma_ep9_3_v4: ep9,
	mvm_ma_ep10_3_v4: ep10,
	mvm_ma_ep10b_3_v3: ep10b,
	mvm_ma_ep11_3_v5: ep11,
	mvm_ma_ep12_3_v6: ep12,
	mvm_ma_ep12b1_3_v3: ep12b1,
	mvm_ma_ep12b2_3_v3: ep12b2,
	mvm_ma_ep12b3_3_v3: ep12b3,
	mvm_ma_ep13_3_v3: ep13,
	mvm_ma_ep14_3_v5: ep14,
	mvm_ma_ep15_3_v5a: ep15,
	mvm_ma_ep16_3_v4: ep16,
	mvm_ma_ep16b_3_v6: ep16b,
};
