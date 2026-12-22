package android.view;
/** Заглушка только для компиляции (в APK не попадает). Сигнатуры совпадают с Android SDK. */
public abstract class Window {
    public abstract void setStatusBarColor(int color);
    public abstract void setNavigationBarColor(int color);
    public void setBackgroundDrawable(android.graphics.drawable.Drawable drawable) { throw new RuntimeException("stub"); }
    public abstract View getDecorView();
}
