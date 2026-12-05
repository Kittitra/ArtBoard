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
    const footage = await db.footage.findMany({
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
            FootageVersions: {
                orderBy: { versionNumber: 'desc' },
                take: 1,
                select: {
                    id: true, versionNumber: true, label: true,
                    thumbnailUrl: true, muxPlaybackId: true, createdAt: true,
                },
            },
            _count: { select: { FootageVersions: true } },
        },
    })

    if (!footage) {
      return Response.json({ error: "Footage not found" }, { status: 404 });
    }

    return Response.json(footage);
  } catch (error) {
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}