package br.com.aventuradosreinos

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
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
    private var voiceWanted = false
    private var resumed = false
    private val handler = Handler(Looper.getMainLooper())
    private var permissionPending = false
    private var server: BoardServer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web = WebView(this)
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        startGameService()
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 43)
        web.webChromeClient = WebChromeClient()
        web.webViewClient = WebViewClient()
        web.addJavascriptInterface(Bridge(), "AndroidGame")
        web.loadUrl("file:///android_asset/index.html")
    }

    inner class Bridge {
        @JavascriptInterface fun publishState(json: String) { server?.updateState(json) }
        @JavascriptInterface fun tvConnected(): Boolean {
            val sv = server ?: return false
            return sv.isRunning() && System.currentTimeMillis() - sv.lastPoll < 4000
        }
        @JavascriptInterface fun setPhoneMusic(on: Boolean) { runOnUiThread { phoneMusic = on; applyMute() } }
        @JavascriptInterface fun exitApp() { runOnUiThread { shutdownAll() } }
        @JavascriptInterface fun startVoice() { runOnUiThread { startContinuous() } }
        @JavascriptInterface fun stopVoice() { runOnUiThread { stopContinuous() } }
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

    // Escuta contínua: reinicia o reconhecedor automaticamente enquanto o microfone estiver ligado.
    private val restart = Runnable { listenOnce() }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(p: Bundle?) { sendVoiceStatus("Ouvindo… diga: mago 5") }
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(v: Float) {}
        override fun onBufferReceived(b: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onError(error: Int) {
            listening = false
            if (!voiceWanted) return
            when (error) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> stopContinuous("Permissão do microfone negada.")
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> scheduleRestart(100, false)
                else -> scheduleRestart(700, true)
            }
        }
        override fun onResults(results: Bundle?) {
            listening = false
            val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            if (!list.isNullOrEmpty()) {
                val arr = org.json.JSONArray(list)
                web.evaluateJavascript("window.onVoiceResult && window.onVoiceResult($arr);", null)
            }
            scheduleRestart(100, false)
        }
        override fun onPartialResults(b: Bundle?) {}
        override fun onEvent(t: Int, b: Bundle?) {}
    }

    private fun startContinuous() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            permissionPending = true
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 42)
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            sendVoiceStatus("Reconhecimento de voz indisponível neste aparelho.")
            sendVoiceState(false)
            return
        }
        voiceWanted = true
        startGameService()
        sendVoiceState(true)
        applyMute()
        listenOnce()
    }

    private fun listenOnce() {
        if (!voiceWanted || listening) return
        try {
            if (speech == null) {
                speech = SpeechRecognizer.createSpeechRecognizer(this)
                speech?.setRecognitionListener(listener)
            }
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 700L)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 700L)
            }
            listening = true
            speech?.startListening(intent)
        } catch (e: Exception) {
            listening = false
            scheduleRestart(900, true)
        }
    }

    private fun scheduleRestart(delay: Long, recreate: Boolean) {
        if (!voiceWanted) return
        handler.removeCallbacks(restart)
        if (recreate) {
            try { speech?.destroy() } catch (_: Exception) {}
            speech = null
            listening = false
        }
        handler.postDelayed(restart, delay)
    }

    private fun stopContinuous(message: String = "Desligada") {
        voiceWanted = false
        listening = false
        handler.removeCallbacks(restart)
        try { speech?.cancel() } catch (_: Exception) {}
        applyMute()
        sendVoiceState(false)
        sendVoiceStatus(message)
    }

    // Silencia o "bip" do reconhecedor enquanto o microfone está ligado.
    // O volume de mídia só é silenciado quando a música não está tocando no celular.
    private var phoneMusic = false
    private var mutedStreams = emptySet<Int>()
    private fun applyMute() {
        val am = getSystemService(AUDIO_SERVICE) as AudioManager
        val want = if (voiceWanted && resumed) {
            if (phoneMusic) setOf(AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM)
            else setOf(AudioManager.STREAM_MUSIC, AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM)
        } else emptySet()
        for (st in mutedStreams - want) { try { am.adjustStreamVolume(st, AudioManager.ADJUST_UNMUTE, 0) } catch (_: Exception) {} }
        for (st in want - mutedStreams) { try { am.adjustStreamVolume(st, AudioManager.ADJUST_MUTE, 0) } catch (_: Exception) {} }
        mutedStreams = want
    }
    private fun setMuted(on: Boolean) { applyMute() }

    private fun sendVoiceState(on: Boolean) {
        runOnUiThread { if (::web.isInitialized) web.evaluateJavascript("window.onVoiceState && window.onVoiceState($on);", null) }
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

    override fun onPause() {
        super.onPause()
        if (voiceWanted) {
            handler.removeCallbacks(restart)
            try { speech?.cancel() } catch (_: Exception) {}
            listening = false
        }
        resumed = false
        applyMute()
    }

    override fun onResume() {
        super.onResume()
        resumed = true
        applyMute()
        if (voiceWanted) listenOnce()
    }

    // Voltar/Home não encerram o jogo: ele continua em segundo plano. Use o botão "Encerrar app".
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { moveTaskToBack(true) }

    private fun startGameService() {
        try {
            val i = Intent(this, GameService::class.java)
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i) else startService(i)
        } catch (_: Exception) {}
    }

    private fun shutdownAll() {
        voiceWanted = false
        handler.removeCallbacks(restart)
        try { speech?.cancel(); speech?.destroy() } catch (_: Exception) {}
        phoneMusic = false
        applyMute()
        try { server?.stop() } catch (_: Exception) {}
        server = null
        try { stopService(Intent(this, GameService::class.java)) } catch (_: Exception) {}
        finishAndRemoveTask()
        handler.postDelayed({ Process.killProcess(Process.myPid()) }, 400)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 42 && permissionPending) {
            permissionPending = false
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) startContinuous()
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
        voiceWanted = false
        handler.removeCallbacks(restart)
        setMuted(false)
        try { speech?.destroy() } catch (_: Exception) {}
        web.destroy()
        super.onDestroy()
    }
}
