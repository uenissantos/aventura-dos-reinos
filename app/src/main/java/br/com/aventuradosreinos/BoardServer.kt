package br.com.aventuradosreinos

import android.content.res.AssetManager
import fi.iki.elonen.NanoHTTPD
import java.io.IOException
import java.util.concurrent.atomic.AtomicReference

class BoardServer(private val assets: AssetManager) : NanoHTTPD("0.0.0.0", 8080) {
    private val state = AtomicReference("{\"players\":[],\"turn\":0,\"winner\":null}")
    fun updateState(json: String) { state.set(json) }
    override fun serve(session: IHTTPSession): Response {
        val path = session.uri.trimStart('/').ifBlank { "tv.html" }
        if (path == "api/state") return newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", state.get())
            .apply { addHeader("Cache-Control", "no-store") }
        val safe = if (path.contains("..")) "tv.html" else path
        return try {
            val mime = when { safe.endsWith(".html") -> "text/html; charset=utf-8"; safe.endsWith(".css") -> "text/css; charset=utf-8"; safe.endsWith(".js") -> "application/javascript; charset=utf-8"; else -> "application/octet-stream" }
            newChunkedResponse(Response.Status.OK, mime, assets.open(safe))
        } catch (_: IOException) { newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Não encontrado") }
    }
}
