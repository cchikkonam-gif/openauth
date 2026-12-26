// OpenAuth — Android (Kotlin) client
// Uses only HttpURLConnection + org.json (built into Android). Call from a
// background thread / coroutine (Dispatchers.IO), never the main thread.
package com.example.myapp

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

object OpenAuth {
    private const val OPENAUTH_URL = "https://your-openauth-server.example.com"
    private const val APP_ID = "my-app"

    fun deviceId(context: Context): String {
        val prefs = context.getSharedPreferences("openauth", Context.MODE_PRIVATE)
        var id = prefs.getString("device_id", null)
        if (id == null) {
            id = UUID.randomUUID().toString()
            prefs.edit().putString("device_id", id).apply()
        }
        return id
    }

    /** Returns null on success, or an error code like "expired" / "device_limit". */
    fun validate(context: Context, key: String): String? {
        val body = JSONObject()
            .put("key", key)
            .put("deviceId", deviceId(context))
            .put("appId", APP_ID)
            .toString()
        val conn = URL("$OPENAUTH_URL/api/validate").openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.setRequestProperty("Content-Type", "application/json")
        conn.doOutput = true
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.outputStream.use { it.write(body.toByteArray()) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val data = JSONObject(stream.bufferedReader().readText())
        return if (data.optBoolean("ok")) null else data.optString("error", "unknown")
    }
}
