package com.jamduel.net

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject

/**
 * Thin WebSocket client for the jamduel server. Every outgoing message carries
 * the userId. Incoming frames are parsed into [ServerEvent]s and handed to
 * [onEvent] (called on an OkHttp thread). [onClosed] reports drops; the caller
 * decides whether to reconnect (intentional = true means we asked to close).
 */
class JamClient(
    private val url: String,
    private val userId: String,
    private val onEvent: (ServerEvent) -> Unit,
    private val onClosed: (intentional: Boolean) -> Unit = {},
) {
    private val client = OkHttpClient()
    private var ws: WebSocket? = null
    private var closing = false

    fun connect() {
        if (ws != null) return
        closing = false
        ws = client.newWebSocket(
            Request.Builder().url(url).build(),
            object : WebSocketListener() {
                override fun onMessage(webSocket: WebSocket, text: String) {
                    runCatching { parseEvent(text) }.getOrNull()?.let(onEvent)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    ws = null
                    if (!closing) onEvent(ServerEvent.Err(t.message ?: "connection lost"))
                    onClosed(closing)
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    ws = null
                    onClosed(closing)
                }
            },
        )
    }

    fun identify(name: String) = send {
        put("type", "identify"); put("name", name)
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

    fun close() {
        closing = true
        ws?.close(1000, null)
        ws = null
    }

    private inline fun send(build: JSONObject.() -> Unit) {
        connect()
        val payload = JSONObject().apply { put("userId", userId); build() }
        ws?.send(payload.toString())
    }
}
