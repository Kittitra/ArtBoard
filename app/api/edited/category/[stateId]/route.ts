import db from "@/lib/db";
import { NextRequest } from "next/server";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ stateId: string }> }
) {
  const { stateId } = await context.params;
    // console.log("context: ", context);
    // console.log("Received stateId: ", stateId); // ✅ ตรวจสอบค่า stateId ที่ได้รับจาก URL
  try {
    const edited = await db.edited.findMany({
        where: { stateId },
        orderBy: { createdAt: 'desc' },
        include: {
            asset: {
                select: {
                    id: true,
                    status: true,
                    createdBy: { select: { id: true, name: true, image: true } },
                    assignedTo: { select: { id: true, name: true, image: true } },
                },
            },
            EditedVersions: {
                orderBy: { versionNumber: 'desc' },
                take: 1,
                select: {
                    id: true, versionNumber: true, label: true,
                    thumbnailUrl: true, muxPlaybackId: true, createdAt: true,
                },
            },
            _count: { select: { EditedVersions: true } },
        },
    })

    if (!edited) {
      return Response.json({ error: "Edited not found" }, { status: 404 });
    }

    return Response.json(edited);
  } catch (error) {
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}