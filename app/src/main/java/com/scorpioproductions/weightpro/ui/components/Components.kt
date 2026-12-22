package com.scorpioproductions.weightpro.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.FitnessCenter
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.FitnessCenter
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.domain.HealthCalculations
import com.scorpioproductions.weightpro.ui.theme.AuroraDeepViolet
import com.scorpioproductions.weightpro.ui.theme.AuroraIndigo
import com.scorpioproductions.weightpro.ui.theme.AuroraPrimary
import com.scorpioproductions.weightpro.ui.theme.AuroraSoftViolet
import com.scorpioproductions.weightpro.ui.theme.AuroraViolet
import kotlin.math.ceil
import kotlin.math.roundToInt

val AuroraGradientBrush = Brush.linearGradient(
    listOf(AuroraIndigo, AuroraViolet, AuroraSoftViolet)
)

val AuroraButtonBrush = Brush.linearGradient(
    listOf(AuroraIndigo, AuroraDeepViolet, AuroraPrimary)
)

@Composable
fun EdgeCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    padding: Dp = 16.dp,
    content: @Composable ColumnScope.() -> Unit
) {
    val shape = RoundedCornerShape(22.dp)
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.clip(shape).clickable(onClick = onClick) else Modifier),
        shape = shape,
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 0.dp,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(modifier = Modifier.padding(padding), content = content)
    }
}

@Composable
fun AuroraRing(
    value: Float,
    max: Float,
    color: Color,
    modifier: Modifier = Modifier,
    size: Dp = 92.dp,
    strokeWidth: Dp = 9.dp,
    trackColor: Color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.09f),
    content: @Composable () -> Unit = {}
) {
    val target = if (max > 0f && value.isFinite()) (value / max).coerceIn(0f, 1f) else 0f
    val progress by animateFloatAsState(
        targetValue = target,
        animationSpec = tween(durationMillis = 280, easing = FastOutSlowInEasing),
        label = "ring"
    )
    Box(modifier = modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val stroke = strokeWidth.toPx()
            val inset = stroke / 2f
            val arcSize = Size(this.size.width - stroke, this.size.height - stroke)
            drawArc(
                color = trackColor,
                startAngle = 0f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
            if (progress > 0f) {
                drawArc(
                    color = color,
                    startAngle = -90f,
                    sweepAngle = 360f * progress,
                    useCenter = false,
                    topLeft = Offset(inset, inset),
                    size = arcSize,
                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                )
            }
        }
        content()
    }
}

@Composable
fun MacroDistributionBar(
    proteinG: Double,
    carbsG: Double,
    fatG: Double,
    proteinColor: Color,
    carbsColor: Color,
    fatColor: Color,
    modifier: Modifier = Modifier
) {
    val pKcal = (proteinG * 4.0).coerceAtLeast(0.0)
    val cKcal = (carbsG * 4.0).coerceAtLeast(0.0)
    val fKcal = (fatG * 9.0).coerceAtLeast(0.0)
    val total = (pKcal + cKcal + fKcal)
    val track = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(6.dp)
            .clip(RoundedCornerShape(4.dp))
            .background(track)
    ) {
        if (total > 0.5) {
            Row(modifier = Modifier.fillMaxSize()) {
                val pW = (pKcal / total).toFloat().coerceAtLeast(0.001f)
                val cW = (cKcal / total).toFloat().coerceAtLeast(0.001f)
                val fW = (fKcal / total).toFloat().coerceAtLeast(0.001f)
                if (pKcal > 0.0) Box(Modifier.weight(pW).height(6.dp).background(proteinColor))
                if (cKcal > 0.0) Box(Modifier.weight(cW).height(6.dp).background(carbsColor))
                if (fKcal > 0.0) Box(Modifier.weight(fW).height(6.dp).background(fatColor))
            }
        }
    }
}

@Composable
fun EmptyStateCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 18.dp, horizontal = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(24.dp)
            )
        }
        Spacer(Modifier.height(10.dp))
        Text(
            text = title,
            style = MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.onSurface,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(3.dp))
        Text(
            text = subtitle,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
    }
}

@Composable
fun StatTile(
    icon: ImageVector,
    iconBg: Color,
    iconColor: Color,
    title: String,
    value: String,
    unit: String? = null,
    foot: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    testTag: String = ""
) {
    EdgeCard(
        modifier = modifier.then(if (testTag.isNotEmpty()) Modifier.testTag(testTag) else Modifier),
        onClick = onClick,
        padding = 14.dp
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(30.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(iconBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = iconColor, modifier = Modifier.size(17.dp))
            }
            Spacer(Modifier.width(8.dp))
            Text(
                text = title,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        Spacer(Modifier.height(10.dp))
        Row(verticalAlignment = Alignment.Bottom) {
            Text(
                text = value,
                style = MaterialTheme.typography.headlineMedium.copy(fontSize = 25.sp),
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1
            )
            if (!unit.isNullOrBlank()) {
                Spacer(Modifier.width(4.dp))
                Text(
                    text = unit,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 2.dp)
                )
            }
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = foot,
            style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.sp),
            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.85f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun PlanRow(
    icon: ImageVector,
    tintColors: List<Color>,
    title: String,
    subtitle: String,
    rightLabel: String,
    onClick: () -> Unit,
    testTag: String = ""
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(if (testTag.isNotEmpty()) Modifier.testTag(testTag) else Modifier)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        val iconBrush = remember(tintColors) { Brush.linearGradient(tintColors) }
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(iconBrush),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        Spacer(Modifier.width(8.dp))
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))
                .padding(horizontal = 10.dp, vertical = 5.dp)
        ) {
            Text(
                text = rightLabel,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

@Composable
fun AuroraPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    testTag: String = ""
) {
    val shape = RoundedCornerShape(16.dp)
    val disabledColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.12f)
    val disabledBrush = remember(disabledColor) {
        Brush.linearGradient(listOf(disabledColor, disabledColor))
    }
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(52.dp)
            .then(if (testTag.isNotEmpty()) Modifier.testTag(testTag) else Modifier)
            .clip(shape)
            .background(if (enabled) AuroraGradientBrush else disabledBrush)
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            color = if (enabled) Color.White else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
            style = MaterialTheme.typography.titleSmall.copy(fontSize = 15.sp),
            fontWeight = FontWeight.SemiBold
        )
    }
}

@Composable
fun EdgeTopBar(
    title: String,
    onBack: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.background.copy(alpha = 0.94f))
            .windowInsetsPadding(WindowInsets.statusBars)
            .padding(horizontal = 8.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (onBack != null) {
            IconButton(onClick = onBack, modifier = Modifier.testTag("back_button")) {
                Icon(
                    Icons.AutoMirrored.Filled.ArrowBack,
                    contentDescription = "Back",
                    tint = MaterialTheme.colorScheme.onSurface
                )
            }
        } else {
            Spacer(Modifier.width(12.dp))
        }
        Text(
            text = title,
            style = MaterialTheme.typography.headlineMedium,
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.weight(1f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        trailing?.invoke()
    }
}

data class NavTab(
    val route: String,
    val label: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector
)

val WEIGHT_PRO_TABS = listOf(
    NavTab("dashboard", "Home", Icons.Filled.Home, Icons.Outlined.Home),
    NavTab("food_log", "Food", Icons.Filled.Restaurant, Icons.Outlined.Restaurant),
    NavTab("activity", "Activity", Icons.Filled.FitnessCenter, Icons.Outlined.FitnessCenter),
    NavTab("analytics", "Stats", Icons.Filled.BarChart, Icons.Outlined.BarChart),
    NavTab("settings", "Profile", Icons.Filled.Person, Icons.Outlined.Person)
)

@Composable
fun FloatingBottomNav(
    currentRoute: String,
    onNavigate: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 560.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(26.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 0.dp,
            shadowElevation = 4.dp,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 6.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceAround,
                verticalAlignment = Alignment.CenterVertically
            ) {
                WEIGHT_PRO_TABS.forEach { tab ->
                    val active = currentRoute == tab.route
                    val tint by animateColorAsState(
                        targetValue = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        animationSpec = tween(140),
                        label = "navTint"
                    )
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .clip(RoundedCornerShape(20.dp))
                            .background(
                                if (active) MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                                else Color.Transparent
                            )
                            .clickable { onNavigate(tab.route) }
                            .testTag("nav_${tab.route}"),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = if (active) tab.selectedIcon else tab.unselectedIcon,
                            contentDescription = tab.label,
                            tint = tint,
                            modifier = Modifier.size(21.dp)
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = tab.label,
                            fontSize = 10.sp,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                            color = tint,
                            maxLines = 1
                        )
                        Spacer(Modifier.height(2.dp))
                        Box(
                            modifier = Modifier
                                .width(18.dp)
                                .height(2.5.dp)
                                .clip(RoundedCornerShape(2.dp))
                                .background(if (active) tint else Color.Transparent)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun AIChatFab(
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.size(56.dp),
        shape = RoundedCornerShape(20.dp),
        color = Color.Transparent,
        shadowElevation = 4.dp
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(20.dp))
                .background(AuroraGradientBrush)
                .clickable(onClick = onClick)
                .testTag("ai_chat_fab"),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Filled.AutoAwesome, contentDescription = "AI Coach", tint = Color.White, modifier = Modifier.size(24.dp))
        }
    }
}

@Composable
fun SimpleLineChart(
    values: List<Double>,
    lineColor: Color,
    modifier: Modifier = Modifier
) {
    val clean = remember(values) { values.filter { it.isFinite() } }
    if (clean.isEmpty()) {
        Box(modifier = modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) {
            Text(
                "Log at least one reading to see your trend",
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium
            )
        }
        return
    }
    val gridColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.07f)
    Spacer(
        modifier = modifier
            .fillMaxWidth()
            .height(150.dp)
            .padding(vertical = 8.dp)
            .drawWithCache {
                val minV = clean.minOrNull() ?: 0.0
                val maxV = clean.maxOrNull() ?: 1.0
                val span = (maxV - minV).takeIf { it > 0.01 } ?: 1.0
                val stepX = if (clean.size > 1) size.width / (clean.size - 1) else 0f
                val vPad = 8.dp.toPx()
                val gridStroke = 0.75.dp.toPx()
                val lineStroke = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                val dotRadius = 3.5.dp.toPx()
                val points = clean.mapIndexed { i, v ->
                    val x = if (clean.size > 1) i * stepX else size.width / 2f
                    val y = size.height - (((v - minV) / span).toFloat() * (size.height - vPad * 2f) + vPad)
                    Offset(x, y)
                }
                val fillPath = if (points.size > 1) {
                    Path().apply {
                        moveTo(points.first().x, size.height)
                        points.forEach { lineTo(it.x, it.y) }
                        lineTo(points.last().x, size.height)
                        close()
                    }
                } else null
                val linePath = if (points.size > 1) {
                    Path().apply {
                        points.forEachIndexed { idx, p ->
                            if (idx == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y)
                        }
                    }
                } else null
                val fillBrush = Brush.verticalGradient(listOf(lineColor.copy(alpha = 0.25f), Color.Transparent))
                val guideFracs = floatArrayOf(0.2f, 0.5f, 0.8f)

                onDrawBehind {
                    for (frac in guideFracs) {
                        val y = size.height * frac
                        drawLine(gridColor, Offset(0f, y), Offset(size.width, y), strokeWidth = gridStroke)
                    }
                    if (fillPath != null && linePath != null) {
                        drawPath(path = fillPath, brush = fillBrush)
                        drawPath(path = linePath, color = lineColor, style = lineStroke)
                    }
                    for (p in points) {
                        drawCircle(color = lineColor, radius = dotRadius, center = p)
                    }
                }
            }
    )
}

@Composable
fun SimpleBarChart(
    values: List<Pair<String, Double>>,
    barColor: Color,
    modifier: Modifier = Modifier
) {
    if (values.isEmpty()) return
    val maxVal = remember(values) {
        values.maxOfOrNull { if (it.second.isFinite()) it.second else 0.0 }?.takeIf { it > 0 } ?: 1.0
    }
    val emptyBarColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
    val labelColor = MaterialTheme.colorScheme.onSurfaceVariant
    Column(modifier = modifier.fillMaxWidth()) {
        Canvas(modifier = Modifier.fillMaxWidth().height(132.dp)) {
            val count = values.size
            val slotW = size.width / count
            val maxBarW = 24.dp.toPx()
            val topPad = 8.dp.toPx()
            val minActiveH = 4.dp.toPx()
            val minEmptyH = 2.dp.toPx()
            val corner = 6.dp.toPx()
            val barW = (slotW * 0.56f).coerceAtMost(maxBarW)
            values.forEachIndexed { i, (_, rawV) ->
                val v = if (rawV.isFinite() && rawV > 0) rawV else 0.0
                val h = ((v / maxVal).toFloat() * (size.height - topPad)).coerceAtLeast(if (v > 0) minActiveH else minEmptyH)
                val left = i * slotW + (slotW - barW) / 2f
                drawRoundRect(
                    color = if (v > 0) barColor else emptyBarColor,
                    topLeft = Offset(left, size.height - h),
                    size = Size(barW, h),
                    cornerRadius = CornerRadius(corner, corner)
                )
            }
        }
        Spacer(Modifier.height(6.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
            values.forEach { (label, _) ->
                Text(label, fontSize = 10.sp, color = labelColor, maxLines = 1)
            }
        }
    }
}

@Composable
fun WeeklyBurnFrequencyLineChart(
    points: List<HealthCalculations.WeeklyBurnFrequencyPoint>,
    burnColor: Color,
    frequencyColor: Color,
    modifier: Modifier = Modifier
) {
    if (points.isEmpty()) return
    val defaultIndex = remember(points) {
        points.indexOfLast { it.isToday }.takeIf { it >= 0 } ?: points.lastIndex
    }
    var selectedIndex by remember(points.firstOrNull()?.date, points.size) { mutableIntStateOf(defaultIndex) }
    val safeIndex = selectedIndex.coerceIn(0, points.lastIndex)
    val selected = points[safeIndex]

    val chartStats = remember(points) {
        val tb = points.sumOf { it.caloriesBurned }
        val tw = points.sumOf { it.workoutCount }
        val ad = points.count { it.workoutCount > 0 || it.caloriesBurned > 0 }
        val mb = (points.maxOfOrNull { it.caloriesBurned } ?: 0).let {
            if (it <= 0) 500 else (ceil(it / 100.0) * 100).toInt().coerceAtLeast(100)
        }
        val mw = (points.maxOfOrNull { it.workoutCount } ?: 0).coerceAtLeast(2)
        arrayOf(tb, tw, ad, mb, mw)
    }
    val totalBurn = chartStats[0]
    val totalWorkouts = chartStats[1]
    val activeDays = chartStats[2]
    val maxBurn = chartStats[3]
    val maxWorkouts = chartStats[4]

    val gridColor = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
    val mutedColor = MaterialTheme.colorScheme.onSurfaceVariant
    val surfaceColor = MaterialTheme.colorScheme.surface
    val hasData = totalBurn > 0 || totalWorkouts > 0

    Column(
        modifier = modifier
            .fillMaxWidth()
            .semantics {
                contentDescription = "Weekly calorie burn and workout frequency line chart. Total burn $totalBurn kcal, $totalWorkouts workouts across $activeDays active days."
            }
            .testTag("weekly_burn_frequency_chart"),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // KPI summary strip
        Row(
            modifier = Modifier.fillMaxWidth().testTag("weekly_burn_kpi_row"),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text("Weekly Burn", fontSize = 10.sp, color = mutedColor)
                Text("%,d kcal".format(totalBurn), fontWeight = FontWeight.Bold, fontSize = 15.sp, color = burnColor)
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Workouts", fontSize = 10.sp, color = mutedColor)
                Text("$totalWorkouts", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = frequencyColor)
            }
            Column(horizontalAlignment = Alignment.End) {
                Text("Active Days", fontSize = 10.sp, color = mutedColor)
                Text("$activeDays / ${points.size}", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
            }
        }

        // Legend + interactive selected day readout
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.size(10.dp, 3.dp).clip(RoundedCornerShape(2.dp)).background(burnColor))
                    Text("kcal burned", fontSize = 10.sp, color = mutedColor)
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.size(8.dp).clip(CircleShape).border(2.dp, frequencyColor, CircleShape))
                    Text("Workouts", fontSize = 10.sp, color = mutedColor)
                }
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.10f))
                    .padding(horizontal = 8.dp, vertical = 3.dp)
            ) {
                val wkLabel = if (selected.workoutCount == 1) "1 workout" else "${selected.workoutCount} workouts"
                Text(
                    "${selected.label} · %,d kcal · $wkLabel".format(selected.caloriesBurned),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.primary,
                    maxLines = 1
                )
            }
        }

        // Dual-axis interactive Canvas line chart
        Row(
            modifier = Modifier.fillMaxWidth().height(168.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left Y-axis (kcal)
            Column(
                modifier = Modifier.width(34.dp).fillMaxSize().padding(vertical = 8.dp),
                verticalArrangement = Arrangement.SpaceBetween,
                horizontalAlignment = Alignment.End
            ) {
                Text("$maxBurn", fontSize = 9.sp, color = burnColor.copy(alpha = 0.85f), maxLines = 1)
                Text("${maxBurn / 2}", fontSize = 9.sp, color = mutedColor, maxLines = 1)
                Text("0", fontSize = 9.sp, color = mutedColor, maxLines = 1)
            }
            Spacer(Modifier.width(6.dp))

            val guideDash = remember { PathEffect.dashPathEffect(floatArrayOf(6f, 6f)) }
            val freqDash = remember { PathEffect.dashPathEffect(floatArrayOf(12f, 8f)) }

            Spacer(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxSize()
                    .pointerInput(points.size) {
                        detectTapGestures { offset ->
                            val step = if (points.size > 1) size.width.toFloat() / (points.size - 1) else size.width.toFloat()
                            val idx = if (points.size > 1) (offset.x / step).roundToInt().coerceIn(0, points.lastIndex) else 0
                            selectedIndex = idx
                        }
                    }
                    .drawWithCache {
                        val topPad = 12.dp.toPx()
                        val bottomPad = 10.dp.toPx()
                        val chartH = (size.height - topPad - bottomPad).coerceAtLeast(1f)
                        val stepX = if (points.size > 1) size.width / (points.size - 1) else 0f

                        val burnCoords = points.mapIndexed { i, p ->
                            val x = if (points.size > 1) i * stepX else size.width / 2f
                            val y = topPad + chartH * (1f - (p.caloriesBurned.toFloat() / maxBurn.toFloat()).coerceIn(0f, 1f))
                            Offset(x, y)
                        }
                        val freqCoords = points.mapIndexed { i, p ->
                            val x = if (points.size > 1) i * stepX else size.width / 2f
                            val y = topPad + chartH * (1f - (p.workoutCount.toFloat() / maxWorkouts.toFloat()).coerceIn(0f, 1f))
                            Offset(x, y)
                        }

                        fun buildSmoothPath(coords: List<Offset>): Path = Path().apply {
                            if (coords.isEmpty()) return@apply
                            moveTo(coords.first().x, coords.first().y)
                            for (i in 0 until coords.lastIndex) {
                                val p0 = coords[i]
                                val p1 = coords[i + 1]
                                val cx = (p0.x + p1.x) / 2f
                                cubicTo(cx, p0.y, cx, p1.y, p1.x, p1.y)
                            }
                        }

                        val burnLine = if (burnCoords.size > 1) buildSmoothPath(burnCoords) else null
                        val burnFill = if (burnLine != null) {
                            Path().apply {
                                addPath(burnLine)
                                lineTo(burnCoords.last().x, topPad + chartH)
                                lineTo(burnCoords.first().x, topPad + chartH)
                                close()
                            }
                        } else null
                        val freqLine = if (freqCoords.size > 1) buildSmoothPath(freqCoords) else null
                        val burnBrush = Brush.verticalGradient(
                            colors = listOf(burnColor.copy(alpha = 0.24f), Color.Transparent),
                            startY = topPad,
                            endY = topPad + chartH
                        )
                        val gridStrokeW = 1.dp.toPx()
                        val guideStrokeW = 1.5.dp.toPx()
                        val burnStroke = Stroke(width = 2.8.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                        val freqStroke = Stroke(width = 2.3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round, pathEffect = freqDash)
                        val nodeRingStroke = Stroke(width = 2.dp.toPx())
                        val guideOffset = 4.dp.toPx()
                        val guideFracs = floatArrayOf(0f, 0.5f, 1f)

                        onDrawBehind {
                            for (frac in guideFracs) {
                                val y = topPad + chartH * frac
                                drawLine(
                                    color = gridColor,
                                    start = Offset(0f, y),
                                    end = Offset(size.width, y),
                                    strokeWidth = gridStrokeW
                                )
                            }

                            val selX = burnCoords[safeIndex].x
                            drawLine(
                                color = frequencyColor.copy(alpha = 0.25f),
                                start = Offset(selX, topPad - guideOffset),
                                end = Offset(selX, topPad + chartH),
                                strokeWidth = guideStrokeW,
                                pathEffect = guideDash
                            )

                            if (burnFill != null && burnLine != null && freqLine != null) {
                                drawPath(path = burnFill, brush = burnBrush)
                                drawPath(path = burnLine, color = burnColor, style = burnStroke)
                                drawPath(path = freqLine, color = frequencyColor, style = freqStroke)
                            }

                            burnCoords.forEachIndexed { idx, p ->
                                val isSel = idx == safeIndex
                                if (isSel) {
                                    drawCircle(burnColor.copy(alpha = 0.22f), radius = 9.dp.toPx(), center = p)
                                }
                                drawCircle(surfaceColor, radius = if (isSel) 5.dp.toPx() else 3.8.dp.toPx(), center = p)
                                drawCircle(burnColor, radius = if (isSel) 3.8.dp.toPx() else 2.8.dp.toPx(), center = p)
                            }
                            freqCoords.forEachIndexed { idx, p ->
                                val isSel = idx == safeIndex
                                if (isSel) {
                                    drawCircle(frequencyColor.copy(alpha = 0.20f), radius = 8.dp.toPx(), center = p)
                                }
                                drawCircle(surfaceColor, radius = if (isSel) 4.6.dp.toPx() else 3.5.dp.toPx(), center = p)
                                drawCircle(frequencyColor, radius = if (isSel) 4.6.dp.toPx() else 3.5.dp.toPx(), center = p, style = nodeRingStroke)
                            }
                        }
                    }
            )

            Spacer(Modifier.width(6.dp))
            // Right Y-axis (workout count)
            Column(
                modifier = Modifier.width(20.dp).fillMaxSize().padding(vertical = 8.dp),
                verticalArrangement = Arrangement.SpaceBetween,
                horizontalAlignment = Alignment.Start
            ) {
                Text("${maxWorkouts}x", fontSize = 9.sp, color = frequencyColor.copy(alpha = 0.85f), maxLines = 1)
                Text("${(maxWorkouts / 2f).roundToInt()}x", fontSize = 9.sp, color = mutedColor, maxLines = 1)
                Text("0", fontSize = 9.sp, color = mutedColor, maxLines = 1)
            }
        }

        // Interactive X-axis day chips (full 48dp touch target around compact pill)
        Row(
            modifier = Modifier.fillMaxWidth().padding(start = 40.dp, end = 26.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            points.forEachIndexed { idx, p ->
                val isSel = idx == safeIndex
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { selectedIndex = idx },
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (isSel) frequencyColor.copy(alpha = 0.14f) else Color.Transparent)
                            .padding(horizontal = 6.dp, vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (p.isToday) "Now" else p.label.take(2),
                            fontSize = 10.sp,
                            fontWeight = if (isSel || p.isToday) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSel) frequencyColor else if (p.isToday) MaterialTheme.colorScheme.onSurface else mutedColor,
                            maxLines = 1
                        )
                    }
                }
            }
        }

        if (!hasData) {
            Text(
                "Log a gym set or workout to see your 7-day calorie burn and workout trend. Tap any day to inspect.",
                fontSize = 11.sp,
                color = mutedColor
            )
        } else {
            Text(
                "Tap any day above to inspect exact burn and workout sessions.",
                fontSize = 10.sp,
                color = mutedColor
            )
        }
    }
}
