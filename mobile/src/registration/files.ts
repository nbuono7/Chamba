import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { validateUpload, type Upload } from "./model";
export async function pickUpload(
  document: boolean,
): Promise<Upload | undefined> {
  if (!document) {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.9,
      allowsEditing: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset.base64)
      throw Error("No pudimos leer la foto. Elegí otra imagen.");
    validateUpload("image/jpeg", Math.floor((asset.base64.length * 3) / 4));
    return {
      data: asset.base64,
      mime: "image/jpeg",
      name: asset.fileName || "Foto seleccionada",
    };
  }
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return;
  const asset = result.assets[0],
    mime = asset.mimeType || "";
  const file = Platform.OS === "web" ? undefined : new File(asset.uri);
  try {
    validateUpload(mime, asset.size ?? file?.size ?? 0, true);
    let data: string;
    if (Platform.OS === "web") {
      if (!asset.file) throw Error("No pudimos leer el archivo.");
      data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(Error("No pudimos leer el archivo."));
        reader.readAsDataURL(asset.file!);
      });
    } else data = await file!.base64();
    return { data, mime, name: asset.name };
  } finally {
    // Remove only the copy created by the document picker, never the original.
    if (file) {
      try {
        file.delete();
      } catch {
        /* Cache cleanup must not hide a picker error. */
      }
    }
  }
}
