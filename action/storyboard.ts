
'use server';

import { AssetType, CameraMovement, ShotType } from "@/app/generated/prisma";
import  db  from "@/lib/db";
import Mux from "@mux/mux-node";
import { revalidatePath } from "next/cache";
import { v2 as cloudinary } from "cloudinary"
import { auth } from "@/auth";

// import type { ShotType, CameraMovement } from "@prisma/client";

export const getStoryboardByProjectId = async (projectId: string) => {
  try {
    const storyboards = await db.storyboard.findMany({
      where: { asset: { projectId } },
      orderBy: { createdAt: "desc" },
    });
    return { storyboards };
  } catch {
    return { error: "Failed to fetch storyboards." };
  }
};

export const createNewStoryboard = async ({
  title: rawTitle,
  projectId,
  ownerId,
}: {
  title: string;
  projectId: string;
  ownerId: string;
}) => {
  const title = (rawTitle ?? "").trim();
  if (!title) return { error: "Storyboard title is required." };

  // เช็คชื่อซ้ำภายใน project เดียวกัน (ผ่าน asset เพราะ Storyboard ไม่มี projectId)
  const existingStoryboard = await db.storyboard.findFirst({
    where: { title, asset: { projectId } },
    select: { id: true },
  });

  if (existingStoryboard) {
    return { error: "Storyboard name already exists." };
  }

  try {
    // สร้าง Asset กับ Storyboard พร้อมกันในคำสั่งเดียว (เกิดพร้อมกันหรือไม่เกิดเลย)
    const asset = await db.asset.create({
      data: {
        projectId,
        createdById: ownerId,
        type: "STORYBOARD",
        title,
        storyboard: { create: { title } }, // ผูก assetId ให้อัตโนมัติ
      },
      include: { storyboard: true },
    });

    revalidatePath(`/auth/project/${projectId}/storyboard`);
    return { newStoryboard: asset.storyboard, success: "Storyboard created successfully." };
  } catch {
    return { error: "Failed to create storyboard." };
  }
};


const shotInclude = {
  frame: true,
  scene: { select: { id: true, sceneNumber: true, heading: true } },
} as const;

// ---------------------------------------------------------------------------
// READ
// ---------------------------------------------------------------------------

export async function getStoryboard(storyboardId: string) {
  // TODO: auth check — confirm the current session owns the parent project
  // const session = await getServerSession(authOptions);
  // if (!session) throw new Error("Unauthorized");

  const storyboard = await db.storyboard.findUniqueOrThrow({
    where: { id: storyboardId },
    include: {
      shots: {
        orderBy: { order: "asc" },
        include: shotInclude,
      },
    },
  });

  return storyboard;
}

export type StoryboardWithShots = Awaited<ReturnType<typeof getStoryboard>>;
export type ShotWithRelations = StoryboardWithShots["shots"][number];

// ---------------------------------------------------------------------------
// CREATE
// ---------------------------------------------------------------------------

export async function createShot(storyboardId: string, afterShotId?: string | null) {
  const siblings = await db.shot.findMany({
    where: { storyboardId },
    orderBy: { order: "asc" },
    select: { id: true, order: true },
  });

  const order = nextOrder(siblings, afterShotId ?? null);

  const shot = await db.shot.create({
    data: {
      storyboardId,
      order,
      shotType: "WIDE",
      cameraMovement: "STATIC",
    },
    include: shotInclude,
  });

  revalidatePath(`/storyboards/${storyboardId}`);
  return shot;
}

// ---------------------------------------------------------------------------
// UPDATE
// ---------------------------------------------------------------------------

export async function updateShot(
  shotId: string,
  data: Partial<{
    shotType: ShotType | null;
    cameraMovement: CameraMovement | null;
    description: string | null;
    dialogue: string | null;
    duration: number | null;
    sceneId: string | null;
  }>
) {
  const shot = await db.shot.update({
    where: { id: shotId },
    data,
    include: shotInclude,
  });

  revalidatePath(`/storyboards/${shot.storyboardId}`);
  return shot;
}

// Move `shotId` to sit immediately before `beforeShotId` (pass null to move to the end).
export async function reorderShot(params: {
  storyboardId: string;
  shotId: string;
  beforeShotId: string | null;
}) {
  const { storyboardId, shotId, beforeShotId } = params;

  const siblings = await db.shot.findMany({
    where: { storyboardId, id: { not: shotId } },
    orderBy: { order: "asc" },
    select: { id: true, order: true },
  });

  const order = nextOrder(siblings, beforeShotId, { insertBefore: true });

  await db.shot.update({ where: { id: shotId }, data: { order } });
  revalidatePath(`/storyboards/${storyboardId}`);
  return order;
}

// Attach an already-uploaded image asset (e.g. a Cloudinary public ID/URL) to a shot's frame.
export async function attachFrameImage(shotId: string, imageAssetId: string) {
  const frame = await db.frame.upsert({
    where: { shotId },
    create: { shotId, imageAssetId },
    update: { imageAssetId, videoAssetId: null },
  });
  return frame;
}

// ---------------------------------------------------------------------------
// DELETE
// ---------------------------------------------------------------------------

export async function deleteShot(shotId: string) {
  const shot = await db.shot.delete({ where: { id: shotId } });
  revalidatePath(`/storyboards/${shot.storyboardId}`);
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const ORDER_STEP = 1000;

/**
 * Fractional-index helper. Given siblings sorted ascending by `order`:
 * - insertBefore: false (default) → place the new item right AFTER `anchorId` (or at the end if null)
 * - insertBefore: true            → place the new item right BEFORE `anchorId` (or at the end if null)
 */
function nextOrder(
  siblings: { id: string; order: number }[],
  anchorId: string | null,
  opts: { insertBefore?: boolean } = {}
) {
  if (anchorId === null) {
    const last = siblings[siblings.length - 1];
    return last ? last.order + ORDER_STEP : ORDER_STEP;
  }

  const anchorIndex = siblings.findIndex((s) => s.id === anchorId);
  if (anchorIndex === -1) {
    const last = siblings[siblings.length - 1];
    return last ? last.order + ORDER_STEP : ORDER_STEP;
  }

  if (opts.insertBefore) {
    const next = siblings[anchorIndex];
    const prev = siblings[anchorIndex - 1];
    if (!prev) return next.order / 2;
    return (prev.order + next.order) / 2;
  }

  const prev = siblings[anchorIndex];
  const next = siblings[anchorIndex + 1];
  if (!next) return prev.order + ORDER_STEP;
  return (prev.order + next.order) / 2;
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function uploadBufferToCloudinary(buffer: Buffer): Promise<{ secure_url: string }> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "storyboard-frames" },
      (error, result) => {
        if (error || !result) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

// ---------------------------------------------------------------------------
// IMPORT PDF (1 หน้า = 1 shot)
//   1) หน้าจอแปลงแต่ละหน้าเป็นรูป แล้วอัปโหลดตรงไป Cloudinary ด้วยลายเซ็นจาก getStoryboardUploadSignature
//      (ไม่ส่งรูปผ่าน server action เพราะ body จำกัดที่ 1 MB)
//   2) อัปโหลดครบแล้วจึงเรียก createStoryboardFromPdf สร้าง storyboard พร้อม shot ทั้งหมดในครั้งเดียว
// ---------------------------------------------------------------------------

const MAX_IMPORT_PAGES = 100; // ให้ตรงกับ MAX_PDF_PAGES ใน lib/import-storyboard-pdf.ts

const importFolder = (projectId: string) => `storyboard-frames/${projectId}`;

// ผู้ใช้จาก session + เข้าถึงโปรเจกต์นี้ได้ไหม (กติกาเดียวกับ action/comment.ts)
const requireProjectAccess = async (projectId: string) => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." } as const;

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });
  if (!project) return { ok: false, error: "Project not found." } as const;

  const [projectMember, orgMember] = await Promise.all([
    db.userProject.findUnique({
      where: { userId_projectId: { userId, projectId } },
      select: { userId: true },
    }),
    db.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId: project.organizationId } },
      select: { role: true },
    }),
  ]);

  const allowed =
    projectMember !== null || orgMember?.role === "OWNER" || orgMember?.role === "ADMIN";
  if (!allowed) return { ok: false, error: "You don't have permission to import into this project." } as const;

  return { ok: true, userId } as const;
};

export async function getStoryboardUploadSignature(projectId: string) {
  const access = await requireProjectAccess(projectId);
  if (!access.ok) return { error: access.error };

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return { error: "Image upload is not configured." };

  const folder = importFolder(projectId);
  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request(
    { allowed_formats: "jpg", folder, timestamp },
    apiSecret
  );

  return { cloudName, apiKey, timestamp, signature, folder, allowedFormats: "jpg" };
}

export async function createStoryboardFromPdf(input: {
  title: string;
  projectId: string;
  imageUrls: string[]; // เรียงตามหน้า PDF
}) {
  const title = (input.title ?? "").trim();
  if (!title) return { error: "Storyboard title is required." };

  const { projectId, imageUrls } = input;
  if (!Array.isArray(imageUrls) || imageUrls.length === 0) return { error: "The PDF has no pages." };
  if (imageUrls.length > MAX_IMPORT_PAGES) {
    return { error: `You can import up to ${MAX_IMPORT_PAGES} pages.` };
  }

  const access = await requireProjectAccess(projectId);
  if (!access.ok) return { error: access.error };

  // รับเฉพาะรูปที่อัปโหลดเข้าโฟลเดอร์ของโปรเจกต์นี้บน Cloudinary ของเรา
  const urlPrefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
  const valid = imageUrls.every(
    (url) =>
      typeof url === "string" &&
      url.startsWith(urlPrefix) &&
      url.includes(`/${importFolder(projectId)}/`)
  );
  if (!valid) return { error: "Invalid image." };

  try {
    const existing = await db.storyboard.findFirst({
      where: { title, asset: { projectId } },
      select: { id: true },
    });
    if (existing) return { error: "Storyboard name already exists." };

    const asset = await db.asset.create({
      data: {
        projectId,
        createdById: access.userId,
        type: "STORYBOARD",
        title,
        storyboard: {
          create: {
            title,
            shots: {
              create: imageUrls.map((imageAssetId, i) => ({
                order: (i + 1) * ORDER_STEP,
                shotType: "WIDE" as const,
                cameraMovement: "STATIC" as const,
                frame: { create: { imageAssetId } },
              })),
            },
          },
        },
      },
      include: { storyboard: true },
    });

    return { newStoryboard: asset.storyboard, success: "Storyboard imported successfully." };
  } catch (err) {
    console.error("createStoryboardFromPdf error:", err);
    return { error: "Failed to import storyboard." };
  }
}

// เรียกจาก client: ส่ง FormData ที่มี field "file"
export async function uploadFrameImage(shotId: string, formData: FormData) {
  const file = formData.get("file") as File | null;
  if (!file) throw new Error("No file provided");

  const buffer = Buffer.from(await file.arrayBuffer());
  const uploaded = await uploadBufferToCloudinary(buffer);

  return attachFrameImage(shotId, uploaded.secure_url);
}


// export const getStoryboardByProjectId = async (
//   values: z.infer<typeof StoryboardSchema>
// ) => {

//     const validateFields = StoryboardSchema.safeParse(values);
//   if (!validateFields.success) return { error: "invalid field!" };

//   const { title, userId, projectId } = validateFields.data;


//   const existingStoryboard = await db.storyboard.findFirst({
//       where: { title, asset: { projectId } },
//     });
//     if (existingStoryboard) return { error: "Design category already exists!" };

//     const asset = await db.asset.create({
//       data: {
//         projectId,
//         createdById: userId,
//         type: "STORYBOARD",
//         title,
//         storyboard: { create: { title } }, // ผูก assetId ให้อัตโนมัติ
//       },
//       include: { designCategory: true },
//     });

//     return {
//       success: "Create Design Category Success",
//       designCategory: asset.designCategory,
//     };
// };