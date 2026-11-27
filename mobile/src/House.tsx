import React, { memo, useMemo } from "react";
import { SvgXml } from "react-native-svg";
import { brand } from "./brand";
import { highlightHouse } from "./houseHighlight";
export const House = memo(function House({
  specialty,
}: {
  specialty?: string;
}) {
  const xml = useMemo(
    () => highlightHouse(brand.house, specialty),
    [specialty],
  );
  return (
    <SvgXml
      xml={xml}
      width="100%"
      height={180}
      accessibilityLabel={
        specialty ? `Casa: ${specialty} resaltada` : "Casa ilustrada"
      }
    />
  );
});
