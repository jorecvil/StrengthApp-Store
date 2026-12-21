package com.strength.app

import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.metadata.Metadata
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import kotlinx.coroutines.*

@CapacitorPlugin(name = "StrengthHealth")
class StrengthHealth : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val write = HealthPermission.getWritePermission(ExerciseSessionRecord::class)
    private lateinit var launcher: ActivityResultLauncher<Set<String>>
    private var waiting: PluginCall? = null

    override fun load() {
        launcher = activity.registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            val call = waiting
            waiting = null
            call?.resolve(result(if (write in granted) "ready" else "denied"))
        }
    }

    private fun result(state: String) = JSObject().apply { put("state", state) }

    private fun runClient(call: PluginCall, block: suspend (HealthConnectClient) -> Unit) {
        scope.launch {
            try {
                when (HealthConnectClient.getSdkStatus(context)) {
                    HealthConnectClient.SDK_AVAILABLE -> block(HealthConnectClient.getOrCreate(context))
                    HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> call.resolve(result("install"))
                    else -> call.resolve(result("unavailable"))
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: SecurityException) {
                call.resolve(result("denied"))
            } catch (e: Exception) {
                if (waiting === call) waiting = null
                call.reject("Health Connect no está disponible. Comprueba los permisos y vuelve a intentarlo.")
            }
        }
    }

    @PluginMethod fun status(call: PluginCall) = runClient(call) {
        call.resolve(result(if (write in it.permissionController.getGrantedPermissions()) "ready" else "denied"))
    }

    @PluginMethod fun connect(call: PluginCall) = runClient(call) {
        when {
            write in it.permissionController.getGrantedPermissions() -> call.resolve(result("ready"))
            waiting != null -> call.reject("Ya hay una solicitud de permiso abierta.")
            else -> {
                waiting = call
                launcher.launch(setOf(write))
            }
        }
    }

    @PluginMethod fun disconnect(call: PluginCall) = runClient(call) {
        it.permissionController.revokeAllPermissions()
        call.resolve(result("denied"))
    }

    @PluginMethod fun manage(call: PluginCall) {
        try {
            val intent = if (HealthConnectClient.getSdkStatus(context)==HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
                Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"))
            else Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
            activity.startActivity(intent)
            call.resolve()
        } catch (_: Exception) {
            call.reject("Busca Health Connect en los ajustes de Android.")
        }
    }

    @PluginMethod fun exportSession(call: PluginCall) = runClient(call) { client ->
        if (write !in client.permissionController.getGrantedPermissions()) {
            call.resolve(result("denied"))
            return@runClient
        }
        val id = call.getString("id") ?: ""
        val start = Instant.ofEpochMilli(call.getLong("start") ?: 0L)
        val end = Instant.ofEpochMilli(call.getLong("end") ?: 0L)
        if (id.isBlank() || start <= Instant.EPOCH || end <= start || end > Instant.now()) {
            call.reject("La sesión necesita horas válidas de inicio y fin.")
            return@runClient
        }
        val zone = ZoneId.systemDefault().rules
        val clientId = UUID.nameUUIDFromBytes(("strength:" + id).toByteArray()).toString()
        val record = ExerciseSessionRecord(
            startTime = start, endTime = end,
            startZoneOffset = zone.getOffset(start), endZoneOffset = zone.getOffset(end),
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            title = "Entrenamiento de fuerza",
            metadata = Metadata.manualEntry(clientRecordId = clientId, clientRecordVersion = end.toEpochMilli())
        )
        client.insertRecords(listOf(record))
        call.resolve(result("saved"))
    }

    override fun handleOnDestroy() {
        scope.cancel()
        waiting = null
        super.handleOnDestroy()
    }
}
