import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { blendPalette } from "./theme";
export function useThemeTransition(dark: boolean, ready: boolean) {
  const [value] = useState(() => new Animated.Value(dark ? 1 : 0));
  const [progress, setProgress] = useState(dark ? 1 : 0);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    const id = value.addListener(({ value: next }) => setProgress(next));
    return () => value.removeListener(id);
  }, [value]);
  useEffect(() => {
    const animation = Animated.timing(value, {
      toValue: dark ? 1 : 0,
      duration: ready && !reduceMotion ? 280 : 0,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [dark, ready, reduceMotion, value]);
  return { colors: blendPalette(progress), dark: progress >= 0.5 };
}
