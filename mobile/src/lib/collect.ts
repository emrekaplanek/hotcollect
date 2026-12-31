import { t as _t } from "./locale-core";
import { request } from "./api";
import type { Instance } from "./tools";

/**
 * Saves the copy exactly once, then shares it to the chosen garages.
 * A garage failure returns the failed ids: only that step may be tried again, never the saved copy.
 */
export async function addCollectionWithGarages(input: { variantId: string; instance: Instance; addCopy: boolean }, spaces: string[] = []) {
  await request("/collection", input);
  const failed = await addToGarages(input.variantId, spaces);
  return {
    failed,
    message: failed.length
      ? _t("m_cb14043e")
      : spaces.length
        ? _t("m_113fd1ee")
        : _t("m_676fb8a2"),
  };
}
export async function addToGarages(variantId: string, spaces: string[]) {
  const failed: string[] = [];
  for (const id of new Set(spaces)) {
    try {
      await request(`/community/spaces/${id}/members`, { variantIds: [variantId] });
    } catch {
      failed.push(id);
    }
  }
  return failed;
}
