package android.widget;
import android.app.PendingIntent;
/** Заглушка только для компиляции (в APK не попадает). Сигнатуры совпадают с Android SDK. */
public class RemoteViews implements android.os.Parcelable {
    public RemoteViews(String packageName, int layoutId) { throw new RuntimeException("stub"); }
    public void setTextViewText(int viewId, CharSequence text) { throw new RuntimeException("stub"); }
    public void setProgressBar(int viewId, int max, int progress, boolean indeterminate) { throw new RuntimeException("stub"); }
    public void setTextColor(int viewId, int color) { throw new RuntimeException("stub"); }
    public void setViewVisibility(int viewId, int visibility) { throw new RuntimeException("stub"); }
    public void setImageViewBitmap(int viewId, android.graphics.Bitmap bitmap) { throw new RuntimeException("stub"); }
    public void setContentDescription(int viewId, CharSequence contentDescription) { throw new RuntimeException("stub"); }
    public void setOnClickPendingIntent(int viewId, PendingIntent pendingIntent) { throw new RuntimeException("stub"); }
}
