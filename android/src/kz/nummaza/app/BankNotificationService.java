package kz.nummaza.app;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Читает уведомления банковских приложений (Kaspi, Halyk, Freedom и др.) и кладёт их текст
 * в очередь на устройстве (BankInbox). Разбирает суммы уже веб-приложение (NZ.parsePush).
 * Работает, только если пользователь сам включил доступ к уведомлениям для NUMMAZA.
 * Уведомления других приложений не читаются и никуда не отправляются.
 */
public class BankNotificationService extends NotificationListenerService {
    private static final String PREFS = "bank_seen";

    /** Подключён ли сервис к системе сейчас. Процесс убит → снова false */
    static volatile boolean connected;

    /**
     * Доступ включён, но система не подключила сервис (так бывает на Xiaomi и после обновления APK): просим подключить заново.
     * Один requestRebind не помогает: система игнорирует его, если до этого не было requestUnbind.
     */
    static void reconnect(Context ctx) {
        if (connected || !BuildInfo.BANK_NOTIF || !BankInbox.enabled(ctx)) return;
        try {
            ComponentName me = new ComponentName(ctx, BankNotificationService.class);
            if (Build.VERSION.SDK_INT >= 34) {
                // Выключать компонент здесь нельзя: Android 15 при этом забирает доступ к уведомлениям
                try { requestUnbind(me); } finally { requestRebind(me); }
            } else {
                PackageManager pm = ctx.getPackageManager();
                try {
                    pm.setComponentEnabledSetting(me, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                } finally {
                    pm.setComponentEnabledSetting(me, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
                }
            }
        } catch (Exception | LinkageError ignored) { }
    }

    @Override
    public void onListenerDisconnected() { connected = false; }

    /** Телефон перезапустил сервис: забираем уведомления, пришедшие без нас и ещё висящие в шторке */
    @Override
    public void onListenerConnected() {
        connected = true;
        try {
            long last = Long.parseLong(getSharedPreferences(PREFS, MODE_PRIVATE).getString("last", "0"));
            StatusBarNotification[] all = getActiveNotifications();
            if (last == 0) { // первый запуск: старые покупки не добавляем, но запоминаем, с какого момента считать
                getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("last", Long.toString(System.currentTimeMillis())).apply();
                return;
            }
            if (all == null) return;
            for (StatusBarNotification n : all) if (n.getPostTime() > last) onNotificationPosted(n);
        } catch (Exception ignored) { }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (sbn == null || !BankInbox.isBank(sbn.getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null || n.extras == null) return;
            Bundle x = n.extras;
            String title = str(x.getCharSequence(Notification.EXTRA_TITLE));
            String text = str(x.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (text.isEmpty()) text = str(x.getCharSequence(Notification.EXTRA_TEXT));
            if (text.isEmpty() && title.isEmpty()) return;
            BankInbox.add(this, sbn.getPackageName(), title, text, sbn.getPostTime());
            long last = Long.parseLong(getSharedPreferences(PREFS, MODE_PRIVATE).getString("last", "0"));
            if (sbn.getPostTime() > last) getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("last", Long.toString(sbn.getPostTime())).apply();
            // Виджет меняется сразу, приложение можно не открывать
            long spent = BankParse.spend(title, text);
            if (spent > 0) {
                WidgetData.addPending(this, sbn.getPostTime(), spent);
                BalanceWidget.refreshAll(this);
            }
        } catch (Exception ignored) {
            // Ошибка в одном уведомлении не должна ронять сервис
        }
    }

    private static String str(CharSequence s) {
        return s == null ? "" : s.toString().trim();
    }
}
