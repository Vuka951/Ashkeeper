// Fixed 512 px renders on an 8 GB M1 Air. Match community weights by digest,
// since a project can contain several versions and precision levels.
export function referenceTime(id: string) {
  switch (id) {
    case "turbo":
      return "M1 MacBook Air test · 10 s at 4 steps";
    case "dreamshaper":
      return "M1 MacBook Air test · 17 s at 6 steps";
    case "sd15-e27de188cdd6b900714778d7b337d1c84459f8dd5a68b3ce80ad12fc89f04181":
      return "M1 MacBook Air test · 36 s at 16 steps";
    default:
      return undefined;
  }
}
