import { unzipSync, strFromU8 } from "fflate";

function xml(s: string) {
  const doc = new DOMParser().parseFromString(s, "application/xml");
  if (doc.querySelector("parsererror"))
    throw Error("Unable to read the document XML.");
  return doc;
}
function tags(node: Document | Element, tag: string) {
  return Array.from(node.getElementsByTagNameNS("*", tag));
}
function markup(s: string) {
  // Parse in an inert template. Never insert document markup into the app.
  const template = document.createElement("template");
  template.innerHTML = s;
  template.content
    .querySelectorAll("style,script,svg,head")
    .forEach((n) => n.remove());
  template.content
    .querySelectorAll("p,br,li,tr,h1,h2,h3")
    .forEach((n) => n.after("\n"));
  return template.content.textContent?.trim() ?? "";
}
export async function sections(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.html?$/i.test(file.name)) return [markup(strFromU8(bytes))];
  let size = 0,
    count = 0;
  const zip = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (
        !/^(word\/document\.xml|content\.xml|xl\/(sharedStrings|worksheets\/sheet\d+)\.xml|ppt\/slides\/slide\d+\.xml|.*\.x?html?)$/i.test(
          name,
        )
      )
        return false;
      size += originalSize;
      if (size > 32_000_000 || ++count > 500)
        throw Error("Split this compressed document into smaller files.");
      return true;
    },
  });
  const names = Object.keys(zip).sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
  const strings = zip["xl/sharedStrings.xml"]
    ? tags(xml(strFromU8(zip["xl/sharedStrings.xml"])), "si").map(
        (n) => n.textContent,
      )
    : [];
  return names
    .filter((n) => n !== "xl/sharedStrings.xml")
    .map((name) => {
      const raw = strFromU8(zip[name]);
      if (/\.x?html?$/i.test(name)) return markup(raw);
      const doc = xml(raw);
      if (name.startsWith("xl/"))
        return tags(doc, "row")
          .map((row) =>
            tags(row, "c")
              .map((c) => {
                const v =
                  tags(c, "v")[0]?.textContent ??
                  tags(c, "t")[0]?.textContent ??
                  "";
                return (
                  (c.getAttribute("r") ?? "") +
                  " " +
                  (c.getAttribute("t") === "s" ? (strings[Number(v)] ?? "") : v)
                );
              })
              .join(" | "),
          )
          .join("\n");
      return tags(doc, "p")
        .map((p) => p.textContent)
        .join("\n");
    })
    .filter((s) => s.trim());
}
