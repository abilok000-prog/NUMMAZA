package android.service.notification;
import android.app.Service;
/** Заглушка только для компиляции (в APK не попадает). Сигнатуры совпадают с Android SDK. */
public abstract class NotificationListenerService extends Service {
    public void onListenerConnected() { throw new RuntimeException("stub"); }
    public void onListenerDisconnected() { throw new RuntimeException("stub"); }
    public static void requestRebind(android.content.ComponentName componentName) { throw new RuntimeException("stub"); }
    /** Статический вариант — с Android 14 (API 34) */
    public static void requestUnbind(android.content.ComponentName componentName) { throw new RuntimeException("stub"); }
    public StatusBarNotification[] getActiveNotifications() { throw new RuntimeException("stub"); }
    public void onNotificationPosted(StatusBarNotification sbn) { throw new RuntimeException("stub"); }
}
