package kz.nummaza.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Bundle;
import android.widget.RemoteViews;

/** Виджет «Траты за сегодня»: круглая диаграмма по категориям, сколько ещё можно и кнопка «+». */
public class TodayWidget extends AppWidgetProvider {
    private static final int SIZE = 360;

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) { render(ctx, mgr, ids); }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle opts) { render(ctx, mgr, new int[]{id}); }

    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, TodayWidget.class));
        if (ids != null && ids.length > 0) render(ctx, mgr, ids);
    }

    static int id(Context ctx, String name) { return ctx.getResources().getIdentifier(name, "id", ctx.getPackageName()); }

    private static void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        int layout = ctx.getResources().getIdentifier("widget_today", "layout", ctx.getPackageName());
        if (layout == 0) return;
        WidgetData d = WidgetData.load(ctx);
        Bitmap donut = donut(d);
        for (int w : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), layout);
            v.setImageViewBitmap(id(ctx, "t_donut"), donut);
            v.setTextViewText(id(ctx, "t_spent"), d.left < 0 && d.segs.isEmpty() ? "—" : d.spent); // нет данных — не выдаём ноль за факт
            v.setContentDescription(id(ctx, "t_donut"), d.spentLabel + ": " + d.spent);
            v.setTextViewText(id(ctx, "t_label"), d.label);
            v.setTextViewText(id(ctx, "t_value"), d.value);
            Bundle o = mgr.getAppWidgetOptions(w);
            int h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            int wide = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            int rows = h == 0 || h >= 134 ? 3 : h >= 120 ? 2 : 1;
            boolean roomy = wide == 0 || wide >= 290;
            BalanceWidget.show(v, id(ctx, "t_add"), roomy);
            for (int i = 0; i < 3; i++) {
                boolean on = i < rows && i < d.segs.size();
                boolean note = i == 0 && d.segs.isEmpty(); // трат нет: одна строка-пояснение
                WidgetData.Seg s = on ? d.segs.get(i) : null;
                v.setTextViewText(id(ctx, "t_name" + i), on ? s.name : note ? (d.left < 0 && !d.sub.isEmpty() ? d.sub : d.empty) : "");
                v.setTextViewText(id(ctx, "t_sum" + i), on ? WidgetData.money(s.sum) : "");
                BalanceWidget.show(v, id(ctx, "t_row" + i), on || note);
                BalanceWidget.show(v, id(ctx, "t_dot" + i), on);
                BalanceWidget.show(v, id(ctx, "t_sum" + i), on && roomy);
                if (on) v.setTextColor(id(ctx, "t_dot" + i), s.color);
            }
            v.setOnClickPendingIntent(id(ctx, "t_root"), open(ctx, 4, null));
            v.setOnClickPendingIntent(id(ctx, "t_add"), open(ctx, 5, "add"));
            mgr.updateAppWidget(w, v);
        }
    }

    static PendingIntent open(Context ctx, int code, String what) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (what != null) i.putExtra("open", what);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Bitmap donut(WidgetData d) {
        Bitmap b = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        float w = SIZE * 0.13f;
        p.setStrokeWidth(w);
        RectF box = new RectF(w / 2, w / 2, SIZE - w / 2, SIZE - w / 2);
        p.setColor(0x33808088); // дорожка видна и на светлой, и на тёмной карточке
        c.drawArc(box, 0, 360, false, p);
        long total = 0;
        for (WidgetData.Seg s : d.segs) total += s.sum;
        if (total <= 0) return b;
        float at = -90;
        float gap = d.segs.size() > 1 ? 3f : 0f;
        for (WidgetData.Seg s : d.segs) {
            float sweep = 360f * s.sum / total;
            p.setColor(s.color);
            c.drawArc(box, at, Math.max(1f, sweep - gap), false, p);
            at += sweep;
        }
        return b;
    }
}
