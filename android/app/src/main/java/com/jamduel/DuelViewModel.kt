package com.jamduel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.jamduel.net.Boards
import com.jamduel.net.GuessRow
import com.jamduel.net.JamClient
import com.jamduel.net.Mark
import com.jamduel.net.ServerEvent
import com.jamduel.net.fetchBoards
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class Status { IDLE, SEARCHING, IN_DUEL, DONE }

data class UiState(
    val status: Status = Status.IDLE,
    val jamLabel: String? = null,
    val opponent: String? = null,
    val youRows: List<GuessRow> = emptyList(),
    val oppRows: List<List<Mark>> = emptyList(),
    val banner: String? = null,
    val error: String? = null,
    val roomId: String? = null,
)

data class BoardsState(
    val loading: Boolean = false,
    val data: Boards? = null,
    val error: String? = null,
)

/** Named Bangalore jams for the test override (lng, lat). */
val JAMS = linkedMapOf(
    "ORR (Marathahalli)" to LngLat(77.701, 12.956),
    "Whitefield" to LngLat(77.750, 12.970),
    "Electronic City" to LngLat(77.670, 12.845),
    "Airport Road" to LngLat(77.680, 13.100),
    "Far away (no corridor)" to LngLat(77.400, 12.500),
)

class DuelViewModel(app: Application) : AndroidViewModel(app) {
    private val prefs = Prefs(app)
    val userId: String = prefs.userId

    private val _state = MutableStateFlow(UiState(roomId = prefs.roomId))
    val state: StateFlow<UiState> = _state.asStateFlow()

    private val _boards = MutableStateFlow(BoardsState())
    val boards: StateFlow<BoardsState> = _boards.asStateFlow()

    private var client: JamClient? = null
    private var url: String = prefs.serverUrl
    private var name: String = prefs.name

    fun initialName() = prefs.name
    fun initialServer() = prefs.serverUrl
    fun initialUseGps() = prefs.useGps
    fun setUseGps(v: Boolean) { prefs.useGps = v }

    private fun connectAndIdentify(server: String, displayName: String) {
        if (client == null || server != url) {
            client?.close()
            url = server
            client = JamClient(server, userId, onEvent = ::reduce, onClosed = ::onClosed)
        }
        prefs.serverUrl = server
        name = displayName
        prefs.name = displayName
        client!!.connect()
        if (displayName.isNotBlank()) client!!.identify(displayName)
    }

    /** Start matchmaking from a resolved location (GPS fix or test override). */
    fun find(server: String, displayName: String, loc: LngLat) {
        _state.update {
            it.copy(error = null, banner = null, youRows = emptyList(), oppRows = emptyList())
        }
        connectAndIdentify(server, displayName)
        client?.enqueue(loc.lng, loc.lat)
    }

    fun submitGuess(word: String) {
        if (word.length == 5) client?.guess(word.lowercase())
    }

    /** Reconnect and ask the server for the active room's full state. */
    fun resumeActive(server: String, displayName: String) {
        val rid = prefs.roomId ?: return
        connectAndIdentify(server, displayName)
        client?.resume(rid)
    }

    fun loadBoards(server: String) {
        _boards.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            runCatching { fetchBoards(server, userId, prefs.corridor) }
                .onSuccess { b -> _boards.update { BoardsState(data = b) } }
                .onFailure { e -> _boards.update { BoardsState(error = e.message ?: "failed") } }
        }
    }

    // Network dropped unexpectedly while we had a live/searching session: back
    // off briefly, reconnect, re-identify, and resume the room from the server.
    private fun onClosed(intentional: Boolean) {
        if (intentional) return
        val st = _state.value.status
        if (st != Status.IN_DUEL && st != Status.SEARCHING) return
        viewModelScope.launch {
            delay(1500)
            client?.connect()
            if (name.isNotBlank()) client?.identify(name)
            prefs.roomId?.let { client?.resume(it) }
        }
    }

    private fun reduce(event: ServerEvent) = _state.update { s ->
        when (event) {
            is ServerEvent.Searching -> s.copy(status = Status.SEARCHING, error = null)
            is ServerEvent.Matched -> {
                prefs.roomId = event.roomId
                prefs.corridor = event.corridor
                s.copy(
                    status = Status.IN_DUEL, jamLabel = event.jamLabel, opponent = event.opponent,
                    roomId = event.roomId, youRows = emptyList(), oppRows = emptyList(), banner = null,
                )
            }
            is ServerEvent.GuessYou -> s.copy(youRows = s.youRows + GuessRow(event.word, event.marks))
            is ServerEvent.GuessOpponent -> s.copy(oppRows = s.oppRows + listOf(event.marks))
            is ServerEvent.Result -> {
                prefs.roomId = null
                s.copy(status = Status.DONE, banner = resultText(event.winner, event.word))
            }
            is ServerEvent.Snapshot -> s.copy(
                status = if (event.active) Status.IN_DUEL else Status.DONE,
                jamLabel = event.jamLabel, roomId = event.roomId,
                youRows = event.you, oppRows = event.opponent,
                banner = if (event.active || event.word == null) null
                else resultText(event.winner, event.word),
            )
            is ServerEvent.ResumeFail -> {
                prefs.roomId = null
                s.copy(error = "no game to resume", roomId = null, status = Status.IDLE)
            }
            is ServerEvent.Err -> s.copy(error = event.message)
        }
    }

    private fun resultText(winner: String?, word: String): String = when (winner) {
        userId -> "You won! Word was ${word.uppercase()}"
        null -> "Draw. Word was ${word.uppercase()}"
        else -> "You lost. Word was ${word.uppercase()}"
    }

    override fun onCleared() {
        client?.close()
    }
}
