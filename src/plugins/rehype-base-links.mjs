// Pages link to each other and to files in public/ with root-relative paths,
// such as `/wallet/approvals/`. When the site is built under a base path,
// such as `/docs/` on ekubo.org, this adds the base to those links, so the
// same Markdown serves at either address.

const attributes = { a: "href", img: "src", source: "src", video: "src" };

/** @param {string} value @param {string} base */
export function withBase(value, base) {
  if (base === "/" || !value.startsWith("/") || value.startsWith("//"))
    return value;
  if (value === base.slice(0, -1) || value.startsWith(base)) return value;
  return base + value.slice(1);
}

/** @param {{ base: string }} options */
export default function rehypeBaseLinks({ base }) {
  const normalized = base.endsWith("/") ? base : `${base}/`;
  /** @param {any} node */
  const visit = (node) => {
    const attribute =
      node.type === "element"
        ? attributes[/** @type {keyof typeof attributes} */ (node.tagName)]
        : undefined;
    const value = attribute ? node.properties?.[attribute] : undefined;
    if (typeof value === "string")
      node.properties[attribute] = withBase(value, normalized);
    node.children?.forEach(visit);
  };
  return visit;
}
