import {
  deepLinkToSubscriptions, endConnection, fetchProducts, finishTransaction, getAvailablePurchases, initConnection, isUserCancelledError, purchaseErrorListener, purchaseUpdatedListener, requestPurchase,
  type ProductSubscription, type Purchase,
} from "expo-iap";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { request } from "./api";
import { useApp } from "./state";

const store = Platform.OS === "ios" ? "apple" : "google";
/** The server checks the purchase with Apple or Google; only then is it marked as delivered in the store. */
export async function deliver(purchase: Purchase) {
  if (purchase.purchaseState === "pending" || !purchase.purchaseToken) return false;
  await request("/membership/store", { store, token: purchase.purchaseToken });
  await finishTransaction({ purchase, isConsumable: false });
  return true;
}
/** Buying Pro through the phone's own store. `productId` is null until an administrator opens store payments. */
export function useStore(productId: string | null, account: string | undefined) {
  const { notify, refresh, loadSession } = useApp();
  const [product, setProduct] = useState<ProductSubscription | null>(null);
  const [state, setState] = useState<"off" | "loading" | "ready" | "failed">(productId ? "loading" : "off");
  const [buying, setBuying] = useState(false);
  const asked = useRef(false);
  const accept = async (purchase: Purchase) => {
    try {
      if (!(await deliver(purchase))) return notify("Ödemen mağaza tarafından onaylanınca Pro planın açılacak.");
      await loadSession();
      refresh();
      notify("Pro planın açıldı.");
    } catch (e) {
      // Not finished in the store, so it is offered again the next time this screen opens.
      if (asked.current) notify((e as Error).message);
    } finally {
      setBuying(false);
    }
  };
  useEffect(() => {
    if (!productId) return setState("off");
    let live = true;
    setState("loading");
    const updated = purchaseUpdatedListener((p) => p.productId === productId && void accept(p));
    const failed = purchaseErrorListener((e) => {
      setBuying(false);
      if (!isUserCancelledError(e)) notify("Satın alma tamamlanamadı. Mağaza hesabını kontrol edip tekrar dene.");
    });
    (async () => {
      await initConnection();
      const found = (await fetchProducts({ skus: [productId], type: "subs" })) as ProductSubscription[] | null;
      if (!live) return;
      setProduct(found?.[0] ?? null);
      setState(found?.length ? "ready" : "failed");
    })().catch(() => live && setState("failed"));
    return () => {
      live = false;
      updated.remove();
      failed.remove();
      void endConnection().catch(() => undefined);
    };
  }, [productId]);
  const buy = async () => {
    if (!productId || !product || !account || buying) return;
    asked.current = true;
    setBuying(true);
    const offer = product.platform === "android" ? product.subscriptionOffers?.find((o) => o.offerTokenAndroid)?.offerTokenAndroid : null;
    try {
      await requestPurchase({
        type: "subs",
        request: {
          apple: { sku: productId, appAccountToken: account },
          google: { skus: [productId], obfuscatedAccountId: account, subscriptionOffers: offer ? [{ sku: productId, offerToken: offer }] : [] },
        },
      });
    } catch {
      // The listener above has already told the member why.
      setBuying(false);
    }
  };
  const restore = async () => {
    asked.current = true;
    setBuying(true);
    try {
      const mine = (await getAvailablePurchases()).filter((p) => p.productId === productId);
      if (mine.length) return await accept(mine[0]);
      notify("Bu mağaza hesabında Pro aboneliği bulunamadı.");
    } catch {
      notify("Mağazaya ulaşılamadı. Biraz sonra tekrar dene.");
    }
    setBuying(false);
  };
  return { product, state, buying, buy, restore };
}
export const manageSubscription = (productId: string | null) => deepLinkToSubscriptions(productId ? { skuAndroid: productId } : {}).catch(() => undefined);
