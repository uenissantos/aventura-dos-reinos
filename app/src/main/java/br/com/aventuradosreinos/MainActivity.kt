package br.com.aventuradosreinos

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.*
import android.widget.Toast
import java.net.InetAddress
import java.nio.ByteOrder

class MainActivity : Activity() {
    private lateinit var web: WebView
    private var speech: SpeechRecognizer? = null
    private var listening = false
    private var permissionPending = false
    private var server: BoardServer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.webChromeClient = WebChromeClient()
        web.webViewClient = WebViewClient()
        web.addJavascriptInterface(Bridge(), "AndroidGame")
        web.loadUrl("file:///android_asset/index.html")
    }

    inner class Bridge {
        @JavascriptInterface fun publishState(json: String) { server?.updateState(json) }
        @JavascriptInterface fun startVoice() { runOnUiThread { startSingleRecognition() } }
        @JavascriptInterface fun stopVoice() { runOnUiThread { stopListening() } }
        @JavascriptInterface fun enableTv(): String {
            return try {
                if (server == null || server?.isRunning() != true) {
                    server?.stop()
                    val candidate = BoardServer(assets, 8080)
                    candidate.start()
                    if (!candidate.isRunning()) throw IllegalStateException("Servidor não ficou ativo")
                    server = candidate
                }
                val ip = wifiIp()
                if (ip == "0.0.0.0" || ip == "127.0.0.1")
                    throw IllegalStateException("Conecte o celular ao Wi-Fi antes de ativar a TV")
                "http://$ip:8080/tv.html"
            } catch (e: Exception) {
                "ERRO AO INICIAR SERVIDOR: ${e.message ?: "servidor local indisponível"}"
            }
        }
    }

    // SpeechRecognizer é de disparo único. Não reiniciamos automaticamente:
    // isso evita o ciclo de bipes de desconectar/conectar a cada frase.
    private fun startSingleRecognition() {
        if (listening) return
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            permissionPending = true
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 42)
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            sendVoiceStatus("Reconhecimento de voz indisponível neste aparelho.")
            return
        }
        try {
            if (speech == null) speech = SpeechRecognizer.createSpeechRecognizer(this)
            listening = true
            sendVoiceStatus("Ouvindo uma jogada… fale o personagem e o número.")
            speech?.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(p: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(v: Float) {}
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onError(error: Int) {
                    listening = false
                    sendVoiceStatus("Não entendi. Toque em Ouvir jogada e tente novamente.")
                    try { speech?.cancel() } catch (_: Exception) {}
                }
                override fun onResults(results: Bundle?) {
                    listening = false
                    val phrase = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    if (!phrase.isNullOrBlank()) {
                        web.evaluateJavascript(
                            "window.onVoiceResult && window.onVoiceResult(${org.json.JSONObject.quote(phrase)});",
                            null
                        )
                        sendVoiceStatus("Comando recebido: $phrase")
                    } else sendVoiceStatus("Não reconheci a frase. Toque em Ouvir jogada novamente.")
                }
                override fun onPartialResults(b: Bundle?) {}
                override fun onEvent(t: Int, b: Bundle?) {}
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            }
            speech?.startListening(intent)
        } catch (e: Exception) {
            listening = false
            sendVoiceStatus("Falha ao iniciar o microfone. Tente novamente.")
        }
    }

    private fun sendVoiceStatus(message: String) {
        runOnUiThread {
            if (::web.isInitialized) {
                web.evaluateJavascript(
                    "window.onVoiceStatus && window.onVoiceStatus(${org.json.JSONObject.quote(message)});",
                    null
                )
            }
        }
    }

    private fun stopListening() {
        listening = false
        try { speech?.cancel() } catch (_: Exception) {}
        sendVoiceStatus("Microfone parado.")
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 42 && permissionPending) {
            permissionPending = false
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) startSingleRecognition()
            else sendVoiceStatus("Permissão do microfone negada.")
        }
    }

    private fun wifiIp(): String {
        val wifi = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
        val raw = wifi.connectionInfo.ipAddress
        val value = if (ByteOrder.nativeOrder() == ByteOrder.LITTLE_ENDIAN) raw else Integer.reverseBytes(raw)
        return InetAddress.getByAddress(
            byteArrayOf(value.toByte(), (value shr 8).toByte(), (value shr 16).toByte(), (value shr 24).toByte())
        ).hostAddress ?: "127.0.0.1"
    }

    override fun onDestroy() {
        stopListening()
        speech?.destroy()
        server?.stop()
        web.destroy()
        super.onDestroy()
    }
}
