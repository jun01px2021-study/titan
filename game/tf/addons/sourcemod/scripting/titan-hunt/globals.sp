// titan-hunt: shared state. One card at most is here at a time.

#define HUNT_POLL_SECONDS 30.0
#define HUNT_FIRST_SECONDS 10.0     // the first question on a new map
#define HUNT_POLL_LIMIT 25.0        // a question without an answer after this is given up
#define HUNT_SILENT_SECONDS 180.0   // the website gives the card to another server after this
#define HUNT_PLACEMENT_LEN 32
#define HUNT_NAME_LEN 48

bool g_bApi;
int g_Card;                         // 1..9, 0 without a card
char g_CardName[HUNT_NAME_LEN];     // "Scout Card"
char g_Placement[HUNT_PLACEMENT_LEN];
char g_DonePlacement[HUNT_PLACEMENT_LEN]; // taken or called back: an older answer must not bring it back
bool g_Out;                         // the card is in the world
bool g_Confirmed;                   // and the website knows: it can be claimed
float g_Spot[3];                    // the floor under it
char g_Side[HUNT_WORD_LEN];
char g_Cover[HUNT_WORD_LEN];
char g_Near[HUNT_WORD_LEN];
