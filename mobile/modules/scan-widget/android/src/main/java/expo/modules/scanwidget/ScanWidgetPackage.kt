package expo.modules.scanwidget

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

/**
 * When Android has closed the app in the background, a tap first recreates the screen with its old address and only then
 * delivers the new one, before JavaScript runs. React Native reads the start address from the activity's intent, so
 * without this the previous scan type would open.
 */
class ScanWidgetPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      private var activity = WeakReference<Activity>(null)
      override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
        this.activity = WeakReference(activity)
      }
      override fun onNewIntent(intent: Intent?): Boolean {
        if (intent != null) activity.get()?.intent = intent
        return false
      }
    })
}
