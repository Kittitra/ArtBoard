"use server";

// วางที่ action/comment.ts
//
// การแนบรูป: ใช้ Cloudinary แบบ signed upload (เดาจากที่โปรเจกต์ใช้ `secure_url`)
//   1) หน้าจอขอ "ลายเซ็นอัปโหลด" จาก getCommentUploadSignature (เช็กสิทธิ์ก่อน)
//   2) หน้าจออัปโหลดรูปตรงไปที่ Cloudinary (ไม่ผ่าน server เราจึงไม่ติดขีดจำกัดขนาด body ของ server action)
//   3) ส่ง url/publicId ที่ได้มาให้ addComment ซึ่งตรวจว่าเป็นไฟล์ของ asset นี้จริงก่อนบันทึก
// ต้องตั้งค่า .env: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
// ถ้าใช้ storage อื่น (S3, UploadThing ฯลฯ) แก้เฉพาะ getCommentUploadSignature, การตรวจ url ใน addComment
// และ helper ฝั่งหน้าจอ (lib/upload-comment-images.ts)

import { createHash } from "crypto";
import db from "@/lib/db";
import { auth } from "@/auth"; // ปรับให้ตรงกับระบบ auth ของคุณ (ตัวอย่างนี้เดาตาม next-auth v5)

const MAX_BODY_LENGTH = 2000;
const MAX_COMMENTS_PER_LOAD = 200;
const MAX_ATTACHMENTS = 4;
const ALLOWED_FORMATS = "jpg,jpeg,png,webp,gif";

// รูปแบบที่ส่งกลับให้หน้าจอ (author/avatar/text ตรงกับ interface Comment เดิมของ AnimationViewer)
export interface CommentAttachmentItem {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
}

export interface CommentItem {
  id: string;
  authorId: string | null;
  author: string;
  avatar?: string;
  text: string;
  versionId: string | null;
  timecode: number | null;
  createdAt: string; // ISO
  attachments: CommentAttachmentItem[];
}

// ข้อมูลรูปที่อัปโหลดเสร็จแล้ว ส่งเข้า addComment
export interface CommentAttachmentInput {
  url: string;
  publicId: string;
  width?: number | null;
  height?: number | null;
}

// ---------- helper (ไม่ export: ฟังก์ชันที่ export จากไฟล์ "use server" จะกลายเป็น endpoint) ----------

const commentSelect = {
  id: true,
  body: true,
  versionId: true,
  timecode: true,
  createdAt: true,
  author: { select: { id: true, name: true, image: true } },
  attachments: {
    select: { id: true, url: true, width: true, height: true },
    orderBy: { createdAt: "asc" },
  },
} as const;

type CommentRow = {
  id: string;
  body: string;
  versionId: string | null;
  timecode: number | null;
  createdAt: Date;
  author: { id: string; name: string | null; image: string | null } | null;
  attachments: { id: string; url: string; width: number | null; height: number | null }[];
};

const toItem = (c: CommentRow): CommentItem => ({
  id: c.id,
  authorId: c.author?.id ?? null,
  author: c.author?.name ?? "Unknown",
  avatar: c.author?.image ?? undefined,
  text: c.body,
  versionId: c.versionId,
  timecode: c.timecode,
  createdAt: c.createdAt.toISOString(),
  attachments: c.attachments,
});

const cloudinaryConfig = () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
};

// โฟลเดอร์บน Cloudinary ของ asset นี้ ใช้ยืนยันว่ารูปที่ส่งมาเป็นของ asset นี้จริง
const attachmentFolder = (assetId: string) => `comments/${assetId}`;

// ผู้ใช้จาก session + asset ที่เข้าถึงได้ไหม
// เข้าถึงได้ = สมาชิกโปรเจกต์ของ asset นั้น หรือ OWNER/ADMIN ขององค์กร (ใช้ทั้งอ่านและเขียนคอมเมนต์)
const loadAssetForUser = async (assetId: string) => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." } as const;

  const asset = await db.asset.findUnique({
    where: { id: assetId },
    select: { id: true, type: true, projectId: true, project: { select: { organizationId: true } } },
  });
  if (!asset) return { ok: false, error: "Asset not found." } as const;

  const [projectMember, orgMember] = await Promise.all([
    db.userProject.findUnique({
      where: { userId_projectId: { userId, projectId: asset.projectId } },
      select: { userId: true },
    }),
    db.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId: asset.project.organizationId } },
      select: { role: true },
    }),
  ]);

  const allowed =
    projectMember !== null || orgMember?.role === "OWNER" || orgMember?.role === "ADMIN";
  if (!allowed) return { ok: false, error: "You don't have permission to access these comments." } as const;

  return { ok: true, userId, asset } as const;
};

// version นี้เป็นของ asset นี้จริงไหม (แต่ละชนิดงานมีตาราง version ของตัวเอง)
const versionBelongsToAsset = async (assetId: string, assetType: string, versionId: string) => {
  switch (assetType) {
    case "ANIMATION":
      return (await db.animationVersion.count({ where: { id: versionId, animation: { assetId } } })) > 0;
    case "FOOTAGE":
      return (await db.footageVersion.count({ where: { id: versionId, footage: { assetId } } })) > 0;
    case "EDITED":
      return (await db.editedVersion.count({ where: { id: versionId, edited: { assetId } } })) > 0;
    case "SOUND":
      return (await db.soundVersion.count({ where: { id: versionId, sound: { assetId } } })) > 0;
    default:
      return false; // ชนิดงานที่ไม่มี version (script, storyboard, design)
  }
};

// ---------- ขอลายเซ็นสำหรับอัปโหลดรูปของคอมเมนต์ ----------
export async function getCommentUploadSignature(assetId: string): Promise<
  | {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      allowedFormats: string;
    }
  | { error: string }
> {
  const access = await loadAssetForUser(assetId);
  if (!access.ok) return { error: access.error };

  const config = cloudinaryConfig();
  if (!config) return { error: "Image upload is not configured." };

  const folder = attachmentFolder(access.asset.id);
  const timestamp = Math.round(Date.now() / 1000);

  // Cloudinary: เรียงพารามิเตอร์ที่เซ็นตามตัวอักษร ต่อด้วย api secret แล้ว SHA-1
  const toSign = `allowed_formats=${ALLOWED_FORMATS}&folder=${folder}&timestamp=${timestamp}`;
  const signature = createHash("sha1")
    .update(toSign + config.apiSecret)
    .digest("hex");

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    signature,
    folder,
    allowedFormats: ALLOWED_FORMATS,
  };
}

// ---------- อ่านคอมเมนต์ของ asset (ทุก version ใหม่สุดก่อน หน้าจอกรองตาม version เอง) ----------
export async function getComments(
  assetId: string,
): Promise<{ comments: CommentItem[] } | { error: string }> {
  const access = await loadAssetForUser(assetId);
  if (!access.ok) return { error: access.error };

  try {
    const rows = await db.comment.findMany({
      where: { assetId: access.asset.id },
      orderBy: { createdAt: "desc" },
      take: MAX_COMMENTS_PER_LOAD,
      select: commentSelect,
    });
    return { comments: rows.map(toItem) };
  } catch {
    return { error: "Failed to load comments." };
  }
}

// ---------- สร้างคอมเมนต์ ----------
export async function addComment(input: {
  assetId: string;
  versionId?: string | null; // ไม่ส่ง = คอมเมนต์ทั่วไปของงานทั้งชิ้น
  body: string;              // เว้นว่างได้ถ้ามีรูปแนบ
  timecode?: number | null;  // วินาทีในวิดีโอ (ไม่บังคับ)
  attachments?: CommentAttachmentInput[];
}): Promise<{ comment: CommentItem } | { error: string }> {
  const body = (input.body ?? "").trim();
  const attachments = input.attachments ?? [];

  if (!body && attachments.length === 0) return { error: "Comment can't be empty." };
  if (body.length > MAX_BODY_LENGTH) {
    return { error: `Comment is too long (max ${MAX_BODY_LENGTH} characters).` };
  }
  if (attachments.length > MAX_ATTACHMENTS) {
    return { error: `You can attach up to ${MAX_ATTACHMENTS} images.` };
  }

  const timecode = input.timecode ?? null;
  if (timecode !== null && (!Number.isFinite(timecode) || timecode < 0)) {
    return { error: "Invalid timecode." };
  }

  // ผู้เขียนมาจาก session ฝั่ง server ไม่รับจาก client
  const access = await loadAssetForUser(input.assetId);
  if (!access.ok) return { error: access.error };

  // รูปต้องเป็นไฟล์ที่อัปโหลดเข้าโฟลเดอร์ของ asset นี้บน Cloudinary ของเราเท่านั้น
  // ไม่งั้น client จะส่ง URL อะไรมาแนบก็ได้ (เช่นลิงก์ภายนอก หรือรูปของ asset อื่น)
  if (attachments.length > 0) {
    const config = cloudinaryConfig();
    if (!config) return { error: "Image upload is not configured." };

    const folder = attachmentFolder(access.asset.id);
    const urlPrefix = `https://res.cloudinary.com/${config.cloudName}/image/upload/`;

    const valid = attachments.every(
      (a) =>
        typeof a.url === "string" &&
        typeof a.publicId === "string" &&
        a.url.startsWith(urlPrefix) &&
        a.publicId.startsWith(`${folder}/`) &&
        a.url.includes(a.publicId),
    );
    if (!valid) return { error: "Invalid attachment." };
  }

  try {
    // versionId ต้องเป็นของ asset นี้ ไม่งั้นแนบคอมเมนต์ไปที่ version ของงานอื่นได้
    const versionId = input.versionId || null;
    if (versionId && !(await versionBelongsToAsset(access.asset.id, access.asset.type, versionId))) {
      return { error: "Version not found." };
    }

    const created = await db.comment.create({
      data: {
        body,
        assetId: access.asset.id,
        versionId,
        timecode,
        authorId: access.userId,
        attachments: {
          create: attachments.map((a) => ({
            url: a.url,
            publicId: a.publicId,
            width: a.width ?? null,
            height: a.height ?? null,
          })),
        },
      },
      select: commentSelect,
    });

    return { comment: toItem(created) };
  } catch {
    return { error: "Failed to post the comment." };
  }
}