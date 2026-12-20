package app.cena

import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class AssetsUpgradeTest {
    private fun findWeb(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) for (i in 0 until view.childCount) findWeb(view.getChildAt(i))?.let { return it }
        return null
    }
    private fun evaluate(scenario: ActivityScenario<MainActivity>, code: String): String {
        var output = ""; val done = CountDownLatch(1)
        scenario.onActivity { activity -> findWeb(activity.window.decorView)!!.evaluateJavascript(code) { output = it; done.countDown() } }
        assertTrue(done.await(10, TimeUnit.SECONDS))
        return output
    }
    // Poll instead of asserting instantly after a click: with the emulator
    // capped at 2 cores the WebView render can lag the evaluate callback,
    // and an instant assert fails on timing, not behaviour. Same
    // conditions, waited for, with the condition named on failure.
    private fun until(scenario: ActivityScenario<MainActivity>, code: String, seconds: Long = 20) {
        val deadline = android.os.SystemClock.uptimeMillis() + seconds * 1000
        while (!evaluate(scenario, code).contains("true")) {
            assertTrue("Condition timed out: $code", android.os.SystemClock.uptimeMillis() < deadline)
            Thread.sleep(200)
        }
    }
    @Test(timeout = 90000) fun signedUpdatePreservesDataAndShowsTheFullTitleField() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("app.cena.mobile", context.packageName)
        assertEquals("update", File(context.filesDir, "legacy-update-marker.txt").readText().trim())
        // Expected version derives from the single source of truth bundled in
        // the APK (web/version.json, also read by Gradle for versionName/Code).
        // Never hardcode it here: the 0.28.37 publication failed because this
        // test still expected 0.28.33.
        val bundled = JSONObject(context.assets.open("version.json").bufferedReader().readText())
        val version = bundled.getString("name")
        val installed = context.packageManager.getPackageInfo(context.packageName, 0)
        assertEquals(version, installed.versionName)
        assertEquals(bundled.getLong("code"), installed.longVersionCode)
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            val deadline = android.os.SystemClock.uptimeMillis()+15000
            while (!evaluate(scenario, "typeof window.CenaNativeResult").contains("function")) {
                assertTrue(android.os.SystemClock.uptimeMillis()<deadline)
                Thread.sleep(200)
            }
            until(scenario, "location.pathname.includes('/cena-$version/')")
            until(scenario, "document.querySelector('#app-version')?.textContent.includes('$version') === true")
            until(scenario, "typeof window.CenaStremioResult === 'function'")
            until(scenario, "document.querySelector('#profile-shortcut') !== null")
            evaluate(scenario, "document.querySelector('#profile-shortcut').click(); true")
            until(scenario, "document.querySelector('#stremio-connect') !== null")
            evaluate(scenario, "document.querySelector('nav [data-tab=scan]').click(); true")
            until(scenario, "document.querySelector('#pick-image') !== null")
            until(scenario, "document.querySelector('#scan-query')?.tagName === 'TEXTAREA'")
            // Scan heading is the studio line shipped in 0.28.45 (also
            // asserted verbatim by check-packaged-apk.py); expecting the
            // old 'Capturar' title timed out deterministically.
            until(scenario, "document.querySelector('main h1')?.textContent.includes('Descubra pelo') === true && document.querySelector('main h1')?.textContent.includes('olhar.') === true")
            scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
            until(scenario, "document.querySelector('#update-panel') !== null")
        }
    }
    @Test fun lateReadyAfterClosingCannotRestartStoppedExecutors() {
        lateinit var activity: MainActivity
        ActivityScenario.launch(MainActivity::class.java).use { scenario -> scenario.onActivity { activity=it } }
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            assertTrue(activity.isDestroyed)
            activity.Bridge().ready()
            activity.Bridge().ready()
        }
        InstrumentationRegistry.getInstrumentation().waitForIdleSync()
    }

}

