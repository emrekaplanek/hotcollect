import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export type Photo = { mimeType: string; data: string; width: number; height: number };
/** Only these two fields go to the backend. */
export const payload = (p: Photo) => ({ mimeType: p.mimeType, data: p.data });
export const photoUri = (p: Photo) => `data:${p.mimeType};base64,${p.data}`;
export const MAX_SIDE = 1600;
const MAX_BYTES = 4_000_000;
const MIN_SIDE = 160;

export const remove = (uri?: string | null) => {
  if (!uri?.startsWith("file:")) return;
  try {
    new File(uri).delete();
  } catch {
    // The system clears its cache folder anyway.
  }
};
export type Edit = { rotate?: number; crop?: { originX: number; originY: number; width: number; height: number }; width?: number };
/** Writes a re-encoded JPEG, so location and other camera metadata never leave the device. */
export async function process(uri: string, edit: Edit = {}, quality = 0.88, base64 = true) {
  const context = ImageManipulator.manipulate(uri);
  if (edit.rotate) context.rotate(edit.rotate);
  if (edit.crop) context.crop(edit.crop);
  if (edit.width) context.resize({ width: edit.width });
  const image = await context.renderAsync();
  try {
    return await image.saveAsync({ base64, compress: quality, format: SaveFormat.JPEG });
  } finally {
    image.release();
    context.release();
  }
}
/** Same limits as the web and the backend: longest side 1600 px, JPEG, at most 4 MB. */
export async function preparePhoto(uri: string, width: number, height: number): Promise<Photo> {
  if (Math.min(width, height) < MIN_SIDE) throw new Error("Fotoğraf çok küçük. En az 160 piksel kenarlı bir fotoğraf seç.");
  const long = Math.max(width, height);
  const scale = Math.min(1, MAX_SIDE / long);
  const edit = scale < 1 ? { width: Math.round(width * scale) } : {};
  for (const quality of [0.88, 0.7]) {
    const saved = await process(uri, edit, quality);
    remove(saved.uri);
    if (saved.base64 && saved.base64.length * 0.75 <= MAX_BYTES) return { mimeType: "image/jpeg", data: saved.base64, width: saved.width, height: saved.height };
  }
  throw new Error("Fotoğraf en fazla 4 MB olabilir.");
}
const UNREADABLE = "Fotoğraf açılamadı. JPEG, PNG veya WebP biçiminde başka bir fotoğraf seç.";
/** The system photo picker needs no gallery permission. Null means the person closed it. */
export async function pickPhoto(): Promise<Photo | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], exif: false, quality: 1 }).catch(() => {
    // For example a photo that was deleted but is still listed, or one that is only in the cloud.
    throw new Error(UNREADABLE);
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const { uri, width, height } = result.assets[0];
  try {
    return await preparePhoto(uri, width, height);
  } catch (e) {
    if (e instanceof Error && /Fotoğraf/.test(e.message)) throw e;
    throw new Error(UNREADABLE);
  } finally {
    remove(uri);
  }
}
/** Rotation and centre crop of an already prepared photo. */
export async function editPhoto(photo: Photo, rotation: number, crop: number): Promise<Photo> {
  const sideways = rotation % 180 !== 0;
  const w = sideways ? photo.height : photo.width;
  const h = sideways ? photo.width : photo.height;
  const width = Math.round((w * crop) / 100);
  const height = Math.round((h * crop) / 100);
  const saved = await process(photoUri(photo), {
    rotate: rotation || undefined,
    crop: crop < 100 ? { originX: Math.floor((w - width) / 2), originY: Math.floor((h - height) / 2), width, height } : undefined,
  });
  remove(saved.uri);
  if (!saved.base64) throw new Error("Fotoğraf düzenlenemedi.");
  return { mimeType: "image/jpeg", data: saved.base64, width: saved.width, height: saved.height };
}
export function qualityText(photo: { width: number; height: number }, brightness: number | null) {
  if (photo.width < 400 || photo.height < 400) return "Çözünürlük düşük; yazılar okunamayabilir.";
  if (brightness === null) return "";
  if (brightness < 40) return "Fotoğraf karanlık görünüyor. Dolaylı ışığı artır.";
  if (brightness > 235) return "Fotoğraf çok parlak görünüyor. Yansımaları azalt.";
  return "";
}
