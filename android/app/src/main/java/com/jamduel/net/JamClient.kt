package com.jamduel.net

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject

/**
 * Thin WebSocket client for the jamduel server. Every outgoing message carries
 * the userId, matching the server's expectation. Incoming frames are parsed
 * into [ServerEvent]s and handed to [onEvent] (called on an OkHttp thread).
 */
class JamClient(
    private val url: String,
    private val userId: String,
    private val onEvent: (ServerEvent) -> Unit,
    private val onClosed: () -> Unit = {},
) {
    private val client = OkHttpClient()
    private var ws: WebSocket? = null

    fun connect() {
        if (ws != null) return
        ws = client.newWebSocket(
            Request.Builder().url(url).build(),
            object : WebSocketListener() {
                override fun onMessage(webSocket: WebSocket, text: String) {
                    runCatching { parseEvent(text) }.getOrNull()?.let(onEvent)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    ws = null
                    onEvent(ServerEvent.Err(t.message ?: "connection failed"))
                    onClosed()
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    ws = null
                    onClosed()
                }
            },
        )
    }

    fun enqueue(lng: Double, lat: Double) = send {
        put("type", "enqueue"); put("lng", lng); put("lat", lat)
    }

    fun guess(word: String) = send {
        put("type", "guess"); put("word", word)
    }

    fun resume(roomId: String) = send {
        put("type", "resume"); put("roomId", roomId)
    }

    fun cancel() = send { put("type", "cancel") }

    fun close() {
        ws?.close(1000, null)
        ws = null
    }

    private inline fun send(build: JSONObject.() -> Unit) {
        connect()
        val payload = JSONObject().apply { put("userId", userId); build() }
        ws?.send(payload.toString())
    }
}
