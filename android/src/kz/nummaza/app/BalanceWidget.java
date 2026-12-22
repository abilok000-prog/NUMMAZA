package kz.nummaza.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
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

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle opts) { render(ctx, mgr, new int[]{id}); }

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
        PendingIntent open = TodayWidget.open(ctx, 2, null), add = TodayWidget.open(ctx, 5, "add");
        boolean low = d.left >= 0 && d.left < 20;
        for (int wid : ids) {
            // Размер в dp; 0 — лаунчер его не сообщил, тогда показываем всё
            Bundle o = mgr.getAppWidgetOptions(wid);
            int h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            int w = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            boolean bar = d.left >= 0 && (h == 0 || h >= 88);
            RemoteViews v = new RemoteViews(pkg, layout);
            v.setTextViewText(id(ctx, "w_label"), d.label);
            v.setTextViewText(id(ctx, "w_value"), d.value);
            v.setTextViewText(id(ctx, "w_sub"), d.left >= 0 ? d.spentLabel + ": " + d.spent : d.sub);
            v.setProgressBar(id(ctx, "w_bar"), 100, Math.max(0, d.left), false);
            v.setProgressBar(id(ctx, "w_bar_low"), 100, Math.max(0, d.left), false);
            show(v, id(ctx, "w_bar"), bar && !low);
            show(v, id(ctx, "w_bar_low"), bar && low);
            show(v, id(ctx, "w_sub"), h == 0 || h >= 110);
            show(v, id(ctx, "w_logo"), w == 0 || w >= 180);
            show(v, id(ctx, "w_add"), (w == 0 || w >= 180) && (h == 0 || h >= 84));
            v.setOnClickPendingIntent(id(ctx, "w_add"), add);
            v.setOnClickPendingIntent(id(ctx, "w_root"), open);
            mgr.updateAppWidget(wid, v);
        }
    }

    private static int id(Context ctx, String name) { return TodayWidget.id(ctx, name); }

    static void show(RemoteViews v, int id, boolean on) { v.setViewVisibility(id, on ? 0 : 8); }
}
