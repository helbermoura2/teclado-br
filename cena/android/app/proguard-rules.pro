# Keep the JavaScript contract used by the bundled WebView.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
