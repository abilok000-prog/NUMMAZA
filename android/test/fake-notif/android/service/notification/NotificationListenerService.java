package android.service.notification;
import android.content.ComponentName;
public abstract class NotificationListenerService extends android.content.Context {
    public static String log = "";
    public StatusBarNotification[] active = {};
    public void onListenerConnected() {}
    public void onListenerDisconnected() {}
    public void onNotificationPosted(StatusBarNotification s) {}
    public StatusBarNotification[] getActiveNotifications() { return active; }
    public static void requestUnbind(ComponentName c) { log += "U"; }
    public static void requestRebind(ComponentName c) { log += "R"; }
}
