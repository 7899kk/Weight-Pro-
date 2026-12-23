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
import androidx.compose.foundation.layout.BoxWithConstraints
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
import androidx.compose.runtime.rememberUpdatedState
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
 *   1. Softly reveals eyebrow label, then writes "AK Productions" with a glowing pen cursor
 *   2. Draws a calligraphic Aurora signature flourish underneath with a subtle glow halo
 *   3. Writes "Made By Karthik"
 *   4. Gently reveals the Weight Pro emblem, then fades smoothly into the app
 */
@Composable
fun IntroWritingScreen(
    darkTheme: Boolean,
    onFinished: () -> Unit
) {
    val primaryTitle = "AK Productions"
    val secondaryTitle = "Made By Karthik"
    val currentOnFinished by rememberUpdatedState(onFinished)

    var primaryCount by remember { mutableIntStateOf(0) }
    var secondaryCount by remember { mutableIntStateOf(0) }
    var activeLine by remember { mutableIntStateOf(1) } // 1 = primary, 2 = secondary, 0 = done
    var finished by remember { mutableStateOf(false) }

    val eyebrowAlpha = remember { Animatable(0f) }
    val flourishProgress = remember { Animatable(0f) }
    val brandBadgeAlpha = remember { Animatable(0f) }
    val screenAlpha = remember { Animatable(1f) }

    val cursorBlink by rememberInfiniteTransition(label = "pen_cursor").animateFloat(
        initialValue = 1f,
        targetValue = 0.2f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 400, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pen_cursor_alpha"
    )

    fun finishOnce() {
        if (!finished) {
            finished = true
            currentOnFinished()
        }
    }

    LaunchedEffect(Unit) {
        eyebrowAlpha.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 280, easing = FastOutSlowInEasing)
        )
        if (finished) return@LaunchedEffect

        // Step 1: Write "AK Productions"
        activeLine = 1
        for (i in 1..primaryTitle.length) {
            if (finished) return@LaunchedEffect
            primaryCount = i
            val ch = primaryTitle[i - 1]
            delay(if (ch == ' ') 105L else 68L)
        }

        // Step 2: Calligraphic signature flourish stroke
        if (finished) return@LaunchedEffect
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
            delay(if (ch == ' ') 82L else 52L)
        }
        activeLine = 0

        // Step 4: Reveal app mark subtly, pause, then fade out cleanly
        if (finished) return@LaunchedEffect
        brandBadgeAlpha.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 420, easing = FastOutSlowInEasing)
        )
        delay(850)
        if (finished) return@LaunchedEffect
        screenAlpha.animateTo(
            targetValue = 0f,
            animationSpec = tween(durationMillis = 300, easing = FastOutSlowInEasing)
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

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer { alpha = screenAlpha.value }
            .background(bgBrush)
            .testTag("intro_writing_screen")
    ) {
        val compact = maxWidth < 360.dp
        val medium = maxWidth < 410.dp
        val primaryFontSize = when {
            compact -> 27.sp
            medium -> 31.sp
            else -> 36.sp
        }
        val primaryLineHeight = when {
            compact -> 34.sp
            medium -> 38.sp
            else -> 44.sp
        }
        val primaryCursorHeight = when {
            compact -> 24.dp
            medium -> 28.dp
            else -> 32.dp
        }
        val secondaryFontSize = if (compact) 17.sp else 20.sp
        val flourishWidth = (maxWidth * 0.56f).coerceIn(160.dp, 230.dp)

        // Skip button (48.dp+ touch target via TextButton)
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
                .padding(horizontal = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Subtle eyebrow label fading in right at launch
            Text(
                text = "PRESENTING",
                fontSize = 11.sp,
                letterSpacing = 3.2.sp,
                color = mutedColor.copy(alpha = 0.72f),
                fontWeight = FontWeight.Medium,
                modifier = Modifier.graphicsLayer { alpha = eyebrowAlpha.value }
            )
            Spacer(Modifier.height(14.dp))

            // Primary handwriting-style line: "AK Productions" (never wraps mid-animation)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(primaryLineHeight.value.dp)
            ) {
                Text(
                    text = primaryTitle.take(primaryCount),
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontStyle = FontStyle.Italic,
                    fontSize = primaryFontSize,
                    lineHeight = primaryLineHeight,
                    letterSpacing = 0.3.sp,
                    color = inkColor,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    softWrap = false,
                    modifier = Modifier.testTag("intro_primary_text")
                )
                if (activeLine == 1) {
                    Spacer(Modifier.width(2.dp))
                    Box(
                        modifier = Modifier
                            .width(2.5.dp)
                            .height(primaryCursorHeight)
                            .graphicsLayer { alpha = cursorBlink }
                            .clip(RoundedCornerShape(2.dp))
                            .background(accentColor)
                    )
                }
            }

            Spacer(Modifier.height(6.dp))

            // Animated calligraphic underline flourish with subtle glow halo
            Spacer(
                modifier = Modifier
                    .width(flourishWidth)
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
                        val glowBrush = Brush.horizontalGradient(
                            listOf(
                                AuroraPrimary.copy(alpha = 0.28f),
                                AuroraViolet.copy(alpha = 0.28f),
                                AuroraSoftViolet.copy(alpha = 0.28f)
                            )
                        )
                        val stroke = Stroke(
                            width = 3.dp.toPx(),
                            cap = StrokeCap.Round,
                            join = StrokeJoin.Round
                        )
                        val glowStroke = Stroke(
                            width = 7.dp.toPx(),
                            cap = StrokeCap.Round,
                            join = StrokeJoin.Round
                        )
                        onDrawBehind {
                            val p = flourishProgress.value
                            if (p > 0f) {
                                segment.reset()
                                measure.getSegment(0f, totalLen * p, segment, true)
                                drawPath(path = segment, brush = glowBrush, style = glowStroke)
                                drawPath(path = segment, brush = brush, style = stroke)
                            }
                        }
                    }
            )

            Spacer(Modifier.height(14.dp))

            // Secondary writing line: "Made By Karthik" (single line)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(30.dp)
            ) {
                Text(
                    text = secondaryTitle.take(secondaryCount),
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Medium,
                    fontStyle = FontStyle.Italic,
                    fontSize = secondaryFontSize,
                    letterSpacing = 0.5.sp,
                    color = accentColor,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    softWrap = false,
                    modifier = Modifier.testTag("intro_secondary_text")
                )
                if (activeLine == 2) {
                    Spacer(Modifier.width(2.dp))
                    Box(
                        modifier = Modifier
                            .width(2.dp)
                            .height(19.dp)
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
                modifier = Modifier
                    .graphicsLayer { alpha = brandBadgeAlpha.value }
                    .testTag("intro_brand_badge")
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
