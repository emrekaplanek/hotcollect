package expo.modules.scanwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Two buttons that open the camera. No account data here: the app itself checks the plan and the sign-in. */
class ScanWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val views = RemoteViews(context.packageName, R.layout.scan_widget)
    views.setOnClickPendingIntent(R.id.scan_widget_carded, open(context, "carded"))
    views.setOnClickPendingIntent(R.id.scan_widget_loose, open(context, "loose"))
    manager.updateAppWidget(ids, views)
  }

  private fun open(context: Context, type: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("hotcollect://scan?type=$type&from=widget"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(context, type.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}

/** Only makes the build include this folder. */
class ScanWidgetModule : Module() {
  override fun definition() = ModuleDefinition { Name("ScanWidget") }
}
