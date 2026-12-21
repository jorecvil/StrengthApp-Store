package com.strength.app;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name="TrainingTools", permissions={
    @Permission(alias="alerts", strings={Manifest.permission.POST_NOTIFICATIONS})
})
public class TrainingTools extends Plugin {
    private static final int LIMIT = 10*1024*1024;
    private SharedPreferences prefs() {
        return getContext().getSharedPreferences("training15",Context.MODE_PRIVATE);
    }
    private void state(PluginCall call) {
        JSObject status=new JSObject();
        status.put("own",prefs().contains("own"));
        status.put("peer",prefs().contains("peer"));
        call.resolve(status);
    }
    @PluginMethod public void status(PluginCall call) { state(call); }

    @PluginMethod public void connect(PluginCall call) {
        boolean peer=Boolean.TRUE.equals(call.getBoolean("peer",false));
        Intent intent=new Intent(peer?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
            .addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (!peer) intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            .putExtra(Intent.EXTRA_TITLE,"Strength-Sync-"+System.currentTimeMillis()+".json");
        try {startActivityForResult(call,intent,"selected");}
        catch(Exception e){call.reject("No hay selector de documentos");}
    }
    private int flags(String key) {
        return Intent.FLAG_GRANT_READ_URI_PERMISSION | ("own".equals(key)?Intent.FLAG_GRANT_WRITE_URI_PERMISSION:0);
    }
    private void forget(String key) {
        String path=prefs().getString(key,null);
        if (path==null) return;
        try {getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(path),flags(key));}
        catch(Exception ignored) {}
        prefs().edit().remove(key).apply();
    }
    @ActivityCallback private void selected(PluginCall call,ActivityResult result) {
        if (call==null) return;
        Uri uri=result.getData()==null?null:result.getData().getData();
        if (result.getResultCode()!=Activity.RESULT_OK || uri==null || !"content".equals(uri.getScheme())) {
            call.reject("Selección cancelada");return;
        }
        String key=Boolean.TRUE.equals(call.getBoolean("peer",false))?"peer":"own";
        if (uri.toString().equals(prefs().getString("own",null)) || uri.toString().equals(prefs().getString("peer",null))) {
            call.reject("Selecciona un archivo diferente");return;
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri,flags(key));
            forget(key);
            prefs().edit().putString(key,uri.toString()).apply();
            state(call);
        } catch(Exception e){call.reject("Este proveedor no permite conservar el acceso. Usa la copia manual.");}
    }
    @PluginMethod public void disconnect(PluginCall call) {
        forget("own");forget("peer");state(call);
    }
    @PluginMethod public void publish(PluginCall call) {
        String dest=prefs().getString("own",null);
        String data=call.getString("data");
        if(dest==null || data==null) {call.reject("Falta el archivo de este móvil");return;}
        byte[] bytes=data.getBytes(StandardCharsets.UTF_8);
        if(bytes.length>LIMIT) {call.reject("Archivo superior a 10 MB");return;}
        getBridge().execute(()->{
            try(OutputStream stream=getContext().getContentResolver().openOutputStream(Uri.parse(dest),"wt")){
                if(stream==null) throw new IOException();
                stream.write(bytes);
            } catch(Exception e){call.reject("Escritura pendiente. Comprueba Drive y los permisos.");return;}
            call.resolve();
        });
    }
    @PluginMethod public void readPeer(PluginCall call) {
        String src=prefs().getString("peer",null);
        if(src==null){call.reject("Vincula el archivo del otro dispositivo");return;}
        getBridge().execute(()->{
            try(InputStream stream=getContext().getContentResolver().openInputStream(Uri.parse(src));
                ByteArrayOutputStream data=new ByteArrayOutputStream()){
                if(stream==null) throw new IOException();
                byte[] buf=new byte[16384];
                for(int n;(n=stream.read(buf))!=-1;){
                    if (data.size()+n>LIMIT) throw new IOException();
                    data.write(buf,0,n);
                }
                JSObject result=new JSObject();
                result.put("data",data.toString("UTF-8"));
                call.resolve(result);
            }catch(Exception e){call.reject("Lectura pendiente. Comprueba Drive y los permisos.");}
        });
    }
    @PluginMethod public void widget(PluginCall call) {
        prefs().edit().putString("today",call.getString("title","Abrir entrenamiento"))
            .putString("date",call.getString("date","")).apply();
        TodayWidget.refresh(getContext());
        call.resolve();
    }
    @PluginMethod public void enableAlerts(PluginCall call) {
        if(Build.VERSION.SDK_INT>=33 && getPermissionState("alerts")!=PermissionState.GRANTED)
            requestPermissionForAlias("alerts",call,"alertsGranted");
        else alertsGranted(call);
    }
    @PermissionCallback private void alertsGranted(PluginCall call) {
        if(!getContext().getSystemService(NotificationManager.class).areNotificationsEnabled()){
            call.reject("Activa las notificaciones de Strength Tracker en Android");return;
        }
        call.resolve();
    }
    @PluginMethod public void timer(PluginCall call) {
        NotificationManager manager=getContext().getSystemService(NotificationManager.class);
        long end=call.getLong("end",0L);
        long duration=end-System.currentTimeMillis();
        if(duration<=0) {manager.cancel(150);call.resolve();return;}
        manager.createNotificationChannel(new NotificationChannel("rest15","Descanso",NotificationManager.IMPORTANCE_LOW));
        Notification notification=new Notification.Builder(getContext(),"rest15")
            .setSmallIcon(R.drawable.ic_rest).setContentTitle("Descanso entre series")
            .setWhen(end).setUsesChronometer(true).setChronometerCountDown(true)
            .setContentIntent(TodayWidget.open(getContext())).setOnlyAlertOnce(true)
            .setTimeoutAfter(duration).build();
        try {manager.notify(150,notification);call.resolve();}
        catch(SecurityException e){call.reject("Notificaciones desactivadas");}
    }
}
