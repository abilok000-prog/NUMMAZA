package android.app;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
/** Заглушка только для компиляции. */
public class Activity extends Context {
    public static final int RESULT_OK = -1;
    public Window getWindow() { throw new RuntimeException("stub"); }
    protected void onCreate(Bundle savedInstanceState) { throw new RuntimeException("stub"); }
    protected void onActivityResult(int requestCode, int resultCode, Intent data) { throw new RuntimeException("stub"); }
    protected void onSaveInstanceState(Bundle outState) { throw new RuntimeException("stub"); }
    protected void onResume() { throw new RuntimeException("stub"); }
    protected void onNewIntent(Intent intent) { throw new RuntimeException("stub"); }
    public Intent getIntent() { throw new RuntimeException("stub"); }
    public void setIntent(Intent newIntent) { throw new RuntimeException("stub"); }
    public ContentResolver getContentResolver() { throw new RuntimeException("stub"); }
    public void onBackPressed() { throw new RuntimeException("stub"); }
    public void setContentView(View view) { throw new RuntimeException("stub"); }
    public void startActivity(Intent intent) { throw new RuntimeException("stub"); }
    public void startActivityForResult(Intent intent, int requestCode) { throw new RuntimeException("stub"); }
    public final void runOnUiThread(Runnable action) { throw new RuntimeException("stub"); }
    public final void requestPermissions(String[] permissions, int requestCode) { throw new RuntimeException("stub"); }
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) { throw new RuntimeException("stub"); }
    public boolean shouldShowRequestPermissionRationale(String permission) { throw new RuntimeException("stub"); }
}
