package android.graphics;
/** Заглушка только для компиляции (в APK не попадает). Сигнатуры совпадают с Android SDK. */
public final class Bitmap implements android.os.Parcelable {
    public enum Config { ALPHA_8, RGB_565, ARGB_4444, ARGB_8888 }
    public static Bitmap createBitmap(int width, int height, Config config) { throw new RuntimeException("stub"); }
}
