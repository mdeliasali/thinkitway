import { ImageResponse } from "next/og";

/* Minimal OG image: file-convention, locked 1200x630 (zero CLS). */

export const alt = "WhatsApp AI Support Console - AI auto-replies, human hand-off and conversation logs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          backgroundColor: "#f7f7f2",
        }}
      >
        {/* Brand mark */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              backgroundColor: "#111111",
              display: "flex",
            }}
          />
          <div style={{ display: "flex", fontSize: 26, fontWeight: 600, color: "#111111" }}>
            AI support console
          </div>
        </div>

        {/* Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              display: "flex",
              fontSize: 88,
              fontWeight: 700,
              letterSpacing: -3,
              color: "#111111",
              lineHeight: 1.05,
            }}
          >
            WhatsApp AI Support
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div
              style={{
                width: 64,
                height: 8,
                borderRadius: 4,
                backgroundColor: "#25d366",
                display: "flex",
              }}
            />
            <div
              style={{
                display: "flex",
                fontSize: 28,
                fontWeight: 500,
                color: "#55554f",
              }}
            >
              Auto-replies, human hand-off, working hours and logs
            </div>
          </div>
        </div>

        {/* Footer line */}
        <div style={{ display: "flex", fontSize: 22, color: "#8c8c84" }}>
          Connect your WhatsApp Business number in minutes
        </div>
      </div>
    ),
    { ...size }
  );
}
