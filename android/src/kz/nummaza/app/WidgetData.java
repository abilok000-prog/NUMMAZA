package kz.nummaza.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Данные виджетов. Основу считает веб-приложение (мост setWidget). Пока оно закрыто, виджет сам
 * вычитает новые покупки из уведомлений банка («pending») и переходит на следующий день.
 */
final class WidgetData {
    private static final String PREFS = "widget";
    private static final String KEY = "data";
    private static final String PENDING = "pending"; // строки «время|сумма»
    private static final int FRESH = 0xFFF2C14E;
    private static final Object LOCK = new Object();

    String label = "Сегодня можно потратить";
    String value = "—";
    String sub = "Откройте NUMMAZA";
    String spentLabel = "Потрачено сегодня";
    String spent = "0 ₸";
    String empty = "Трат пока нет";
    /** Сколько процентов дневного лимита осталось; -1 — неизвестно */
    int left = -1;
    final List<Seg> segs = new ArrayList<Seg>();

    static final class Seg {
        final int color; final long sum; final String name;
        Seg(int color, long sum, String name) { this.color = color; this.sum = sum; this.name = name; }
    }

    static void save(Context ctx, String json) {
        prefs(ctx).edit().putString(KEY, json == null ? "" : json).apply();
    }

    static WidgetData load(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        return compute(sp.getString(KEY, ""), sp.getString(PENDING, ""), day(System.currentTimeMillis()));
    }

    /** Новая трата из уведомления; то же уведомление, пришедшее повторно за 2 минуты, не считаем */
    static void addPending(Context ctx, long time, long amount) {
        synchronized (LOCK) {
            SharedPreferences sp = prefs(ctx);
            sp.edit().putString(PENDING, withPending(sp.getString(PENDING, ""), time, amount)).apply();
        }
    }

    /** Приложение забрало уведомления и посчитает их само */
    static void clearPending(Context ctx) {
        synchronized (LOCK) { prefs(ctx).edit().putString(PENDING, "").apply(); }
    }

    static String withPending(String cur, long time, long amount) {
        String[] lines = cur == null || cur.isEmpty() ? new String[0] : cur.split("\n");
        StringBuilder sb = new StringBuilder();
        for (int i = Math.max(0, lines.length - 99); i < lines.length; i++) {
            String[] p = lines[i].split("\\|");
            if (Long.parseLong(p[1]) == amount && Math.abs(Long.parseLong(p[0]) - time) < 120000) return cur;
            sb.append(lines[i]).append('\n');
        }
        return sb.append(time).append('|').append(amount).toString();
    }

    static WidgetData compute(String raw, String pending, String today) {
        WidgetData w = new WidgetData();
        long extra = 0;
        try {
            for (String l : (pending == null ? "" : pending).split("\n")) {
                if (l.isEmpty()) continue;
                String[] p = l.split("\\|");
                if (day(Long.parseLong(p[0])).equals(today)) extra += Long.parseLong(p[1]);
            }
        } catch (RuntimeException e) { extra = 0; }
        String fresh = "Новое из банка";
        long total = 0;
        try {
            if (raw != null && !raw.isEmpty()) {
                JSONObject o = new JSONObject(raw);
                w.label = o.optString("label", w.label);
                w.spentLabel = o.optString("spentLabel", w.spentLabel);
                w.empty = o.optString("empty", w.empty);
                fresh = o.optString("fresh", fresh);
                String day = o.optString("day", "");
                if (day.isEmpty()) { // данные от веб-части до 1.5
                    w.value = o.optString("value", w.value);
                    w.sub = o.optString("sub", "");
                } else if (day.equals(today)) {
                    long safe = Math.max(0, o.optLong("safe", 0) - extra);
                    w.value = money(safe);
                    w.sub = o.optString("sub", "");
                    total = o.optLong("spent", 0);
                    w.left = percent(safe, total + extra);
                    JSONArray a = o.getJSONArray("segs");
                    for (int i = 0; i < a.length(); i++) {
                        JSONObject s = a.getJSONObject(i);
                        w.segs.add(new Seg((int) (0xFF000000L | Long.parseLong(s.getString("c").substring(1), 16)), s.optLong("v", 0), s.getString("n")));
                    }
                } else {
                    long next = o.optLong("next", -1);
                    if (today.equals(o.optString("nextDay", "")) && next >= 0) {
                        long safe = Math.max(0, next - extra);
                        w.value = money(safe);
                        w.left = percent(safe, extra);
                        w.sub = "";
                    } else {
                        w.sub = o.optString("open", w.sub); // данные старше суток или новый период — не выдумываем сумму
                    }
                }
            }
        } catch (Exception ignored) { }
        if (extra > 0) w.segs.add(0, new Seg(FRESH, extra, fresh));
        w.spent = money(total + extra);
        return w;
    }

    private static int percent(long safe, long spent) {
        return safe + spent <= 0 ? 0 : (int) (100 * safe / (safe + Math.max(0, spent)));
    }

    static String money(long n) {
        String s = Long.toString(n);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            if (i > 0 && (s.length() - i) % 3 == 0) b.append('\u00a0');
            b.append(s.charAt(i));
        }
        return b.append("\u00a0₸").toString();
    }

    static String day(long time) { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(time)); }

    private static SharedPreferences prefs(Context ctx) { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
}
