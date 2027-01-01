import { t as _t, ui as _ui } from "@/lib/locale-core";
import { useLocale as useHCTranslation } from "@/lib/i18n";
import React, { useEffect, useRef, useState } from "react";
import { AppState, FlatList, View } from "react-native";
import { Image } from "expo-image";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { apiImage, request, type Row as Data } from "@/lib/api";
import { useColors } from "@/lib/state";
import { Badge, Button, IconButton, Row, T } from "./kit";
import { radius } from "./theme";
import { galleryPaths, PhotoStage, placeholder } from "./vehicle";
export function VehicleGallery({
  item,
  onReport,
}: {
  item: Data;
  onReport?: (photoId: string) => void;
}) {
  useHCTranslation(["common"]);

  const c = useColors();
  // The approved cover comes first, then the other approved photos of this vehicle.
  const approved = [item.photo_id, ...(item.gallery ?? [])]
    .filter(Boolean)
    .map((p: string) => `/photos/${p}`);
  const [local, setLocal] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const list = useRef<FlatList<string>>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        if (AppState.currentState === "active")
          setLocal(
            galleryPaths(
              item.variant_id,
              await request(
                `/local-images/gallery/${item.variant_id}`,
                undefined,
                undefined,
                controller.signal,
              ),
            ),
          );
      } catch {
        // Keep the current images when the optional archive is unavailable.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 30_000);
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [item.variant_id]);
  const photos = [...approved, ...local].filter((p) => !failed.includes(p));
  const at = Math.min(index, Math.max(0, photos.length - 1));
  const move = (delta: number) => {
    const next = (at + delta + photos.length) % photos.length;
    setIndex(next);
    list.current?.scrollToOffset({ offset: next * width, animated: true });
  };
  return (
    <View style={{ gap: 8 }}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{
          aspectRatio: 4 / 3,
          backgroundColor: c.photo,
          borderRadius: radius.l,
          overflow: "hidden",
        }}
      >
        {photos.length && width ? (
          <FlatList
            ref={list}
            horizontal
            pagingEnabled
            data={photos}
            keyExtractor={(p) => p}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={1}
            windowSize={3}
            getItemLayout={(_, i) => ({
              length: width,
              offset: width * i,
              index: i,
            })}
            onMomentumScrollEnd={(e) =>
              setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
            }
            renderItem={({ item: path, index: i }) => (
              <PhotoStage style={{ width }}>
                <Image
                  source={apiImage(path)}
                  style={{ width, height: "100%" }}
                  contentFit="contain"
                  transition={150}
                  cachePolicy={
                    approved.includes(path) ? "memory" : "memory-disk"
                  }
                  accessibilityLabel={_t("m_150b1d87", {
                    p0: item.catalog.title,
                    p1: i + 1,
                  })}
                  onError={() => setFailed((f) => [...f, path])}
                />
              </PhotoStage>
            )}
          />
        ) : (
          <View
            accessible
            accessibilityLabel={_t("m_ef270407")}
            style={{ flex: 1 }}
          >
            <Image
              source={_ui(placeholder)}
              style={{ flex: 1, opacity: 0.55 }}
              contentFit="contain"
            />
            <T
              kind="small"
              color={c.photoInk}
              style={{ position: "absolute", bottom: 8, alignSelf: "center" }}
            >
              {_t("m_2bd02a45")}
            </T>
          </View>
        )}
        {item.catalog.rarity ? (
          <View style={{ position: "absolute", top: 10, left: 10 }}>
            <Badge tone="gold" text={String(item.catalog.rarity)} />
          </View>
        ) : null}
      </View>
      {photos.length > 1 ? (
        <Row style={{ justifyContent: "center" }} gap={16}>
          <IconButton
            icon={ChevronLeft}
            label={_t("m_46c9d647")}
            onPress={() => move(-1)}
          />
          <T kind="muted" accessibilityLiveRegion="polite">
            {at + 1} / {photos.length}
          </T>
          <IconButton
            icon={ChevronRight}
            label={_t("m_09974ec2")}
            onPress={() => move(1)}
          />
        </Row>
      ) : null}
      {onReport && approved.includes(photos[at]) ? (
        <Button
          kind="link"
          title={_t("m_272af07b")}
          onPress={() => onReport(photos[at].slice("/photos/".length))}
        />
      ) : null}
    </View>
  );
}
