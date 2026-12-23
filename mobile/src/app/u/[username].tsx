import { useLocalSearchParams } from "expo-router";
import React from "react";
import { ProfileScreen } from "@/screens/profile";
export default function Profile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return <ProfileScreen path={`/community/profiles/${encodeURIComponent(username)}`} />;
}
