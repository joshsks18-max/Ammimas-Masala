import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export const alt = "Ammima's Masala: homemade masala, ghee and spices from Chennai";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage() {
  const jarPng = await sharp(await readFile(path.join(process.cwd(), "public/renders/signature-chilli-powder.webp"))).resize(420, 525).png().toBuffer();
  const serif = await readFile(path.join(process.cwd(), "node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff"));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#281a12", color: "#fff5e5", padding: 64, fontFamily: "Cormorant" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 640 }}>
          <div style={{ fontSize: 40, opacity: 0.85 }}>Ammima&apos;s Masala</div>
          <div style={{ fontSize: 76, lineHeight: 1.02, marginTop: 24 }}>The Taste of Home. The Soul of Tradition.</div>
          <div style={{ display: "flex", marginTop: 36, fontSize: 28, background: "#e5ac26", color: "#281a12", padding: "10px 22px", borderRadius: 999, alignSelf: "flex-start", fontFamily: "sans-serif", fontWeight: 700 }}>
            Buy 1kg, get 200g free
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${jarPng.toString("base64")}`} width={400} height={500} alt="" style={{ marginLeft: "auto", alignSelf: "center", borderRadius: 24 }} />
      </div>
    ),
    { ...size, fonts: [{ name: "Cormorant", data: serif, weight: 600, style: "normal" }] },
  );
}
