package kz.nummaza.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/**
 * Виджет «Сегодня можно» на главном экране. Сумму считает веб-приложение (там все данные) и
 * передаёт через мост setWidget при каждом изменении; виджет показывает последнюю переданную.
 */
public class BalanceWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        render(ctx, mgr, ids);
    }

    /** Новые данные из веб-приложения (см. updateWidget в app/js/more.js) */
    static void save(Context ctx, String json) {
        WidgetData.save(ctx, json);
        refreshAll(ctx);
    }

    /** Перерисовать оба виджета */
    static void refreshAll(Context ctx) {
        refresh(ctx);
        TodayWidget.refresh(ctx);
    }

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, BalanceWidget.class));
        if (ids != null && ids.length > 0) render(ctx, mgr, ids);
    }

    private static void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        String pkg = ctx.getPackageName();
        int layout = ctx.getResources().getIdentifier("widget_balance", "layout", pkg);
        if (layout == 0) return;
        WidgetData d = WidgetData.load(ctx);
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(pkg, layout);
            v.setTextViewText(ctx.getResources().getIdentifier("w_label", "id", pkg), d.label);
            v.setTextViewText(ctx.getResources().getIdentifier("w_value", "id", pkg), d.value);
            v.setTextViewText(ctx.getResources().getIdentifier("w_sub", "id", pkg), d.sub);
            v.setOnClickPendingIntent(ctx.getResources().getIdentifier("w_root", "id", pkg), pi);
            mgr.updateAppWidget(id, v);
        }
    }
}
