package app.cena

import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class StoryArtworkTest {
    private fun findWeb(view:View):WebView?{
        if(view is WebView)return view
        if(view is ViewGroup)for(i in 0 until view.childCount)findWeb(view.getChildAt(i))?.let{return it}
        return null
    }
    private fun evaluate(scenario:ActivityScenario<MainActivity>,code:String):String{
        var result="";val latch=CountDownLatch(1)
        scenario.onActivity{findWeb(it.window.decorView)!!.evaluateJavascript(code){value->result=value;latch.countDown()}}
        assertTrue(latch.await(10,TimeUnit.SECONDS));return result
    }
    private fun until(scenario:ActivityScenario<MainActivity>,code:String,seconds:Long=30){
        val deadline=android.os.SystemClock.elapsedRealtime()+seconds*1000
        while(evaluate(scenario,code)!="true"){assertTrue("Story condition timed out: $code",android.os.SystemClock.elapsedRealtime()<deadline);Thread.sleep(200)}
    }
    @Test(timeout=150000) fun pianistPosterLoadsThroughAndroidAndExportsIntoTheActualStoryCanvas(){
        assertFalse(StoryArtwork.allowed("http://images.metahub.space/poster.jpg"));assertFalse(StoryArtwork.allowed("https://example.org/image.jpg"));assertFalse(StoryArtwork.allowed("https://user@image.tmdb.org/image.jpg"))
        ActivityScenario.launch(MainActivity::class.java).use{scenario->
            until(scenario,"typeof window.CenaStoryArtworkResult==='function'")
            // Test isolation: a previous instrumented test can leave the
            // saved screen session on another tab (scan/connect), and the
            // reload would restore that tab, so the home poster card never
            // appears. Go home and clear the session before seeding.
            // cena.local.items.v1 is a managed key: the native SQLite
            // store wins over localStorage, so seed through the bridge
            // too or a previous test's items silently replace the seed.
            // cena.story.notes.v1 is also a managed key: a note saved by
            // an earlier test in the same session (e.g. an invalid
            // rating) would keep #share-story disabled after the poster
            // loads, failing the posterLoaded/share assert below.
            evaluate(scenario,"document.querySelector('nav [data-tab=home]')?.click();localStorage.removeItem('cena.screen-session.v1');localStorage.removeItem('cena.story.notes.v1');window.CenaAndroid?.dataPut?.('cena.story.notes.v1','{}');localStorage.setItem('cena.connection.v1',JSON.stringify({apiBase:'local'}));const seed=JSON.stringify([{id:'tt0253474',type:'movie',name:'The Pianist',year:'2002',status:'watchlist',poster:'https://images.metahub.space/poster/medium/tt0253474/img'}]);localStorage.setItem('cena.local.items.v1',seed);window.CenaAndroid?.dataPut?.('cena.local.items.v1',seed);location.reload();true")
            until(scenario,"typeof window.CenaStoryArtworkResult==='function' && document.querySelector('.poster-card[data-id=tt0253474]')!==null")
            evaluate(scenario,"document.querySelector('.poster-card[data-id=tt0253474]').click();true")
            until(scenario,"document.querySelector('#share-title')!==null")
            evaluate(scenario,"document.querySelector('#share-title').click();true")
            // Real poster over the network on a 2-core emulator: wait
            // longer, and if the editor itself declares an error, use its
            // own retry once, as a user would. Ready + posterLoaded +
            // pixel asserts below are unchanged.
            val storyDeadline=android.os.SystemClock.elapsedRealtime()+90000
            var retried=false
            while(evaluate(scenario,"document.querySelector('#story-status')?.dataset.state==='ready'")!="true"){
                assertTrue("Story condition timed out: story-status ready (state="+evaluate(scenario,"document.querySelector('#story-status')?.dataset.state||'absent'")+")",android.os.SystemClock.elapsedRealtime()<storyDeadline)
                if(!retried&&evaluate(scenario,"document.querySelector('#story-status')?.dataset.state==='error' && !document.querySelector('#retry-story')?.hidden")=="true"){retried=true;evaluate(scenario,"document.querySelector('#retry-story').click();true")}
                Thread.sleep(300)
            }
            until(scenario,"document.querySelector('#story-canvas')?.dataset.posterLoaded==='true' && !document.querySelector('#share-story')?.disabled",30)
            evaluate(scenario,"document.querySelector('#story-rating').value='8,53';document.querySelector('#story-rating').dispatchEvent(new Event('input'));document.querySelector('#story-caption').value='Um filme inesquecível.';document.querySelector('#story-caption').dispatchEvent(new Event('input'));document.querySelector('#story-title').value='O Pianista';document.querySelector('#story-title').dispatchEvent(new Event('input'));true")
            assertEquals("true",evaluate(scenario,"document.querySelector('#story-canvas').dataset.storyRating==='8.53' && document.querySelector('#story-canvas').dataset.storyTitle==='O Pianista' && document.querySelector('#story-canvas').dataset.layoutVersion==='3'"))
            val encoded=JSONArray("["+evaluate(scenario,"document.querySelector('#story-canvas').toDataURL('image/png')")+"]").getString(0).substringAfter(',')
            val bytes=Base64.decode(encoded,Base64.DEFAULT);val bitmap=BitmapFactory.decodeByteArray(bytes,0,bytes.size)
            assertEquals(1080,bitmap.width);assertEquals(1920,bitmap.height)
            val colors=mutableSetOf<Int>();for(y in 240..1200 step 40)for(x in 200..880 step 40)colors.add(bitmap.getPixel(x,y))
            assertTrue("Real poster pixels must be present, not an empty placeholder",colors.size>100);bitmap.recycle()
            File(InstrumentationRegistry.getInstrumentation().targetContext.filesDir,"story-with-poster.png").writeBytes(bytes)
            println("The Pianist real native poster rendered in exportable 1080x1920 PNG; distinct sampled poster colors: ${colors.size}")
        }
    }
}
