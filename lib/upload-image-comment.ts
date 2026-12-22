// วางที่ lib/upload-comment-images.ts (ใช้ฝั่ง client)
// อัปโหลดรูปตรงไปที่ Cloudinary ด้วยลายเซ็นที่ server ออกให้ แล้วคืนข้อมูลสำหรับส่งเข้า addComment
// ถ้าเปลี่ยนไปใช้ storage อื่น แก้ไฟล์นี้กับ getCommentUploadSignature / การตรวจ url ใน addComment

import { getCommentUploadSignature, type CommentAttachmentInput } from "@/action/comment";

export const uploadCommentImages = async (
  assetId: string,
  files: File[],
): Promise<CommentAttachmentInput[]> => {
  if (files.length === 0) return [];

  // ขอลายเซ็นครั้งเดียว ใช้กับทุกไฟล์ (ตรวจสิทธิ์ที่ server ตอนนี้)
  const sig = await getCommentUploadSignature(assetId);
  if ("error" in sig) throw new Error(sig.error);

  return Promise.all(
    files.map(async (file) => {
      const form = new FormData();
      form.append("file", file);
      form.append("api_key", sig.apiKey);
      form.append("timestamp", String(sig.timestamp));
      form.append("signature", sig.signature);
      form.append("folder", sig.folder);
      form.append("allowed_formats", sig.allowedFormats);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
        method: "POST",
        body: form,
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.secure_url) {
        const reason = data?.error?.message ? `: ${data.error.message}` : "";
        throw new Error(`Failed to upload ${file.name}${reason}`);
      }

      return {
        url: data.secure_url as string,
        publicId: data.public_id as string,
        width: (data.width as number | undefined) ?? null,
        height: (data.height as number | undefined) ?? null,
      };
    }),
  );
};