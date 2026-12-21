package com.strength.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupDocuments")
public class BackupDocuments extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("data");
        if (data == null || data.getBytes(StandardCharsets.UTF_8).length > 10485760) {
            call.reject("Tamaño de copia no válido");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, "StrengthTracker-" + System.currentTimeMillis() + ".json");
        try {
            startActivityForResult(call, intent, "writeBackup");
        } catch (Exception ex) {
            call.reject("No hay selector de documentos disponible", ex);
        }
    }

    @ActivityCallback
    private void writeBackup(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null || !"content".equals(uri.getScheme())) {
            call.reject("Guardado cancelado");
            return;
        }
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new java.io.IOException();
                out.write(call.getString("data").getBytes(StandardCharsets.UTF_8));
            } catch (Exception ex) {
                call.reject("No se pudo escribir la copia", ex);
                return;
            }
            call.resolve();
        });
    }
}
