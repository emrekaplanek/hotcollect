package expo.modules.cardocr

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Rect
import android.util.Base64
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.max
import kotlin.math.roundToInt

/** Card text is read on the device only. Text and photos are never logged. */
class CardOcrModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CardOcr")

    AsyncFunction("recognize") { base64: String, area: List<Double>, scale: Double, mode: String ->
      val image = prepare(decode(base64), area, scale, mode)
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      try {
        Tasks.await(recognizer.process(InputImage.fromBitmap(image, 0))).textBlocks.flatMap { it.lines }.map(::line)
      } finally {
        recognizer.close()
        image.recycle()
      }
    }

    AsyncFunction("brightness") { base64: String ->
      val source = decode(base64)
      val small = Bitmap.createScaledBitmap(source, 64, 64, true)
      val pixels = IntArray(64 * 64)
      small.getPixels(pixels, 0, 64, 0, 0, 64, 64)
      if (small !== source) small.recycle()
      source.recycle()
      pixels.sumOf { (Color.red(it) + Color.green(it) + Color.blue(it)) / 3.0 } / pixels.size
    }
  }

  private fun decode(base64: String): Bitmap {
    val bytes = Base64.decode(base64, Base64.DEFAULT)
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: throw PhotoException()
  }

  private fun prepare(source: Bitmap, area: List<Double>, scale: Double, mode: String): Bitmap {
    if (area.size != 4) throw PhotoException()
    val x = (source.width * area[0]).toInt().coerceIn(0, source.width - 1)
    val y = (source.height * area[1]).toInt().coerceIn(0, source.height - 1)
    val width = max(1, (source.width * area[2]).roundToInt().coerceAtMost(source.width) - x)
    val height = max(1, (source.height * area[3]).roundToInt().coerceAtMost(source.height) - y)
    val matrix = Matrix()
    if (scale > 1) matrix.postScale(scale.toFloat(), scale.toFloat())
    if (mode == "turned") matrix.postRotate(90f)
    val cut = Bitmap.createBitmap(source, x, y, width, height, matrix, true)
    if (cut !== source) source.recycle()
    if (mode != "light") return cut
    return darken(cut)
  }

  /** Inverts the brightest channel: white, but also red print on black becomes dark on white. */
  private fun darken(source: Bitmap): Bitmap {
    val result = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
    val row = IntArray(source.width)
    for (y in 0 until source.height) {
      source.getPixels(row, 0, source.width, 0, y, source.width, 1)
      for (x in row.indices) {
        val value = 255 - maxOf(Color.red(row[x]), Color.green(row[x]), Color.blue(row[x]))
        row[x] = Color.rgb(value, value, value)
      }
      result.setPixels(row, 0, source.width, 0, y, source.width, 1)
    }
    source.recycle()
    return result
  }

  private fun line(line: Text.Line): Map<String, Any?> = mapOf(
    "text" to line.text,
    "confidence" to line.confidence * 100.0,
    "bbox" to box(line.boundingBox),
    "words" to line.elements.map { mapOf("text" to it.text, "confidence" to it.confidence * 100.0, "bbox" to box(it.boundingBox)) },
  )

  private fun box(rect: Rect?): Map<String, Double>? = rect?.let {
    mapOf("x0" to it.left.toDouble(), "y0" to it.top.toDouble(), "x1" to it.right.toDouble(), "y1" to it.bottom.toDouble())
  }
}

internal class PhotoException : CodedException("Photo could not be read")
