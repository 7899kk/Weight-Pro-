# Keep kotlinx.serialization annotations and generated serializers
-keepattributes *Annotation*, InnerClasses, Signature
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class com.scorpioproductions.weightpro.data.**$$serializer { *; }
-keepclassmembers class com.scorpioproductions.weightpro.data.** {
    *** Companion;
}

# Keep Health Connect Jetpack SDK record metadata & reflection entrypoints
-keep class androidx.health.connect.client.** { *; }
-dontwarn androidx.health.connect.client.**

# Keep Retrofit/OkHttp optional warnings quiet (not used directly)
-dontwarn java.lang.invoke.**

# Keep Firebase App Check & reCAPTCHA Enterprise providers in minified release builds
-keep class com.google.firebase.appcheck.** { *; }
-keep class com.google.android.recaptcha.** { *; }
-dontwarn com.google.android.recaptcha.**

