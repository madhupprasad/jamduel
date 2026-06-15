package com.jamduel

import android.content.Context
import kotlin.random.Random

/** Small typed wrapper over SharedPreferences for the durable bits of identity
 *  and session that must survive app relaunches. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("jamduel", Context.MODE_PRIVATE)

    // Stable user id, generated once and kept forever.
    val userId: String
        get() = sp.getString("userId", null) ?: run {
            val id = "p-" + Random.nextInt(0x1000000).toString(16).padStart(6, '0')
            sp.edit().putString("userId", id).apply()
            id
        }

    var name: String
        get() = sp.getString("name", "") ?: ""
        set(v) = sp.edit().putString("name", v).apply()

    var serverUrl: String
        get() = sp.getString("serverUrl", "ws://10.0.2.2:8787") ?: "ws://10.0.2.2:8787"
        set(v) = sp.edit().putString("serverUrl", v).apply()

    var useGps: Boolean
        get() = sp.getBoolean("useGps", true)
        set(v) = sp.edit().putBoolean("useGps", v).apply()

    // Active room + its corridor, so we can auto-resume and show the right board.
    var roomId: String?
        get() = sp.getString("roomId", null)
        set(v) = sp.edit().putString("roomId", v).apply()

    var corridor: String?
        get() = sp.getString("corridor", null)
        set(v) = sp.edit().putString("corridor", v).apply()
}
