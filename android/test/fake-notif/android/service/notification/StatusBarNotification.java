package android.service.notification;
public class StatusBarNotification {
    public String pkg; public long time; public android.app.Notification n = new android.app.Notification();
    public String getPackageName() { return pkg; }
    public android.app.Notification getNotification() { return n; }
    public long getPostTime() { return time; }
}
