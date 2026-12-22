import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  //   webpack: (config) => {
  //   config.resolve.alias = {
  //     ...config.resolve.alias,
  //     canvas: false,
  //   }
  //   return config
  // },
   serverExternalPackages: [
    "fluent-ffmpeg",
    "@ffmpeg-installer/ffmpeg",
  ],
  // pdfjs-dist เรียก require("canvas") / require("path2d-polyfill") เฉพาะตอนรันใน Node
  // เราใช้ใน browser เท่านั้น จึงชี้ไปที่ไฟล์เปล่า ไม่ต้องติดตั้งสองตัวนี้
  turbopack: {
    resolveAlias: {
      canvas: "./lib/empty-module.ts",
      "path2d-polyfill": "./lib/empty-module.ts",
    },
  },
};


export default nextConfig;
