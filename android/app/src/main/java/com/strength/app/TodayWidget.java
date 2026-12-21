package com.strength.app;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.time.LocalDate;

public class TodayWidget extends AppWidgetProvider {
    static PendingIntent open(Context ctx) {
        return PendingIntent.getActivity(ctx,0,new Intent(ctx,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    static void refresh(Context ctx) {
        AppWidgetManager manager=AppWidgetManager.getInstance(ctx);
        ComponentName component=new ComponentName(ctx,TodayWidget.class);
        if(manager.getAppWidgetIds(component).length==0) return;
        RemoteViews view=new RemoteViews(ctx.getPackageName(),R.layout.today_widget);
        SharedPreferences p=ctx.getSharedPreferences("training15",Context.MODE_PRIVATE);
        String title=LocalDate.now().toString().equals(p.getString("date",""))?p.getString("today","Entrenar"):"Ver entrenamiento de hoy";
        view.setTextViewText(R.id.widget_title,title);
        view.setOnClickPendingIntent(R.id.widget_wrap,open(ctx));
        manager.updateAppWidget(component,view);
    }
    @Override public void onUpdate(Context ctx,AppWidgetManager manager,int[] ids){refresh(ctx);}
}
