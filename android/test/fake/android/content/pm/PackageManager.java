package android.content.pm;
public class PackageManager {
    public static final int COMPONENT_ENABLED_STATE_ENABLED = 1, COMPONENT_ENABLED_STATE_DISABLED = 2, DONT_KILL_APP = 1;
    public static String log = "";
    public void setComponentEnabledSetting(android.content.ComponentName c, int s, int f) { log += s; }
}
