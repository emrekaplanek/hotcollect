import React from "react";
import { Image, View } from "react-native";
import { Camera, Image as ImageIcon, Crop, Trash2 } from "lucide-react-native";
import { useLocale } from "@/lib/i18n";
import { t } from "@/lib/locale-core";
import { Photo, photoUri } from "@/lib/photo";
import { useColors } from "@/lib/state";
import { Button, IconButton, Row, T } from "@/ui/kit";
import { radius, space } from "@/ui/theme";
import { ScanArtwork } from "./scan-guide";
export type SlottedPhoto = Photo & { key: number; slot: string };
export function LoosePhotoSlots({
  images,
  disabled,
  take,
  gallery,
  edit,
  remove,
}: {
  images: SlottedPhoto[];
  disabled: boolean;
  take: (slot: string) => void;
  gallery: (slot: string) => void;
  edit: (index: number) => void;
  remove: (index: number) => void;
}) {
  useLocale("common");
  const c = useColors();
  const slots = [
    "Front",
    "Base",
    ...images
      .filter((p) => p.slot !== "Front" && p.slot !== "Base")
      .map((p) => p.slot),
  ];
  return (
    <View style={{ gap: space.s }}>
      <T kind="h3">{t("feedback.twoPhotos")}</T>
      <T kind="small">{t("feedback.photoHint")}</T>
      <Row wrap gap={space.s} style={{ alignItems: "flex-start" }}>
        {slots.map((slot, n) => {
          const index = images.findIndex((p) => p.slot === slot),
            photo = images[index];
          const label =
            n < 2
              ? t(
                  slot === "Base"
                    ? "feedback.basePhoto"
                    : "feedback.frontPhoto",
                )
              : t("m_046ccb5b", { p0: index + 1 });
          return (
            <View
              key={slot}
              style={{
                flex: 1,
                minWidth: 120,
                gap: space.s,
                padding: space.s,
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: radius.m,
                backgroundColor: c.surface,
              }}
            >
              <T kind="strong">{label}</T>
              {photo ? (
                <Image
                  accessibilityLabel={t("m_39da4e65", { p0: index + 1 })}
                  source={{ uri: photoUri(photo) }}
                  resizeMode="contain"
                  style={{
                    width: "100%",
                    height: 140,
                    backgroundColor: c.photo,
                    borderRadius: radius.s,
                  }}
                />
              ) : (
                <ScanArtwork
                  type={slot === "Base" ? "Base" : "Loose"}
                  height={140}
                />
              )}
              {photo ? (
                <Row gap={0}>
                  <IconButton
                    plain
                    icon={Crop}
                    label={t("m_4d399fb9", { p0: index + 1 })}
                    disabled={disabled}
                    onPress={() => edit(index)}
                  />
                  <IconButton
                    plain
                    icon={Trash2}
                    label={t("m_73dc981a", { p0: index + 1 })}
                    disabled={disabled}
                    onPress={() => remove(index)}
                  />
                </Row>
              ) : null}
              {n < 2 ? (
                <>
                  <Button
                    compact
                    icon={Camera}
                    title={t("m_d114cc60")}
                    label={t(
                      photo ? "feedback.replaceAngle" : "feedback.addAngle",
                      { angle: label },
                    )}
                    disabled={disabled || (!photo && images.length >= 3)}
                    onPress={() => take(slot)}
                  />
                  <Button
                    compact
                    icon={ImageIcon}
                    title={t("m_74c4f5d3")}
                    disabled={disabled || (!photo && images.length >= 3)}
                    onPress={() => gallery(slot)}
                  />
                </>
              ) : null}
            </View>
          );
        })}
      </Row>
    </View>
  );
}
