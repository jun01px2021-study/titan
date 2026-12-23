// titan-missions: the quiz (#1588), from titan-minigames' trivia. A question
// from OpenTDB (opentdb.com, ten at a time, asked for at map start and when
// they run out) in a menu for everyone on RED and BLU; the first right answer
// wins it for the team. With one team playing everyone who is right is paid
// (sidequest-coop.sp, #1663). It starts only when a question is ready.

#define SQ_QUIZ_URL "https://opentdb.com/api.php"
#define SQ_QUIZ_AMOUNT 10
#define SQ_QUIZ_LEAD 5.0 // seconds to get ready before the question

static JSONArray s_hSqQuiz;     // the questions of the last fetch
static int s_iSqQuizNext;       // the first one not asked yet
static float s_flSqQuizAsked;   // engine time of the last fetch, 0 before the first
static float s_flSqQuizAt;      // when the question opens
static bool s_bSqQuizOpen;
static char s_sSqQuiz[256];
static char s_sSqQuizCategory[64];

void SideQuestQuiz_Reset()
{
	s_flSqQuizAt = 0.0;
	s_bSqQuizOpen = false;
}

/** A question is ready; when none is, more are asked for (at most every 10 s, OpenTDB's limit is 5). */
bool SideQuestQuiz_Ready()
{
	if (s_hSqQuiz != null && s_iSqQuizNext < s_hSqQuiz.Length)
	{
		return true;
	}
	if (s_flSqQuizAsked == 0.0 || GetEngineTime() - s_flSqQuizAsked >= 10.0)
	{
		s_flSqQuizAsked = GetEngineTime();
		HTTPRequest request = new HTTPRequest(SQ_QUIZ_URL);
		request.AppendQueryParam("amount", "%d", SQ_QUIZ_AMOUNT);
		request.AppendQueryParam("encode", "base64");
		request.Timeout = 10;
		request.Get(SideQuestQuiz_OnQuestions);
	}
	return false;
}

public void SideQuestQuiz_OnQuestions(HTTPResponse response, any value, const char[] error)
{
	// Status first: Data raises a native error on a non-JSON body.
	if (error[0] != '\0' || response.Status != HTTPStatus_OK)
	{
		LogError("quiz: OpenTDB request failed (%d) %s", response.Status, error);
		return;
	}
	JSONObject root = view_as<JSONObject>(response.Data);
	if (root == null || !root.HasKey("results"))
	{
		LogError("quiz: OpenTDB returned no results");
		return;
	}
	delete s_hSqQuiz;
	s_hSqQuiz = view_as<JSONArray>(root.Get("results"));
	s_iSqQuizNext = 0;
}

/** A field of a question, base64-decoded and stripped of control bytes. */
static void SideQuestQuiz_Field(JSONObject question, const char[] key, char[] out, int maxlen)
{
	char encoded[512];
	question.GetString(key, encoded, sizeof(encoded));
	SideQuest_DecodeBase64(encoded, out, maxlen);
	TitanAPI_SanitizeRemoteText(out, maxlen);
}

/** The next question and its answers into the menu, the right one first. */
bool SideQuestQuiz_Setup(char[] why, int maxlen)
{
	if (!SideQuestQuiz_Ready())
	{
		strcopy(why, maxlen, "the quiz questions are loading, try again in a few seconds");
		return false;
	}
	SideQuestAsk_Clear();
	JSONObject question = view_as<JSONObject>(s_hSqQuiz.Get(s_iSqQuizNext++));
	char answer[SQ_ASK_TEXT];
	SideQuestQuiz_Field(question, "category", s_sSqQuizCategory, sizeof(s_sSqQuizCategory));
	SideQuestQuiz_Field(question, "question", s_sSqQuiz, sizeof(s_sSqQuiz));
	SideQuestQuiz_Field(question, "correct_answer", answer, sizeof(answer));
	SideQuestAsk_Add(answer);
	JSONArray wrong = view_as<JSONArray>(question.Get("incorrect_answers"));
	char encoded[512];
	for (int i = 0; i < wrong.Length; i++)
	{
		wrong.GetString(i, encoded, sizeof(encoded));
		SideQuest_DecodeBase64(encoded, answer, sizeof(answer));
		TitanAPI_SanitizeRemoteText(answer, sizeof(answer));
		SideQuestAsk_Add(answer);
	}
	delete wrong;
	delete question;
	s_bSqQuizOpen = false;
	s_flSqQuizAt = GetGameTime() + SQ_QUIZ_LEAD;
	SideQuest_AskGoal(g_bSqRace, "answer the quiz question right", g_sSqGoal, SQ_GOAL_LEN);
	return true;
}

int SideQuestQuiz_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (g_iSqKillsWinner != 0)
	{
		return SideQuestRace_Decide(g_iSqKillsWinner, why, whyLen);
	}
	if (!s_bSqQuizOpen && GetGameTime() >= s_flSqQuizAt)
	{
		s_bSqQuizOpen = true;
		Titan_PrintPlainAll("%sQuiz\x01 (%s): %s", QL_COLOR_MYTHIC, s_sSqQuizCategory, s_sSqQuiz);
		SideQuestAsk_Open(s_sSqQuiz, SideQuest_Left());
	}
	strcopy(status, maxlen, s_bSqQuizOpen ? "Pick your answer in the menu or type it in chat" : "Get ready");
	bool over = timeUp || (s_bSqQuizOpen && SideQuestAsk_Tick());
	if (!g_bSqRace)
	{
		if (SideQuestCoop_Decide(over, why, whyLen) > 0)
		{
			return 1;
		}
		if (s_bSqQuizOpen)
		{
			SideQuestCoop_Progress(status, maxlen);
		}
	}
	if (over)
	{
		strcopy(why, whyLen, "nobody got the question right");
		return -1;
	}
	return 0;
}
