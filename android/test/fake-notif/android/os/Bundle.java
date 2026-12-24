package android.os;
public class Bundle {
    public final java.util.Map<String, String> m = new java.util.HashMap<>();
    public CharSequence getCharSequence(String k) { return m.get(k); }
}
