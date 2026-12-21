package app.cena

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

internal class UpdateFailure(message: String) : Exception(message)

internal object UpdatePolicy {
    const val MAX_APK_BYTES = 100_000_000L
    private const val DOWNLOAD_RESERVE_BYTES = 16L * 1024 * 1024

    fun checkDownloadSpace(availableBytes: Long, apkBytes: Long, alreadyDownloadedBytes: Long = 0L) {
        // Bytes already on disk (resumable partial) do not need space again;
        // usableSpace already excludes them, so only the remainder counts.
        val remaining = (apkBytes - alreadyDownloadedBytes).coerceAtLeast(0L)
        if (availableBytes < remaining + DOWNLOAD_RESERVE_BYTES)
            throw UpdateFailure("Espaço insuficiente para baixar a atualização. Libere espaço e tente novamente.")
    }

    private fun version(value:String):List<Int>{require(Regex("[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}").matches(value));return value.split('.').map{it.toInt()}}
    fun newer(a:String,b:String):Boolean{val first=version(a);val second=version(b);for(i in 0..2)if(first[i]!=second[i])return first[i]>second[i];return false}
    /**
     * Candidate gate with one honest reason per refusal. The 0.28.48
     * release shipped the 0.28.47 APK renamed (same versionCode), and
     * the old single "signature or edition" message hid that cause.
     */
    fun verifyCandidate(
        archivePackage: String?,
        installedPackage: String,
        archiveVersionCode: Long,
        installedVersionCode: Long,
        installedSignatures: Set<List<Byte>>,
        archiveSignatures: Set<List<Byte>>
    ) {
        if (archivePackage != installedPackage)
            throw UpdateFailure("O APK é de outra edição do CENA e não pode atualizar esta instalação.")
        if (archiveVersionCode <= installedVersionCode)
            throw UpdateFailure("O APK baixado não é uma versão maior que a instalada. Tente verificar a atualização novamente.")
        if (installedSignatures.isEmpty() || installedSignatures != archiveSignatures)
            throw UpdateFailure("A assinatura do APK não corresponde à do CENA instalado.")
    }
    fun parse(release:JSONObject, parallel:Boolean=false):JSONObject{
        val tag=release.getString("tag_name");require(tag.startsWith("v"));val v=tag.substring(1);version(v)
        val filename=if(parallel) "CENA-$v-novo.apk" else "CENA-$v.apk"
        val assets=release.getJSONArray("assets");var selected:JSONObject?=null
        for(i in 0 until assets.length()){val a=assets.getJSONObject(i);if(a.optString("name")==filename)selected=a}
        val asset=selected?:throw UpdateFailure("A atualização para esta edição ainda não está disponível.")
        val hash=asset.getString("digest");require(Regex("sha256:[a-f0-9]{64}").matches(hash))
        val size=asset.getLong("size")
        if (size > MAX_APK_BYTES) throw UpdateFailure("O APK excede o limite de 100 MB do atualizador do CENA.")
        require(size > 0)
        val url=asset.getString("browser_download_url");require(url=="https://github.com/helbermoura2/cena-downloads/releases/download/$tag/$filename")
        return JSONObject().put("version",v).put("url",url).put("hash",hash.substring(7)).put("size",size)
    }
}

/** Updates are obtained exclusively from the public CENA release repository. */
class UpdateManager(private val activity: Activity, private val notify: (JSONObject) -> Unit) {
    private val executor = Executors.newSingleThreadExecutor()
    private var candidate: JSONObject? = null
    private val packageName = activity.packageName
    private fun emit(status: String, message: String, version: String = "", progress: Int? = null) =
        activity.runOnUiThread {
            if (!activity.isFinishing && !activity.isDestroyed) {
                val payload = JSONObject().put("status", status).put("message", message).put("version", version)
                if (progress != null) payload.put("progress", progress.coerceIn(0, 100))
                notify(payload)
            }
        }
    private fun connection(url: String): HttpURLConnection {
        val parsed=URL(url)
        require(parsed.protocol=="https" && parsed.host in setOf("api.github.com","github.com","release-assets.githubusercontent.com","objects.githubusercontent.com"))
        return (parsed.openConnection() as HttpURLConnection).apply { connectTimeout=15000;readTimeout=30000;instanceFollowRedirects=false;setRequestProperty("User-Agent","CENA-Android") }
    }
    private fun request(url: String, headers: Map<String, String> = emptyMap(), accepted: Set<Int> = setOf(200)): HttpURLConnection {
        var next=url
        repeat(5) {
            val c=connection(next)
            // Headers (Range, If-None-Match) must survive the redirect to the
            // asset host; every hop is revalidated against the host allowlist.
            for ((name, value) in headers) c.setRequestProperty(name, value)
            val status=c.responseCode
            if(status in 300..399 && status !in accepted){val target=c.getHeaderField("Location")?:error("Redirecionamento inválido");next=URL(URL(next),target).toString();c.disconnect()}
            else {
                if (status in accepted) return c
                c.disconnect()
                throw UpdateFailure("O serviço de atualizações está indisponível. Tente mais tarde.")
            }
        }
        error("Muitos redirecionamentos")
    }
    private fun updatesDir(): File {
        val dir = File(activity.cacheDir, "updates")
        if (!dir.isDirectory) dir.mkdirs()
        return dir
    }
    private fun checkRelease(): JSONObject {
        // ETag cache: a 304 reuses the stored body, but the reused body goes
        // through exactly the same UpdatePolicy.parse validation as a fresh one.
        val cacheFile = File(updatesDir(), "cena-release-cache.json")
        var cachedEtag: String? = null
        var cachedBody: String? = null
        try {
            if (cacheFile.isFile) {
                val stored = JSONObject(cacheFile.readText())
                val etag = stored.optString("etag").takeIf { it.isNotBlank() && it.length <= 200 }
                val body = stored.optString("body").takeIf { it.isNotEmpty() && it.length < 200000 }
                if (etag != null && body != null) { cachedEtag = etag; cachedBody = body }
            }
        } catch (_: Exception) { cachedEtag = null; cachedBody = null }
        var body: String? = null
        for (attempt in 0..1) {
            val headers = if (cachedEtag != null) mapOf("If-None-Match" to cachedEtag!!) else emptyMap()
            val conn = request("https://api.github.com/repos/helbermoura2/cena-downloads/releases/latest", headers, setOf(200, 304))
            if (conn.responseCode == 304) {
                conn.disconnect()
                if (cachedBody != null) { body = cachedBody; break }
                if (attempt == 1) throw UpdateFailure("O serviço de atualizações está indisponível. Tente mais tarde.")
                cachedEtag = null // 304 without a usable cache: retry unconditionally.
                continue
            }
            var etag: String? = null
            val fresh = try {
                etag = conn.getHeaderField("ETag")?.takeIf { it.isNotBlank() && it.length <= 200 }
                conn.inputStream.bufferedReader().use { it.readText() }
            } finally { conn.disconnect() }
            require(fresh.length < 200000)
            if (etag != null) {
                try { cacheFile.writeText(JSONObject().put("etag", etag).put("body", fresh).toString()) } catch (_: Exception) { }
            }
            body = fresh
            break
        }
        return UpdatePolicy.parse(JSONObject(body ?: error("Resposta de atualização vazia")), packageName == "app.cena.mobile.next")
    }
    fun check() { executor.execute {
        candidate = null
        emit("checking", "Consultando atualizações…")
        try {
            val info = checkRelease()
            val current = activity.packageManager.getPackageInfo(packageName, 0).versionName ?: "0.0.0"
            if (UpdatePolicy.newer(info.getString("version"), current)) {
                candidate = info
                emit("available", "Nova versão disponível.", info.getString("version"))
            } else emit("current", "O CENA está atualizado.", current)
        } catch (error: Exception) {
            emit("error", when (error) {
                is UpdateFailure -> error.message.orEmpty()
                is IOException -> "Não consegui conectar ao serviço de atualizações. Confira a conexão."
                else -> "As informações de atualização estão inválidas. Tente mais tarde."
            })
        }
    } }
    @Suppress("DEPRECATION")
    private fun signaturesOf(info: android.content.pm.PackageInfo): Set<List<Byte>> {
        // The distributed APK carries only a v2 signature (no v1 JAR
        // signing), so read the signing certificates the modern way on
        // Android 9+ and keep GET_SIGNATURES only for Android 8.
        if (Build.VERSION.SDK_INT >= 28) {
            val signers = info.signingInfo?.apkContentsSigners
            if (!signers.isNullOrEmpty()) return signers.map { it.toByteArray().toList() }.toSet()
        }
        return info.signatures?.map { it.toByteArray().toList() }?.toSet() ?: emptySet()
    }
    private fun verify(file: File) {
        val pm = activity.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28)
            PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val archive = pm.getPackageArchiveInfo(file.absolutePath, flags)
            ?: throw UpdateFailure("O arquivo baixado está incompleto ou inválido. Baixe novamente.")
        val installed = pm.getPackageInfo(packageName, flags)
        @Suppress("DEPRECATION")
        fun codeOf(info: android.content.pm.PackageInfo): Long =
            if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
        UpdatePolicy.verifyCandidate(
            archive.packageName, packageName,
            codeOf(archive), codeOf(installed),
            signaturesOf(installed), signaturesOf(archive)
        )
    }
    private fun verifyOrThrow(file: File, cleanup: () -> Unit) {
        try { verify(file) } catch (failure: UpdateFailure) {
            cleanup()
            throw failure
        } catch (_: Exception) {
            cleanup()
            throw UpdateFailure("O arquivo baixado está incompleto ou inválido. Baixe novamente.")
        }
    }
    private fun digestFile(file: File, digest: MessageDigest) {
        file.inputStream().use { input ->
            val buffer = ByteArray(32768)
            while (true) { val n = input.read(buffer); if (n < 0) break; digest.update(buffer, 0, n) }
        }
    }
    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digestFile(file, digest)
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
    private fun partialMatches(metaFile: File, info: JSONObject): Boolean = try {
        val meta = JSONObject(metaFile.readText())
        meta.optString("version") == info.getString("version") &&
            meta.optString("hash") == info.getString("hash") &&
            meta.optLong("size") == info.getLong("size")
    } catch (_: Exception) { false }
    private fun writePartialMeta(metaFile: File, info: JSONObject) {
        try {
            metaFile.writeText(JSONObject()
                .put("version", info.getString("version"))
                .put("hash", info.getString("hash"))
                .put("size", info.getLong("size")).toString())
        } catch (_: Exception) { }
    }
    /**
     * Returns the verified candidate APK, downloading (or resuming) as needed.
     * A partial download persists in cacheDir/updates across attempts, keyed by
     * version+hash+size; anything else is discarded. Size, SHA-256, package,
     * signature and versionCode are all verified before returning, exactly as
     * before — resume/cache only skip bytes, never checks.
     */
    private fun prepareCandidate(info: JSONObject, dir: File): File {
        val version = info.getString("version")
        val size = info.getLong("size")
        val hash = info.getString("hash")
        val file = File(dir, "cena-update.apk")
        val partial = File(dir, "cena-update-partial.apk")
        val metaFile = File(dir, "cena-update-partial.json")
        fun percent(bytes: Long) = if (size <= 0) 0 else (bytes * 100 / size).toInt().coerceIn(0, 100)

        // Already-verified candidate from a previous attempt: install without
        // downloading, after rechecking size, hash, package and signature.
        if (file.isFile) {
            if (file.length() == size && sha256(file) == hash) {
                verifyOrThrow(file) { file.delete() }
                emit("downloading", "Baixando atualização…", version, 100)
                return file
            }
            file.delete()
        }

        var offset = 0L
        if (partial.isFile) {
            if (partialMatches(metaFile, info) && partial.length() in 1..size) offset = partial.length()
            else { partial.delete(); metaFile.delete() }
        }
        if (offset == size) {
            // Complete partial that was never promoted (e.g. app died between
            // download and install): verify it instead of downloading again.
            if (sha256(partial) == hash) {
                verifyOrThrow(partial) { partial.delete(); metaFile.delete() }
                file.delete(); check(partial.renameTo(file)); metaFile.delete()
                emit("downloading", "Baixando atualização…", version, 100)
                return file
            }
            partial.delete(); metaFile.delete(); offset = 0L
        }

        writePartialMeta(metaFile, info)
        UpdatePolicy.checkDownloadSpace(dir.usableSpace, size, offset)
        emit("downloading", "Baixando atualização…", version, percent(offset))

        lateinit var digest: MessageDigest
        var count = offset
        var restarted = false
        while (true) {
            val headers = if (offset > 0) mapOf("Range" to "bytes=$offset-") else emptyMap()
            val conn = request(info.getString("url"), headers, setOf(200, 206, 416))
            val status = conn.responseCode
            if (status == 416) {
                // Stored partial no longer matches the asset: discard and retry
                // once from scratch.
                conn.disconnect()
                if (restarted || offset == 0L)
                    throw UpdateFailure("O download foi interrompido. Toque em Atualizar para tentar novamente.")
                partial.delete(); offset = 0L; restarted = true
                writePartialMeta(metaFile, info)
                continue
            }
            if (status == 206) {
                val rangeStart = conn.getHeaderField("Content-Range")
                    ?.let { Regex("bytes (\\d+)-").find(it)?.groupValues?.get(1)?.toLongOrNull() }
                if (rangeStart != offset) {
                    conn.disconnect()
                    if (restarted)
                        throw UpdateFailure("O download foi interrompido. Toque em Atualizar para tentar novamente.")
                    partial.delete(); offset = 0L; restarted = true
                    writePartialMeta(metaFile, info)
                    continue
                }
            }
            // A 200 answer to a Range request means the server ignored the
            // range: this same stream restarts the file from zero.
            val append = status == 206 && offset > 0
            if (!append) offset = 0L
            digest = MessageDigest.getInstance("SHA-256")
            count = offset
            if (append) digestFile(partial, digest)
            var lastPercent = percent(count)
            try {
                conn.inputStream.use { input ->
                    FileOutputStream(partial, append).use { out ->
                        val buffer = ByteArray(32768)
                        while (true) {
                            val n = input.read(buffer); if (n < 0) break
                            count += n
                            if (count > size || count > UpdatePolicy.MAX_APK_BYTES) {
                                out.close(); partial.delete(); metaFile.delete()
                                throw UpdateFailure("O arquivo baixado está incompleto ou inválido. Baixe novamente.")
                            }
                            digest.update(buffer, 0, n); out.write(buffer, 0, n)
                            val current = percent(count)
                            if (current != lastPercent) {
                                lastPercent = current
                                emit("downloading", "Baixando atualização…", version, current)
                            }
                        }
                    }
                }
            } finally { conn.disconnect() }
            break
        }
        if (count != size)
            // Short stream: keep the partial so the next attempt resumes.
            throw UpdateFailure("O download foi interrompido. Toque em Atualizar para retomar de onde parou.")
        if (digest.digest().joinToString("") { "%02x".format(it) } != hash) {
            // Corrupt bytes cannot be resumed into a valid file: discard.
            partial.delete(); metaFile.delete()
            throw UpdateFailure("O arquivo baixado está incompleto ou inválido. Baixe novamente.")
        }
        verifyOrThrow(partial) { partial.delete(); metaFile.delete() }
        file.delete(); check(partial.renameTo(file)); metaFile.delete()
        emit("downloading", "Baixando atualização…", version, 100)
        return file
    }
    fun install() { executor.execute {
        try {
        val info=candidate?:checkRelease();val v=info.getString("version");val current=activity.packageManager.getPackageInfo(packageName,0).versionName?:"0.0.0";require(UpdatePolicy.newer(v,current))
        if(Build.VERSION.SDK_INT>=26 && !activity.packageManager.canRequestPackageInstalls()){
            emit("permission","Autorize instalações pelo CENA e volte para tocar em Atualizar novamente.",v)
            activity.runOnUiThread{if(!activity.isFinishing)activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:$packageName")))};return@execute
        }
        val dir = updatesDir()
        if (!dir.isDirectory) throw UpdateFailure("Não consegui preparar o armazenamento da atualização.")
        val file = prepareCandidate(info, dir)
        val uri=FileProvider.getUriForFile(activity,"$packageName.files",file)
        emit("installing","Confirme a instalação no Android.",v)
        activity.runOnUiThread{if(!activity.isFinishing)activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))}
        } catch (error: Exception) {
            emit("error", when (error) {
                is UpdateFailure -> error.message.orEmpty()
                is IOException -> "O download foi interrompido. Confira a conexão e toque em Atualizar para retomar de onde parou."
                else -> "Não consegui preparar a instalação. Tente novamente."
            })
        }
    } }
    fun close(){executor.shutdownNow()}
}
