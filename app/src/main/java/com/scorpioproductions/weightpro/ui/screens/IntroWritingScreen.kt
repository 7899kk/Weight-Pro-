package com.scorpioproductions.weightpro.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.R
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.AuroraViolet
import com.scorpioproductions.weightpro.ui.theme.EdgeBg
import kotlinx.coroutines.delay

/**
 * First-launch cinematic writing-text intro:
 *   1. Writes "AK Productions" with a glowing pen cursor
 *   2. Draws a calligraphic Aurora signature flourish underneath
 *   3. Writes "Made By Karthik"
 *   4. Gently reveals the Weight Pro emblem, then transitions cleanly into the app
 */
@Composable
fun IntroWritingScreen(
    darkTheme: Boolean,
    onFinished: () -> Unit
) {
    val primaryTitle = "AK Productions"
    val secondaryTitle = "Made By Karthik"

    var primaryCount by remember { mutableIntStateOf(0) }
    var secondaryCount by remember { mutableIntStateOf(0) }
    var activeLine by remember { mutableIntStateOf(1) } // 1 = primary, 2 = secondary, 0 = done
    var finished by remember { mutableStateOf(false) }

    val flourishProgress = remember { Animatable(0f) }
    val brandBadgeAlpha = remember { Animatable(0f) }
    val screenAlpha = remember { Animatable(1f) }

    val cursorBlink by rememberInfiniteTransition(label = "pen_cursor").animateFloat(
        initialValue = 1f,
        targetValue = 0.2f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 420, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pen_cursor_alpha"
    )

    fun finishOnce() {
        if (!finished) {
            finished = true
            onFinished()
        }
    }

    LaunchedEffect(Unit) {
        delay(220)
        // Step 1: Write "AK Productions"
        activeLine = 1
        for (i in 1..primaryTitle.length) {
            if (finished) return@LaunchedEffect
            primaryCount = i
            val ch = primaryTitle[i - 1]
            delay(if (ch == ' ') 110L else 72L)
        }

        // Step 2: Calligraphic signature flourish stroke
        flourishProgress.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 520, easing = FastOutSlowInEasing)
        )
        delay(120)

        // Step 3: Write "Made By Karthik"
        activeLine = 2
        for (i in 1..secondaryTitle.length) {
            if (finished) return@LaunchedEffect
            secondaryCount = i
            val ch = secondaryTitle[i - 1]
            delay(if (ch == ' ') 85L else 54L)
        }
        activeLine = 0

        // Step 4: Reveal app mark subtly, pause, then fade out cleanly
        brandBadgeAlpha.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 450, easing = FastOutSlowInEasing)
        )
        delay(900)
        screenAlpha.animateTo(
            targetValue = 0f,
            animationSpec = tween(durationMillis = 320, easing = FastOutSlowInEasing)
        )
        finishOnce()
    }

    val bgBase = MaterialTheme.colorScheme.background
    val bgBrush = remember(darkTheme, bgBase) {
        val colors = if (darkTheme) {
            listOf(EdgeBg, Color(0xFF151833), EdgeBg)
        } else {
            listOf(bgBase, Color(0xFFEEF2FF), bgBase)
        }
        Brush.verticalGradient(colors)
    }
    val inkColor = if (darkTheme) Color.White else MaterialTheme.colorScheme.onBackground
    val accentColor = if (darkTheme) AuroraSoftViolet else AuroraPrimary
    val mutedColor = MaterialTheme.colorScheme.onSurfaceVariant

    Box(
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer { alpha = screenAlpha.value }
            .background(bgBrush)
            .testTag("intro_writing_screen")
    ) {
        // Skip button (48.dp touch target)
        TextButton(
            onClick = { finishOnce() },
            modifier = Modifier
                .align(Alignment.TopEnd)
                .windowInsetsPadding(WindowInsets.statusBars)
                .padding(horizontal = 12.dp, vertical = 8.dp)
                .testTag("intro_skip_button")
        ) {
            Text("Skip", color = mutedColor, fontWeight = FontWeight.Medium)
        }

        Column(
            modifier = Modifier
                .align(Alignment.Center)
                .widthIn(max = 520.dp)
                .fillMaxWidth()
                .padding(horizontal = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Subtle eyebrow label fading in with the writing
            Text(
                text = "PRESENTING",
                fontSize = 11.sp,
                letterSpacing = 3.2.sp,
                color = mutedColor.copy(alpha = 0.7f),
                fontWeight = FontWeight.Medium
            )
            Spacer(Modifier.height(14.dp))

            // Primary handwriting-style line: "AK Productions"
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = primaryTitle.take(primaryCount),
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontStyle = FontStyle.Italic,
                    fontSize = 36.sp,
                    lineHeight = 42.sp,
                    letterSpacing = 0.4.sp,
                    color = inkColor,
                    textAlign = TextAlign.Center
                )
                if (activeLine == 1) {
                    Spacer(Modifier.width(2.dp))
                    Box(
                        modifier = Modifier
                            .width(2.5.dp)
                            .height(32.dp)
                            .graphicsLayer { alpha = cursorBlink }
                            .clip(RoundedCornerShape(2.dp))
                            .background(accentColor)
                    )
                }
            }

            Spacer(Modifier.height(6.dp))

            // Animated calligraphic underline flourish (zero per-frame Path/Brush allocations)
            Spacer(
                modifier = Modifier
                    .width(210.dp)
                    .height(18.dp)
                    .drawWithCache {
                        val w = size.width
                        val h = size.height
                        val fullPath = Path().apply {
                            moveTo(w * 0.04f, h * 0.62f)
                            cubicTo(
                                w * 0.30f, h * 0.10f,
                                w * 0.68f, h * 0.92f,
                                w * 0.96f, h * 0.34f
                            )
                        }
                        val measure = PathMeasure().apply { setPath(fullPath, false) }
                        val totalLen = measure.length
                        val segment = Path()
                        val brush = Brush.horizontalGradient(listOf(AuroraPrimary, AuroraViolet, AuroraSoftViolet))
                        val stroke = Stroke(
                            width = 3.dp.toPx(),
                            cap = StrokeCap.Round,
                            join = StrokeJoin.Round
                        )
                        onDrawBehind {
                            val p = flourishProgress.value
                            if (p > 0f) {
                                segment.reset()
                                measure.getSegment(0f, totalLen * p, segment, true)
                                drawPath(path = segment, brush = brush, style = stroke)
                            }
                        }
                    }
            )

            Spacer(Modifier.height(14.dp))

            // Secondary writing line: "Made By Karthik"
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
                modifier = Modifier.height(30.dp)
            ) {
                Text(
                    text = secondaryTitle.take(secondaryCount),
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Medium,
                    fontStyle = FontStyle.Italic,
                    fontSize = 20.sp,
                    letterSpacing = 0.6.sp,
                    color = accentColor,
                    textAlign = TextAlign.Center
                )
                if (activeLine == 2) {
                    Spacer(Modifier.width(2.dp))
                    Box(
                        modifier = Modifier
                            .width(2.dp)
                            .height(20.dp)
                            .graphicsLayer { alpha = cursorBlink }
                            .clip(RoundedCornerShape(2.dp))
                            .background(accentColor)
                    )
                }
            }

            Spacer(Modifier.height(42.dp))

            // App emblem gently fades in right before transition
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
                modifier = Modifier.graphicsLayer { alpha = brandBadgeAlpha.value }
            ) {
                Image(
                    painter = painterResource(R.drawable.ic_launcher_fg_img),
                    contentDescription = "Weight Pro Logo",
                    modifier = Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(10.dp))
                )
                Spacer(Modifier.width(10.dp))
                Text(
                    text = "WEIGHT PRO",
                    style = MaterialTheme.typography.titleMedium.copy(
                        letterSpacing = 2.sp,
                        fontWeight = FontWeight.SemiBold
                    ),
                    color = mutedColor
                )
            }
        }
    }
}
