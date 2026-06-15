package com.jamduel.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.jamduel.DuelViewModel
import com.jamduel.JAMS
import com.jamduel.Status
import com.jamduel.net.GuessRow
import com.jamduel.net.Mark

@Composable
fun DuelScreen(vm: DuelViewModel = viewModel()) {
    val state by vm.state.collectAsState()
    var serverUrl by remember { mutableStateOf("ws://10.0.2.2:8080") }
    var jam by remember { mutableStateOf(JAMS.keys.first()) }
    var guess by remember { mutableStateOf("") }

    Surface(Modifier.fillMaxSize()) {
        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("jamduel", fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text("you are ${vm.userId}", color = Color(0xFF9A978A), fontSize = 13.sp)

            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("server") },
                modifier = Modifier.fillMaxWidth(),
            )

            JamPicker(jam, onPick = { jam = it })

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { vm.find(serverUrl, jam) }) { Text("Find a game") }
                OutlinedButton(onClick = { vm.resume(serverUrl) }) { Text("Resume") }
            }

            when (state.status) {
                Status.SEARCHING -> Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.width(18.dp).height(18.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("finding someone in your jam…")
                }
                Status.IDLE -> Text("Pick a jam and tap Find a game.")
                else -> {}
            }

            state.jamLabel?.let {
                Text("🚦 same jam: $it", color = Accent, fontWeight = FontWeight.Bold)
            }

            if (state.status != Status.IDLE && state.status != Status.SEARCHING) {
                Text("You", fontWeight = FontWeight.Bold)
                Grid(state.youRows, reveal = true)

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = guess,
                        onValueChange = { if (it.length <= 5) guess = it.filter(Char::isLetter) },
                        label = { Text("5-letter guess") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                        modifier = Modifier.width(190.dp),
                    )
                    Button(
                        onClick = { vm.submitGuess(guess); guess = "" },
                        enabled = guess.length == 5 && state.status == Status.IN_DUEL,
                    ) { Text("Guess") }
                }

                Text("Opponent — colours only", color = Color(0xFF9A978A), fontSize = 13.sp)
                Grid(state.oppRows.map { GuessRow(null, it) }, reveal = false)
            }

            state.banner?.let { Banner(it) }
            state.error?.let { Text("⚠ $it", color = Color(0xFFE07A7A)) }
        }
    }
}

@Composable
private fun JamPicker(selected: String, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { open = true }) { Text("jam: $selected") }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            JAMS.keys.forEach { name ->
                DropdownMenuItem(text = { Text(name) }, onClick = { onPick(name); open = false })
            }
        }
    }
}

@Composable
private fun Grid(rows: List<GuessRow>, reveal: Boolean) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        for (r in 0 until 6) {
            val row = rows.getOrNull(r)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                for (c in 0 until 5) {
                    Tile(
                        letter = if (reveal) row?.word?.getOrNull(c)?.uppercaseChar()?.toString() else null,
                        mark = row?.marks?.getOrNull(c),
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}

@Composable
private fun Tile(letter: String?, mark: Mark?, modifier: Modifier) {
    val color = when (mark) {
        Mark.HIT -> Hit
        Mark.PRESENT -> Present
        Mark.MISS -> Miss
        null -> Color(0xFF232219)
    }
    Box(
        modifier
            .aspectRatio(1f)
            .background(color, RoundedCornerShape(6.dp)),
        contentAlignment = Alignment.Center,
    ) {
        if (letter != null) {
            Text(letter, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Color.White)
        }
    }
}

@Composable
private fun Banner(text: String) {
    val bg = when {
        text.startsWith("You won") -> Color(0xFF234D23)
        text.startsWith("Draw") -> Color(0xFF3A3A23)
        else -> Color(0xFF4D2323)
    }
    Box(
        Modifier
            .fillMaxWidth()
            .background(bg, RoundedCornerShape(8.dp))
            .padding(12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
    }
}
