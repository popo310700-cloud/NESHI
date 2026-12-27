
package com.neshi.ai

import android.app.Service
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import android.content.pm.PackageManager
import com.openwakeword.OpenWakeWord

class ListeningService : Service() {

    companion object {
        private const val CHANNEL_ID = "neshi_listening"
        private const val NOTIFICATION_ID = 101
        private const val TAG = "NESHI"
    }

    private var detector: OpenWakeWord? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(
        intent: Intent?,
        flags: Int,
        startId: Int
    ): Int {

        val notification = buildNotification(
            "NESHI siap menunggu panggilanmu."
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        startWakeWordDetection()

        return START_STICKY
    }

    private fun startWakeWordDetection() {
        if (detector != null) return

        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            updateNotification("Izin mikrofon belum diberikan.")
            stopSelf()
            return
        }

        try {
            detector = OpenWakeWord.Builder(this)
                .setModel(OpenWakeWord.BuiltInModel.HEY_JARVIS)
                .setThreshold(0.5f)
                .setDebounceMs(3000L)
                .build()

            detector?.start { score ->
                Log.d(TAG, "Wake word terdeteksi: $score")

                updateNotification(
                    "Panggilan terdeteksi! NESHI mendengarkan."
                )
            }

            Log.d(TAG, "Wake word detector aktif")

        } catch (e: Exception) {
            Log.e(TAG, "Gagal mengaktifkan detector", e)
            updateNotification("Gagal mengaktifkan pendeteksi suara.")
        }
    }

    private fun buildNotification(message: String): Notification {
        return Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("NESHI sedang aktif")
            .setContentText(message)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .build()
    }

    private fun updateNotification(message: String) {
        val manager =
            getSystemService(NotificationManager::class.java)

        manager.notify(
            NOTIFICATION_ID,
            buildNotification(message)
        )
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "NESHI Background Listening",
                NotificationManager.IMPORTANCE_LOW
            )

            val manager =
                getSystemService(NotificationManager::class.java)

            manager.createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        detector?.stop()
        detector?.release()
        detector = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? {
        return null
    }
}
