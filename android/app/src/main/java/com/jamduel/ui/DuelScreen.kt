package com.jamduel.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.material3.Divider
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.jamduel.DuelViewModel
import com.jamduel.JAMS
import com.jamduel.LngLat
import com.jamduel.Status
import com.jamduel.currentLngLat
import com.jamduel.net.Board
import com.jamduel.net.GuessRow
import com.jamduel.net.Mark
import kotlinx.coroutines.launch

private fun hasLocationPermission(ctx: Context): Boolean =
    ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED

@Composable
fun DuelScreen(vm: DuelViewModel = viewModel()) {
    var tab by remember { mutableStateOf(0) }
    var server by remember { mutableStateOf(vm.initialServer()) }

    Surface(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            TabRow(selectedTabIndex = tab) {
                Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("Play") })
                Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("Leaderboard") })
            }
            when (tab) {
                0 -> PlayTab(vm, server, onServer = { server = it })
                else -> LeaderboardTab(vm, server)
            }
        }
    }
}

@Composable
private fun PlayTab(vm: DuelViewModel, server: String, onServer: (String) -> Unit) {
    val state by vm.state.collectAsState()
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf(vm.initialName()) }
    var useGps by remember { mutableStateOf(vm.initialUseGps()) }
    var jam by remember { mutableStateOf(JAMS.keys.first()) }
    var guess by remember { mutableStateOf("") }
    var localError by remember { mutableStateOf<String?>(null) }
    var locating by remember { mutableStateOf(false) }

    fun startFind() = scope.launch {
        localError = null
        val loc: LngLat? = if (useGps) {
            locating = true
            try { currentLngLat(ctx) } finally { locating = false }
        } else JAMS[jam]
        if (loc == null) { localError = "couldn't get your location — try a test jam"; return@launch }
        vm.find(server, name, loc)
    }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted -> if (granted) startFind() else localError = "location permission needed" }

    // Auto-resume an active duel left over from a previous session.
    LaunchedEffect(Unit) {
        if (state.roomId != null && state.status == Status.IDLE) vm.resumeActive(server, name)
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("jamduel", fontSize = 22.sp, fontWeight = FontWeight.Bold)

        OutlinedTextField(
            value = name, onValueChange = { name = it.take(24) },
            label = { Text("your name") }, singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = server, onValueChange = onServer,
            label = { Text("server (phone on WiFi: ws://<mac-ip>:8787)") }, singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        Row(verticalAlignment = Alignment.CenterVertically) {
            Switch(checked = useGps, onCheckedChange = { useGps = it; vm.setUseGps(it) })
            Spacer(Modifier.width(10.dp))
            Text(if (useGps) "use my GPS location" else "use a test jam")
        }
        if (!useGps) JamPicker(jam, onPick = { jam = it })

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = {
                if (useGps && !hasLocationPermission(ctx)) {
                    permLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
                } else startFind()
            }) { Text("Find a game") }
        }

        when {
            locating -> Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(Modifier.width(18.dp).height(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text("getting your location…")
            }
            state.status == Status.SEARCHING -> Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(Modifier.width(18.dp).height(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text("finding someone in your jam…")
            }
            state.status == Status.IDLE -> Text("Set your name, then tap Find a game.", color = Muted)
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
                    label = { Text("5-letter guess") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                    modifier = Modifier.width(190.dp),
                )
                Button(
                    onClick = { vm.submitGuess(guess); guess = "" },
                    enabled = guess.length == 5 && state.status == Status.IN_DUEL,
                ) { Text("Guess") }
            }

            Text("Opponent — colours only", color = Muted, fontSize = 13.sp)
            Grid(state.oppRows.map { GuessRow(null, it) }, reveal = false)
        }

        state.banner?.let { Banner(it) }
        (state.error ?: localError)?.let { Text("⚠ $it", color = Color(0xFFE07A7A)) }
    }
}

@Composable
private fun LeaderboardTab(vm: DuelViewModel, server: String) {
    val boards by vm.boards.collectAsState()
    LaunchedEffect(Unit) { vm.loadBoards(server) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Leaderboard", fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.width(12.dp))
            OutlinedButton(onClick = { vm.loadBoards(server) }) { Text("Refresh") }
        }

        when {
            boards.loading -> Text("loading…", color = Muted)
            boards.error != null -> Text("⚠ ${boards.error}", color = Color(0xFFE07A7A))
            boards.data != null -> {
                val d = boards.data!!
                d.jam?.let { BoardCard(it.label ?: "Your jam", it.board, vm.userId) }
                BoardCard("Everyone today (${d.dayKey})", d.daily, vm.userId)
            }
            else -> Text("no data yet", color = Muted)
        }
    }
}

@Composable
private fun BoardCard(title: String, board: Board, me: String) {
    Column(
        Modifier.fillMaxWidth().background(Color(0xFF1F1E18), RoundedCornerShape(10.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(title, color = Accent, fontWeight = FontWeight.Bold)
        if (board.top.isEmpty()) {
            Text("no scores yet — play a duel!", color = Muted, fontSize = 13.sp)
        } else {
            board.top.forEachIndexed { i, row ->
                Row(Modifier.fillMaxWidth()) {
                    Text("${i + 1}. ${row.name}", modifier = Modifier.weight(1f))
                    Text("${row.score}", fontWeight = FontWeight.Bold)
                }
            }
        }
        board.you?.let {
            Divider(Modifier.padding(vertical = 4.dp), color = Color(0xFF34322A))
            Row(Modifier.fillMaxWidth()) {
                Text("you (#${it.rank})", modifier = Modifier.weight(1f), color = Accent)
                Text("${it.score}", fontWeight = FontWeight.Bold, color = Accent)
            }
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
        modifier.aspectRatio(1f).background(color, RoundedCornerShape(6.dp)),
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
        Modifier.fillMaxWidth().background(bg, RoundedCornerShape(8.dp)).padding(12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
    }
}
