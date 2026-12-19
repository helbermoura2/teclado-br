# Keep the JavaScript contract used by the bundled WebView: the page calls
# CenaAndroid.<method> by name, so @JavascriptInterface methods must not be
# renamed or removed.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# WorkManager persists the worker class name in its database and instantiates
# it reflectively; renaming a worker would orphan periodic work enqueued by
# previous (unshrunk) versions after an update.
-keep class app.cena.*Worker {
    <init>(android.content.Context, androidx.work.WorkerParameters);
}

# JNI binds by symbol name (Java_app_cena_LocalAiNative_* in local_ai.cpp):
# the class and its native methods must keep their exact names.
-keep class app.cena.LocalAiNative {
    native <methods>;
}

# ONNX Runtime and ML Kit call back into Java from native code and resolve
# components reflectively. Their AARs ship consumer rules, but keep the entry
# surfaces explicit so a consumer-rule change cannot silently break the
# on-device vision/OCR/translation paths in the shrunk build.
-keep class ai.onnxruntime.** { *; }
-keep class com.google.mlkit.** { *; }
