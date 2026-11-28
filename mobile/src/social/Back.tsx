import React from "react";
import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../state";
export function Back({
  onPress,
  disabled = false,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      disabled={disabled}
      onPress={onPress}
      style={{
        alignSelf: "flex-start",
        padding: 12,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Ionicons name="chevron-back" size={28} color={colors.text} />
    </Pressable>
  );
}
