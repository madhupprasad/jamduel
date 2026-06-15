package com.jamduel

import android.annotation.SuppressLint
import android.content.Context
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.gms.tasks.Task
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

data class LngLat(val lng: Double, val lat: Double)

private suspend fun <T> Task<T>.awaitOrNull(): T? = suspendCancellableCoroutine { cont ->
    addOnSuccessListener { cont.resume(it) }
    addOnFailureListener { cont.resume(null) }
}

/** One-shot current location via fused provider, with an 8s ceiling so the UI
 *  never hangs if there's no fix. Tries the cached last location first (fast,
 *  and what an emulator `geo fix` populates), then requests a fresh fix.
 *  Returns null on timeout / failure. Caller must hold location permission. */
@SuppressLint("MissingPermission")
suspend fun currentLngLat(context: Context): LngLat? = withTimeoutOrNull(8_000) {
    val client = LocationServices.getFusedLocationProviderClient(context)

    client.lastLocation.awaitOrNull()?.let {
        return@withTimeoutOrNull LngLat(it.longitude, it.latitude)
    }

    val cts = CancellationTokenSource()
    client.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, cts.token)
        .awaitOrNull()
        ?.let { LngLat(it.longitude, it.latitude) }
}
