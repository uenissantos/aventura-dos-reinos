package br.com.aventuradosreinos

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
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
    private var server: BoardServer? = null
    private val handler = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this); setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.webChromeClient = WebChromeClient()
        web.webViewClient = WebViewClient()
        web.addJavascriptInterface(Bridge(), "AndroidGame")
        web.loadUrl("file:///android_asset/index.html")
    }

    inner class Bridge {
        @JavascriptInterface fun publishState(json: String) { server?.updateState(json) }
        @JavascriptInterface fun startVoice() { runOnUiThread { startListening() } }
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
                if (ip == "0.0.0.0" || ip == "127.0.0.1") throw IllegalStateException("Conecte o celular ao Wi-Fi antes de ativar a TV")
                "http://$ip:8080/tv.html"
            } catch (e: Exception) { "ERRO AO INICIAR SERVIDOR: ${e.message ?: "servidor local indisponível"}" }
        }
    }

    private fun startListening() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 42); return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            Toast.makeText(this, "Reconhecimento de voz indisponível.", Toast.LENGTH_LONG).show(); return
        }
        listening = true
        if (speech == null) speech = SpeechRecognizer.createSpeechRecognizer(this)
        speech?.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onError(e: Int) { if (listening) handler.postDelayed({ listenOnce() }, 1000) }
            override fun onResults(b: Bundle?) {
                val phrase = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                if (!phrase.isNullOrBlank()) web.evaluateJavascript("window.onVoiceResult && window.onVoiceResult(${org.json.JSONObject.quote(phrase)});", null)
                if (listening) handler.postDelayed({ listenOnce() }, 450)
            }
            override fun onPartialResults(b: Bundle?) {}
            override fun onEvent(t: Int, b: Bundle?) {}
        })
        listenOnce()
    }
    private fun listenOnce() {
        if (!listening) return
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
        }
        try { speech?.startListening(i) } catch (_: Exception) { handler.postDelayed({ listenOnce() }, 1200) }
    }
    private fun stopListening() { listening = false; handler.removeCallbacksAndMessages(null); speech?.cancel() }
    override fun onRequestPermissionsResult(r: Int, p: Array<out String>, g: IntArray) {
        super.onRequestPermissionsResult(r,p,g)
        if (r == 42 && g.firstOrNull() == PackageManager.PERMISSION_GRANTED) startListening()
    }
    private fun wifiIp(): String {
        val w = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
        val raw = w.connectionInfo.ipAddress
        val v = if (ByteOrder.nativeOrder() == ByteOrder.LITTLE_ENDIAN) raw else Integer.reverseBytes(raw)
        return InetAddress.getByAddress(byteArrayOf(v.toByte(), (v shr 8).toByte(), (v shr 16).toByte(), (v shr 24).toByte())).hostAddress ?: "127.0.0.1"
    }
    override fun onDestroy() { stopListening(); speech?.destroy(); server?.stop(); web.destroy(); super.onDestroy() }
}
