package com.jamduel

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.jamduel.ui.DuelScreen
import com.jamduel.ui.JamDuelTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            JamDuelTheme {
                DuelScreen()
            }
        }
    }
}
