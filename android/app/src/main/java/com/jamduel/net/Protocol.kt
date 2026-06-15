package com.jamduel.net

import org.json.JSONObject

// Mirrors the server's wire protocol (see backend src/types.ts).

enum class Mark {
    HIT, PRESENT, MISS;

    companion object {
        fun from(s: String): Mark = when (s) {
            "hit" -> HIT
            "present" -> PRESENT
            else -> MISS
        }
    }
}

data class GuessRow(val word: String?, val marks: List<Mark>)

/** Server -> client messages, parsed into a sealed hierarchy. */
sealed interface ServerEvent {
    data object Searching : ServerEvent
    data class Matched(
        val opponent: String,
        val roomId: String,
        val jamLabel: String?,
        val corridor: String?,
        val dayKey: String,
    ) : ServerEvent

    data class GuessYou(val word: String, val marks: List<Mark>) : ServerEvent
    data class GuessOpponent(val marks: List<Mark>) : ServerEvent
    data class Result(val winner: String?, val word: String) : ServerEvent
    data class Snapshot(
        val roomId: String,
        val jamLabel: String?,
        val you: List<GuessRow>,
        val opponent: List<List<Mark>>,
        val active: Boolean,
        val winner: String?,
        val word: String?,
    ) : ServerEvent

    data object ResumeFail : ServerEvent
    data class Err(val message: String) : ServerEvent
}

fun parseEvent(text: String): ServerEvent? {
    val o = JSONObject(text)
    return when (o.getString("type")) {
        "searching" -> ServerEvent.Searching
        "matched" -> ServerEvent.Matched(
            opponent = o.optString("opponent"),
            roomId = o.getString("roomId"),
            jamLabel = o.optStringOrNull("jamLabel"),
            corridor = o.optStringOrNull("corridor"),
            dayKey = o.optString("dayKey"),
        )
        "guess" -> when (o.getString("who")) {
            "you" -> ServerEvent.GuessYou(o.getString("word"), o.marks())
            else -> ServerEvent.GuessOpponent(o.marks())
        }
        "result" -> ServerEvent.Result(o.optStringOrNull("winner"), o.getString("word"))
        "state" -> ServerEvent.Snapshot(
            roomId = o.getString("roomId"),
            jamLabel = o.optStringOrNull("jamLabel"),
            you = o.getJSONArray("you").map { row ->
                GuessRow(row.optString("word"), row.markList())
            },
            opponent = o.getJSONArray("opponent").map { row -> row.markList() },
            active = o.getString("state") == "active",
            winner = o.optStringOrNull("winner"),
            word = o.optStringOrNull("word"),
        )
        "resume_fail" -> ServerEvent.ResumeFail
        "error" -> ServerEvent.Err(o.optString("message"))
        else -> null
    }
}

// ---- small JSON helpers ----

private fun JSONObject.optStringOrNull(key: String): String? =
    if (isNull(key) || !has(key)) null else optString(key).ifEmpty { null }

private fun JSONObject.marks(): List<Mark> = getJSONArray("marks").let { arr ->
    (0 until arr.length()).map { Mark.from(arr.getString(it)) }
}

private fun JSONObject.markList(): List<Mark> = marks()

private inline fun <T> org.json.JSONArray.map(transform: (JSONObject) -> T): List<T> =
    (0 until length()).map { transform(getJSONObject(it)) }
