package com.strength.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.*;

public class HealthPrivacyActivity extends Activity {
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        setTitle("Privacidad · Strength Tracker");
        ScrollView scroll=new ScrollView(this);
        LinearLayout layout=new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad=Math.round(getResources().getDisplayMetrics().density*24);
        layout.setPadding(pad,pad*2,pad,pad*2);
        TextView text=new TextView(this);
        text.setTextSize(18);
        text.setText("Strength Tracker y Health Connect\n\nSolo con tu autorización guardamos sesiones de fuerza con la fecha, la hora de inicio y la de fin. No leemos datos de Health Connect ni enviamos notas, cargas, fotos ni tu perfil.\n\nPuedes enviar una sesión desde su resumen o activar el envío de las próximas en Ajustes. Desconectar detiene los envíos. Para borrar registros anteriores usa Health Connect.\n\nEl desarrollador no recibe estos datos. Puedes entrenar sin conectar el servicio.");
        layout.addView(text);
        Button policy=new Button(this);
        policy.setText("Política de privacidad completa");
        policy.setOnClickListener(v->{
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://jorecvil.github.io/StrengthApp-Store/privacy.html"))); }
            catch(android.content.ActivityNotFoundException e) {Toast.makeText(this,"Abre jorecvil.github.io/StrengthApp-Store/privacy.html",Toast.LENGTH_LONG).show();}
        });
        layout.addView(policy);
        Button close=new Button(this);
        close.setText("Volver");
        close.setOnClickListener(v->finish());
        layout.addView(close);
        scroll.addView(layout);
        setContentView(scroll);
    }
}
