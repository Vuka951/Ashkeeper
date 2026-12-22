import { invoke } from "@tauri-apps/api/core";
export async function exportFile(
  kind: string,
  content: Blob | string,
  privateGm = false,
) {
  const blob = typeof content === "string" ? new Blob([content]) : content;
  if (blob.size > 74000000)
    throw Error("Choose a shorter clip or smaller export.");
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return invoke<boolean>(
    "export_media",
    privateGm ? { kind, data, privateGm } : { kind, data },
  );
}
