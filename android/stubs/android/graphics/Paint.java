package android.graphics;
/** Заглушка только для компиляции (в APK не попадает). Сигнатуры совпадают с Android SDK. */
public class Paint {
    public static final int ANTI_ALIAS_FLAG = 1;
    public enum Style { FILL, STROKE, FILL_AND_STROKE }
    public Paint(int flags) { throw new RuntimeException("stub"); }
    public void setStyle(Style style) { throw new RuntimeException("stub"); }
    public void setStrokeWidth(float width) { throw new RuntimeException("stub"); }
    public void setColor(int color) { throw new RuntimeException("stub"); }
}
