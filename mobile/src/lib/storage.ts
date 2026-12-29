import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const text = await AsyncStorage.getItem(key);
    return text === null ? fallback : ((JSON.parse(text) as T) ?? fallback);
  } catch {
    return fallback;
  }
}
export const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).then(() => true, () => false);

/** A device preference. `ready` is false until the stored value has been read. */
export function usePreference<T>(key: string, fallback: T): [T, (value: T) => void, boolean] {
  const [state, setState] = useState({ key, value: fallback, ready: false });
  useEffect(() => {
    let live = true;
    readJson(key, fallback).then((value) => live && setState({ key, value, ready: true }));
    return () => {
      live = false;
    };
  }, [key]);
  const current = state.key === key ? state : { value: fallback, ready: false };
  return [current.value, (value) => (setState({ key, value, ready: true }), void writeJson(key, value)), current.ready];
}
/** Preferences belong to one account on this device. */
export const accountKey = (publicId: string | undefined, name: string) => `hotcollect-${name}-${publicId || "guest"}`;
