package com.scorpioproductions.weightpro.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.scorpioproductions.weightpro.R
import com.scorpioproductions.weightpro.ui.components.AutoUpdateHost

// ---- Weight Pro Edge Dark + Aurora v3 (indigo -> violet) ----
val EdgeBg = Color(0xFF0A0C10)
val EdgeCardBg = Color(0xFF12161D)
val EdgeCardBorder = Color(0x14FFFFFF) // ~8% white hairline
val EdgeNavBg = Color(0xF20F1319)
val EdgeSurfaceElevated = Color(0xFF1A1F27)
val EdgeMuted = Color(0xFF161B22)

val AuroraIndigo = Color(0xFF6366F1)
val AuroraPrimary = Color(0xFF8B7CFF)
val AuroraViolet = Color(0xFF7C6CFF)
val AuroraSoftViolet = Color(0xFFA99BFF)
val AuroraDeepViolet = Color(0xFF6D28D9)

val EdgeTextPrimary = Color(0xFFE9EDF3)
val EdgeTextSecondary = Color(0xFF9AA4B6)
val EdgeTextMuted = Color(0xFF7B8598)

// Status / ring accent colors matching EdgeHomePage.tsx
val RingCalories = AuroraPrimary
val RingWater = Color(0xFF4AA8FF)
val RingSleep = Color(0xFF34D399)
val RingWeight = Color(0xFFFACC15)
val TileOrange = Color(0xFFFF8A4C)
val TilePink = Color(0xFFF472B6)
val StatusSuccess = Color(0xFF34D399)
val StatusWarning = Color(0xFFFBBF24)
val StatusError = Color(0xFFF87171)

// Light theme (Aurora porcelain)
val LightBg = Color(0xFFF7F8FD)
val LightCard = Color(0xFFFFFFFF)
val LightText = Color(0xFF18182E)
val LightTextSecondary = Color(0xFF5C6278)
val LightBorder = Color(0x1F6366F1)

val DisplayFont = FontFamily(Font(R.font.space_grotesk, FontWeight.Normal))
val BodyFont = FontFamily(Font(R.font.inter, FontWeight.Normal))

val WeightProTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 34.sp,
        lineHeight = 40.sp,
        letterSpacing = (-0.5).sp
    ),
    headlineLarge = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.Bold,
        fontSize = 27.sp,
        lineHeight = 33.sp,
        letterSpacing = (-0.5).sp
    ),
    headlineMedium = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.3).sp
    ),
    titleMedium = TextStyle(
        fontFamily = DisplayFont,
        fontWeight = FontWeight.SemiBold,
        fontSize = 17.sp,
        lineHeight = 22.sp,
        letterSpacing = (-0.2).sp
    ),
    titleSmall = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 18.sp
    ),
    labelMedium = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp
    ),
    labelSmall = TextStyle(
        fontFamily = BodyFont,
        fontWeight = FontWeight.SemiBold,
        fontSize = 10.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.8.sp
    )
)

val WeightProShapes = Shapes(
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(26.dp)
)

private val DarkColorScheme = darkColorScheme(
    primary = AuroraPrimary,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF26244F),
    onPrimaryContainer = AuroraSoftViolet,
    secondary = AuroraViolet,
    onSecondary = Color.White,
    secondaryContainer = EdgeSurfaceElevated,
    onSecondaryContainer = EdgeTextPrimary,
    tertiary = StatusSuccess,
    onTertiary = EdgeBg,
    background = EdgeBg,
    onBackground = EdgeTextPrimary,
    surface = EdgeCardBg,
    onSurface = EdgeTextPrimary,
    surfaceVariant = EdgeSurfaceElevated,
    onSurfaceVariant = EdgeTextSecondary,
    outline = EdgeCardBorder,
    outlineVariant = Color(0x14FFFFFF),
    error = StatusError,
    onError = Color.White
)

private val LightColorScheme = lightColorScheme(
    primary = AuroraIndigo,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFEEF2FF),
    onPrimaryContainer = AuroraDeepViolet,
    secondary = AuroraDeepViolet,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFF1F3FA),
    onSecondaryContainer = LightText,
    tertiary = Color(0xFF10B981),
    onTertiary = Color.White,
    background = LightBg,
    onBackground = LightText,
    surface = LightCard,
    onSurface = LightText,
    surfaceVariant = Color(0xFFF1F3FA),
    onSurfaceVariant = LightTextSecondary,
    outline = LightBorder,
    outlineVariant = Color(0xFFE6E9F4),
    error = Color(0xFFDC2626),
    onError = Color.White
)

@Composable
fun WeightProTheme(
    darkTheme: Boolean = false,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        typography = WeightProTypography,
        shapes = WeightProShapes
    ) {
        content()
        // In-app GitHub auto update: downloads and installs the newer release APK.
        AutoUpdateHost()
    }
}
