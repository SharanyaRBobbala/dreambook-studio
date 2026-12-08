// The picture shown when someone shares your link (WhatsApp, Instagram, LinkedIn, Google).
import { ImageResponse } from "next/og";

export const alt = "Dreambook Studio: make your own AI goal journal";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80,
        background: "linear-gradient(135deg, #ffd1e6, #e6d4ff 35%, #cfe5ff 65%, #d4f2cf 85%, #ffe0bf)", color: "#4b2a7a" }}>
        <div style={{ fontSize: 40, fontWeight: 700, opacity: 0.8 }}>Dreambook Studio</div>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, marginTop: 16, maxWidth: 900 }}>Make a goal journal that is totally you</div>
        <div style={{ fontSize: 32, marginTop: 24, maxWidth: 900 }}>AI draws your stickers, picks your colours and builds your daily streak.</div>
      </div>
    ),
    size,
  );
}
