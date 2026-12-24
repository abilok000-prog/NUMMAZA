package kz.nummaza.app;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/** Сервис уведомлений банка без телефона: переподключение и покупки, пропущенные за время простоя. Запускает run.sh. */
public class BankListenTest {
    static StatusBarNotification kaspi(long time) {
        StatusBarNotification s = new StatusBarNotification();
        s.pkg = "kz.kaspi.mobile"; s.time = time;
        s.n.extras.m.put(Notification.EXTRA_TITLE, "Kaspi Gold");
        s.n.extras.m.put(Notification.EXTRA_TEXT, "Покупка: 550 ₸\nIP AYSULTAN\nДоступно: 6 983 ₸");
        return s;
    }
    public static void main(String[] a) {
        long now = System.currentTimeMillis();
        BankNotificationService s = new BankNotificationService();
        BankNotificationService.reconnect(s);
        WidgetTest.eq(NotificationListenerService.log, "", "доступ не выдан — ничего не просим");
        Settings.Secure.listeners = "kz.nummaza.app/kz.nummaza.app.BankNotificationService";
        BankNotificationService.reconnect(s);
        WidgetTest.eq(NotificationListenerService.log + PackageManager.log, "UR", "Android 14+: отключить и подключить, компонент не трогаем");
        Build.VERSION.SDK_INT = 33;
        BankNotificationService.reconnect(s);
        WidgetTest.eq(PackageManager.log, "21", "Android 13 и ниже: компонент выключен и снова включён");
        s.active = new StatusBarNotification[] { kaspi(now - 60000) };
        s.onListenerConnected();
        WidgetTest.eq(BankInbox.pull(s), "[]", "первое подключение: старая покупка не добавляется");
        BankNotificationService.reconnect(s);
        WidgetTest.eq(PackageManager.log, "21", "сервис подключён — лишний раз не дёргаем");
        s.onListenerDisconnected();
        s.active = new StatusBarNotification[] { kaspi(now + 60000), kaspi(now - 60000) };
        s.onListenerConnected();
        WidgetTest.eq(BankInbox.pull(s).split("IP AYSULTAN", -1).length - 1, 1, "покупка за время простоя забрана из шторки, старая — нет");
        if (WidgetTest.bad > 0) System.exit(1);
    }
}
