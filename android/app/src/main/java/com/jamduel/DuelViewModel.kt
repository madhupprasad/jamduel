package com.jamduel

import androidx.lifecycle.ViewModel
import com.jamduel.net.GuessRow
import com.jamduel.net.JamClient
import com.jamduel.net.Mark
import com.jamduel.net.ServerEvent
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlin.random.Random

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

/** Named Bangalore jams the tester can drop into (lng, lat). */
val JAMS = linkedMapOf(
    "ORR (Marathahalli)" to (77.701 to 12.956),
    "Whitefield" to (77.750 to 12.970),
    "Electronic City" to (77.670 to 12.845),
    "Airport Road" to (77.680 to 13.100),
    "Far away (no corridor)" to (77.400 to 12.500),
)

class DuelViewModel : ViewModel() {
    val userId: String = "p-" + Random.nextInt(0x10000).toString(16).padStart(4, '0')

    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state.asStateFlow()

    private var client: JamClient? = null
    private var url: String = "ws://10.0.2.2:8080"

    private fun clientFor(serverUrl: String): JamClient {
        if (client == null || serverUrl != url) {
            client?.close()
            url = serverUrl
            client = JamClient(serverUrl, userId, onEvent = ::reduce)
        }
        return client!!
    }

    fun find(serverUrl: String, jam: String) {
        val (lng, lat) = JAMS[jam] ?: return
        _state.update { it.copy(error = null, banner = null, youRows = emptyList(), oppRows = emptyList()) }
        clientFor(serverUrl).enqueue(lng, lat)
    }

    fun submitGuess(word: String) {
        if (word.length == 5) client?.guess(word.lowercase())
    }

    fun resume(serverUrl: String) {
        val rid = _state.value.roomId ?: return
        clientFor(serverUrl).resume(rid)
    }

    // Reduce a server event into UI state. Runs off the main thread (OkHttp
    // callback); MutableStateFlow.update is atomic and recomposition hops back
    // to main via collectAsState.
    private fun reduce(event: ServerEvent) = _state.update { s ->
        when (event) {
            is ServerEvent.Searching -> s.copy(status = Status.SEARCHING, error = null)
            is ServerEvent.Matched -> s.copy(
                status = Status.IN_DUEL, jamLabel = event.jamLabel, opponent = event.opponent,
                roomId = event.roomId, youRows = emptyList(), oppRows = emptyList(), banner = null,
            )
            is ServerEvent.GuessYou -> s.copy(youRows = s.youRows + GuessRow(event.word, event.marks))
            is ServerEvent.GuessOpponent -> s.copy(oppRows = s.oppRows + listOf(event.marks))
            is ServerEvent.Result -> s.copy(status = Status.DONE, banner = resultText(event.winner, event.word))
            is ServerEvent.Snapshot -> s.copy(
                status = if (event.active) Status.IN_DUEL else Status.DONE,
                jamLabel = event.jamLabel, roomId = event.roomId,
                youRows = event.you, oppRows = event.opponent,
                banner = if (event.active || event.word == null) null
                else resultText(event.winner, event.word),
            )
            is ServerEvent.ResumeFail -> s.copy(error = "no game to resume", roomId = null)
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
