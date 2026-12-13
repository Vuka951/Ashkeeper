export function label(name: string) {
  return name.replace(/^Qwen3\.5-/i, "Qwen 3.5 ").replace(/-Q\d_[A-Z_]+$/i, "");
}
export function size(bytes: number) {
  return (bytes / 1e9).toFixed(2) + " GB";
}
