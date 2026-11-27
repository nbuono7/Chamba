const zones: Record<string, string> = {
  plomeria: "M479 188H706V270H479Z",
  electricidad: "M244 188H471V270H244Z",
  gas: "M479 286H706V397H479Z",
  cerrajeria: "M244 286H471V397H244Z",
  pintura: "M250 184L471 69V184Z",
  albanileria: "M479 70L698 184H479Z",
  limpieza: "M244 286H471V397H244Z",
  fletes: "M111 337H231V407H111Z",
  jardineria: "M725 235H859V405H725Z",
};
function normalize(value: string) {
  const key = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  return key === "jardinero" ? "jardineria" : key;
}
export function highlightHouse(svg: string, specialty?: string) {
  const selected = normalize(specialty || "");
  if (!Object.hasOwn(zones, selected)) return svg;
  return svg
    .replace("<g></g>", `<g><path d="${zones[selected]}" fill="#F2D8C8"/></g>`)
    .replace(
      /<(?:g|path)\b[^>]*data-feature="([^"]+)"[^>]*>/g,
      (tag, name: string) =>
        normalize(name) !== selected
          ? tag
          : tag
              .replace(/\s(?:stroke|stroke-width)="[^"]*"/g, "")
              .replace(/(\/?>)$/, ' stroke="#B84A11" stroke-width="4"$1'),
    );
}
