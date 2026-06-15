package com.jamduel.net

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject

data class BoardRow(val name: String, val score: Int)
data class YouRank(val rank: Int, val score: Int)
data class Board(val top: List<BoardRow>, val you: YouRank?)
data class Jam(val corridor: String, val label: String?, val board: Board)
data class Boards(val dayKey: String, val daily: Board, val jam: Jam?)

private val http = OkHttpClient()

/** Fetch leaderboards from GET /boards. [wsUrl] is the same ws:// server url the
 *  game uses; we swap the scheme to http for this REST call. */
suspend fun fetchBoards(wsUrl: String, userId: String, corridor: String?): Boards =
    withContext(Dispatchers.IO) {
        val base = wsUrl.replaceFirst("ws://", "http://").replaceFirst("wss://", "https://").trimEnd('/')
        val url = buildString {
            append("$base/boards?user=").append(userId)
            if (corridor != null) append("&corridor=").append(corridor)
        }
        http.newCall(Request.Builder().url(url).build()).execute().use { resp ->
            val body = resp.body?.string().orEmpty()
            parseBoards(JSONObject(body))
        }
    }

private fun parseBoards(o: JSONObject): Boards = Boards(
    dayKey = o.optString("dayKey"),
    daily = parseBoard(o.getJSONObject("daily")),
    jam = o.optJSONObject("jam")?.let { j ->
        Jam(
            corridor = j.optString("corridor"),
            label = if (j.isNull("label")) null else j.optString("label"),
            board = parseBoard(j.getJSONObject("board")),
        )
    },
)

private fun parseBoard(o: JSONObject): Board {
    val top = o.getJSONArray("top").let { arr ->
        (0 until arr.length()).map {
            val r = arr.getJSONObject(it)
            BoardRow(r.optString("name"), r.optInt("score"))
        }
    }
    val you = o.optJSONObject("you")?.let { YouRank(it.optInt("rank"), it.optInt("score")) }
    return Board(top, you)
}
