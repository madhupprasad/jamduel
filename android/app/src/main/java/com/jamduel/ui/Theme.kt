package com.jamduel.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Hit = Color(0xFF3B7D3B)
val Present = Color(0xFFB8881F)
val Miss = Color(0xFF44443D)
val Accent = Color(0xFF7F77DD)
val Muted = Color(0xFF9A978A)

private val Scheme = darkColorScheme(
    primary = Accent,
    background = Color(0xFF15140F),
    surface = Color(0xFF1F1E18),
    onPrimary = Color.White,
    onBackground = Color(0xFFE9E7DC),
    onSurface = Color(0xFFE9E7DC),
)

@Composable
fun JamDuelTheme(content: @Composable () -> Unit) {
    @Suppress("UNUSED_EXPRESSION") isSystemInDarkTheme() // dev app is dark-only
    MaterialTheme(colorScheme = Scheme, content = content)
}
