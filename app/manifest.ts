import type { MetadataRoute } from "next";

// Lets members add the app to their Home Screen: iPhone only allows Web Push from there (iOS 16.4+).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TradeExchange",
    short_name: "TradeExchange",
    description: "Work exchange for licensed electricians across Australia.",
    start_url: "/exchange",
    display: "standalone",
    background_color: "#16244a",
    theme_color: "#16244a",
    icons: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  };
}
