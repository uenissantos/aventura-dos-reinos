package br.com.aventuradosreinos

import android.content.res.AssetManager
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.Charset
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread

class BoardServer(private val assets: AssetManager, private val port: Int = 8080) {
    private val state = AtomicReference("{\"players\":[],\"turn\":0,\"winner\":null}")
    private val running = AtomicBoolean(false)
    @Volatile private var socket: ServerSocket? = null
    @Volatile var lastPoll: Long = 0L

    fun updateState(json: String) { state.set(json) }

    @Synchronized
    fun start() {
        if (running.get()) return
        val ss = ServerSocket(port, 32, java.net.InetAddress.getByName("0.0.0.0"))
        ss.reuseAddress = true
        socket = ss
        running.set(true)
        thread(name = "AventuraHTTP", isDaemon = true) {
            while (running.get()) {
                try {
                    val client = ss.accept()
                    thread(name = "AventuraHTTP-client", isDaemon = true) { handle(client) }
                } catch (_: Exception) {
                    if (!running.get()) break
                }
            }
        }
    }

    fun isRunning(): Boolean = running.get() && socket?.isBound == true && !socket!!.isClosed

    @Synchronized
    fun stop() {
        running.set(false)
        try { socket?.close() } catch (_: Exception) {}
        socket = null
    }

    private fun handle(client: Socket) {
        client.use { s ->
            try {
                s.soTimeout = 5000
                val input = BufferedInputStream(s.getInputStream())
                val line = readLine(input) ?: return
                val parts = line.split(" ")
                val path = if (parts.size >= 2) parts[1].substringBefore("?") else "/"
                while (true) {
                    val header = readLine(input) ?: break
                    if (header.isEmpty()) break
                }
                val output = BufferedOutputStream(s.getOutputStream())
                when {
                    path == "/health" -> respond(output, "200 OK", "text/plain; charset=utf-8", "OK - Aventura dos Reinos servidor ativo".toByteArray())
                    path == "/api/state" -> { lastPoll = System.currentTimeMillis(); respond(output, "200 OK", "application/json; charset=utf-8", state.get().toByteArray(Charset.forName("UTF-8")), "Cache-Control: no-store\r\n") }
                    else -> {
                        val asset = if (path == "/" || path == "/tv.html") "tv.html" else path.removePrefix("/")
                        if (asset.contains("..")) {
                            respond(output, "400 Bad Request", "text/plain; charset=utf-8", "Caminho inválido".toByteArray())
                        } else {
                            try {
                                val bytes = assets.open(asset).use { it.readBytes() }
                                val mime = when {
                                    asset.endsWith(".html") -> "text/html; charset=utf-8"
                                    asset.endsWith(".css") -> "text/css; charset=utf-8"
                                    asset.endsWith(".js") -> "application/javascript; charset=utf-8"
                                    asset.endsWith(".png") -> "image/png"
                                    asset.endsWith(".jpg") -> "image/jpeg"
                                    asset.endsWith(".webp") -> "image/webp"
                                    asset.endsWith(".mp3") -> "audio/mpeg"
                                    else -> "application/octet-stream"
                                }
                                respond(output, "200 OK", mime, bytes)
                            } catch (_: Exception) {
                                respond(output, "404 Not Found", "text/plain; charset=utf-8", "Arquivo não encontrado: $asset".toByteArray(Charset.forName("UTF-8")))
                            }
                        }
                    }
                }
                output.flush()
            } catch (_: Exception) {}
        }
    }

    private fun respond(out: BufferedOutputStream, status: String, type: String, body: ByteArray, extra: String = "") {
        val header = "HTTP/1.1 $status\r\nContent-Type: $type\r\nContent-Length: ${body.size}\r\nConnection: close\r\nAccess-Control-Allow-Origin: *\r\n$extra\r\n"
        out.write(header.toByteArray(Charset.forName("UTF-8")))
        out.write(body)
    }

    private fun readLine(input: BufferedInputStream): String? {
        val bytes = ArrayList<Byte>()
        while (true) {
            val b = input.read()
            if (b == -1) return if (bytes.isEmpty()) null else String(bytes.toByteArray(), Charset.forName("UTF-8"))
            if (b == 10) break
            if (b != 13) bytes.add(b.toByte())
            if (bytes.size > 8192) return null
        }
        return String(bytes.toByteArray(), Charset.forName("UTF-8"))
    }
}
