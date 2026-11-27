import React, { useEffect, useState } from "react";
import { View, TextInput, Pressable, type TextInputProps } from "react-native";
import { useApp } from "../state";
import { Copy, styles } from "../ui";
import { api } from "../api";
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { colors } = useApp();
  return (
    <View style={{ gap: 7 }}>
      <Copy>{label}</Copy>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[
          styles.field,
          {
            color: colors.text,
            borderColor: colors.line,
            backgroundColor: colors.surface,
          },
        ]}
      />
    </View>
  );
}
export function Check({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const { colors } = useApp();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: "row",
        gap: 12,
        paddingVertical: 12,
        alignItems: "center",
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderWidth: 2,
          borderColor: colors.accent,
          backgroundColor: value ? colors.accent : colors.background,
          borderRadius: 5,
        }}
      />
      <View style={{ flex: 1 }}>
        <Copy>{label}</Copy>
      </View>
    </Pressable>
  );
}
export function AddressField({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [result, setResult] = useState<{
    query: string;
    rows: { display_name: string }[];
  }>();
  const [chosen, setChosen] = useState("");
  const { colors } = useApp();
  useEffect(() => {
    if (disabled || value.trim().length < 3 || value === chosen) return;
    let alive = true;
    const timer = setTimeout(() => {
      api<{ display_name: string }[]>(
        "/api/geocodificar-buscar?q=" + encodeURIComponent(value),
      )
        .then((rows) => {
          if (alive)
            setResult({ query: value, rows: Array.isArray(rows) ? rows : [] });
        })
        .catch(() => {});
    }, 450);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [value, chosen, disabled]);
  return (
    <View style={{ gap: 4 }}>
      <Field
        label={label}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        autoComplete="street-address"
        placeholder="Calle, número y ciudad"
      />
      {!disabled &&
        value !== chosen &&
        result?.query === value &&
        result.rows.slice(0, 4).map((row) => (
          <Pressable
            key={row.display_name}
            accessibilityRole="button"
            onPress={() => {
              setChosen(row.display_name);
              onChange(row.display_name);
            }}
            style={{ padding: 12, backgroundColor: colors.surface }}
          >
            <Copy size={14}>{row.display_name}</Copy>
          </Pressable>
        ))}
    </View>
  );
}
