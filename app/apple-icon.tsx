import { ImageResponse } from "next/og";

// Home Screen and notification icon: amber tile with the navy "TR" mark, as in the header. Generated at build time.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f4b70a", color: "#16244a", fontSize: 88, fontWeight: 900, letterSpacing: -4 }}>
      TR
    </div>,
    size,
  );
}
