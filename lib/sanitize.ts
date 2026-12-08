// AI-written SVG is untrusted input: it could contain <script>, event handlers,
// links or external images. We only keep plain drawing elements.
import DOMPurify from "isomorphic-dompurify";

const ALLOWED_TAGS = [
  "svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon",
  "defs", "linearGradient", "radialGradient", "stop", "lineargradient", "radialgradient",
];
const ALLOWED_ATTR = [
  "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "opacity", "fill-opacity",
  "stroke-opacity", "transform", "id", "offset", "stop-color", "stop-opacity", "gradientUnits",
  "gradientTransform", "fx", "fy", "viewBox", "xmlns", "fill-rule",
  "gradientunits", "gradienttransform", "viewbox",
];

/** Returns safe inner SVG markup, with ids prefixed so stickers never clash. */
export function cleanSvg(inner: string, prefix: string): string {
  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  const safe = DOMPurify.sanitize(wrapped, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  }) as string;
  // strip the wrapper back off
  let body = safe.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  // block url(...) pointing anywhere except our own gradients
  body = body.replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, "none");
  // give every id a unique prefix and update the references to it
  body = body.replace(/\bid="([^"]+)"/g, (_m, id) => `id="${prefix}-${id}"`);
  body = body.replace(/url\(#([^)'"]+)\)/g, (_m, id) => `url(#${prefix}-${id})`);
  return body;
}

/** Plain text from the model or the person: never markup. */
export const cleanText = (s: string, max = 200) =>
  String(s ?? "").replace(/[<>]/g, "").slice(0, max).trim();
