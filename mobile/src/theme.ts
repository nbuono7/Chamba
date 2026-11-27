export const palettes = {
  light: {
    background: "#FFFFFF",
    surface: "#F6F6F5",
    text: "#22201E",
    muted: "#69635F",
    line: "#E6E3DF",
    accent: "#B84A11",
    tint: "#FAEDE5",
  },
  dark: {
    background: "#141414",
    surface: "#222222",
    text: "#F8F6F4",
    muted: "#B8B2AD",
    line: "#393532",
    accent: "#F19A66",
    tint: "#35251E",
  },
};
export type Appearance = "system" | "light" | "dark";

export function blendPalette(progress: number) {
  const amount = Math.max(0, Math.min(1, progress));
  return Object.fromEntries(
    Object.keys(palettes.light).map((name) => {
      const key = name as keyof typeof palettes.light;
      const color = [1, 3, 5]
        .map((offset) => {
          const start = parseInt(
            palettes.light[key].slice(offset, offset + 2),
            16,
          );
          const end = parseInt(
            palettes.dark[key].slice(offset, offset + 2),
            16,
          );
          return Math.round(start + (end - start) * amount)
            .toString(16)
            .padStart(2, "0");
        })
        .join("");
      return [key, `#${color}`];
    }),
  ) as typeof palettes.light;
}
