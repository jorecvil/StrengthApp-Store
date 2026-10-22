# Strength Tracker — reglas R8/ProGuard (Fase 4)
#
# La app es 100% JS empaquetado; R8 sólo comprime el lado Java/Kotlin
# (Capacitor, plugins, ML Kit GenAI). Cualquier regla amplia hay que
# justificarla aquí.

# --- Capacitor: el bridge resuelve @CapacitorPlugin por reflexión ---
-keepattributes Signature, *Annotation*, InnerClasses, EnclosingMethod, JavascriptInterface
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.CapacitorPlugin *;
}

# Puente JS <-> Java (evaluateJavascript / @JavascriptInterface)
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# --- Gson (usado internamente por Capacitor JSON) ---
-keep class com.google.gson.reflect.TypeToken { *; }
-keep class * extends com.google.gson.reflect.TypeToken
-keepclassmembers,allowobfuscation class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# --- ML Kit GenAI (com.google.mlkit:genai-prompt, vía @capacitor/local-llm) ---
# Las clases expuestas por el SDK deben conservarse: se invocan desde Kotlin
# con nombres que sobreviven a la reescritura, pero sus implementaciones
# internas cargan servicios por nombre.
-keep class com.google.mlkit.genai.** { *; }
-keep interface com.google.mlkit.genai.** { *; }
-dontwarn com.google.mlkit.genai.**

# Dependencias opcionales de TFLite/MediaPipe que genai-prompt declara
-dontwarn org.tensorflow.lite.**
-dontwarn com.google.mlkit.common.**
-dontwarn com.google.android.gms.**

# --- Líneas de depuración útiles en los stack traces de Play Console ---
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
