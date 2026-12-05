"use server";

// วางที่ action/jobPosition.ts
// ต้องมี field นี้ใน UserProject ก่อน (ตาม back-relation `userproject UserProject[]` ที่คุณเพิ่มใน JobPosition แล้ว):
//
//   model UserProject {
//     ...
//     jobPositionId String?
//     jobPosition   JobPosition? @relation(fields: [jobPositionId], references: [id], onDelete: SetNull)
//   }
//
// และ JobPosition ต้องมี field สำหรับตำแหน่งมาตรฐาน (name ต้อง @unique เพื่อให้เติมซ้ำได้อย่างปลอดภัย):
//
//   model JobPosition {
//     id         String  @id @default(cuid())
//     name       String  @unique
//     department String?
//     isDefault  Boolean @default(false)
//     ...
//   }

import db from "@/lib/db";
import { DEFAULT_JOB_POSITIONS } from "@/lib/default-job-positions";
import { auth } from "@/auth"; // ปรับให้ตรงกับระบบ auth ของคุณ (ตัวอย่างนี้เดาตาม next-auth v5)

type ActionResult = { success?: string; error?: string };

// บทบาทในโปรเจกต์ที่จัดการตำแหน่งงานของคนอื่นได้
const MANAGER_PROJECT_ROLES = ["OWNER", "PRODUCER", "DIRECTOR"];

// ---------- helper (ไม่ export: ฟังก์ชันที่ export จากไฟล์ "use server" จะกลายเป็น endpoint) ----------

// เติมตำแหน่งมาตรฐานลงฐานข้อมูล (ไม่ซ้ำ: ตัวที่มีอยู่แล้วจะถูกข้าม) ทำครั้งเดียวต่อหนึ่ง process
// เพิ่มชื่อใน DEFAULT_JOB_POSITIONS แล้ว deploy ใหม่ ตำแหน่งใหม่จะโผล่เองโดยไม่ต้อง migrate/seed
let defaultsEnsured = false;

const ensureDefaultJobPositions = async () => {
  if (defaultsEnsured) return;

  const rows = DEFAULT_JOB_POSITIONS.flatMap((group) =>
    group.names.map((name) => ({ name, department: group.department, isDefault: true })),
  );

  try {
    await db.jobPosition.createMany({ data: rows, skipDuplicates: true });
    defaultsEnsured = true;
  } catch {
    // เติมไม่สำเร็จก็ไม่ให้หน้าพัง ลองใหม่ในคำขอถัดไป
  }
};

// ผู้ใช้จาก session + ดูได้/จัดการได้ไหม
//   ดูได้   = เป็นสมาชิกโปรเจกต์ หรือสมาชิกขององค์กรนั้น
//   จัดการได้ = OWNER/PRODUCER/DIRECTOR ของโปรเจกต์ หรือ OWNER/ADMIN ขององค์กร
const getProjectAccess = async (projectId: string) => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." } as const;

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      organizationId: true,
      members: { where: { userId }, select: { role: true } },
    },
  });
  if (!project) return { ok: false, error: "Project not found." } as const;

  const orgMember = await db.membership.findUnique({
    where: { userId_organizationId: { userId, organizationId: project.organizationId } },
    select: { role: true },
  });

  const projectRole = project.members[0]?.role;
  const canView = project.members.length > 0 || orgMember !== null;
  if (!canView) return { ok: false, error: "You don't have access to this project." } as const;

  const canManage =
    (projectRole !== undefined && MANAGER_PROJECT_ROLES.includes(projectRole)) ||
    orgMember?.role === "OWNER" ||
    orgMember?.role === "ADMIN";

  return { ok: true, userId, canManage } as const;
};

// ---------- ข้อมูลที่หน้า settings ใช้ ----------
export async function getProjectPersonnel(projectId: string) {
  const access = await getProjectAccess(projectId);
  if (!access.ok) return { error: access.error };

  await ensureDefaultJobPositions();

  const [members, positions] = await Promise.all([
    db.userProject.findMany({
      where: { projectId },
      select: {
        userId: true,
        role: true,
        jobPositionId: true,
        user: { select: { name: true, email: true, image: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    db.jobPosition.findMany({
      select: { id: true, name: true, department: true, isDefault: true },
    }),
  ]);

  // ตำแหน่งมาตรฐานก่อน เรียงตามลำดับกลุ่มใน DEFAULT_JOB_POSITIONS แล้วตามชื่อ ตำแหน่งที่สร้างเองไว้ท้ายสุด
  const departmentOrder = new Map(DEFAULT_JOB_POSITIONS.map((g, i): [string, number] => [g.department, i]));
  positions.sort(
    (a, b) =>
      Number(b.isDefault) - Number(a.isDefault) ||
      (departmentOrder.get(a.department ?? "") ?? 99) - (departmentOrder.get(b.department ?? "") ?? 99) ||
      a.name.localeCompare(b.name),
  );

  return {
    canManage: access.canManage,
    members: members.map((m) => ({
      userId: m.userId,
      name: m.user.name ?? m.user.email,
      email: m.user.email,
      avatarUrl: m.user.image ?? null,
      role: m.role as string,
      jobPositionId: m.jobPositionId,
    })),
    positions,
  };
}

// ---------- กำหนดตำแหน่งงานให้คนในโปรเจกต์ (null = ล้างตำแหน่ง) ----------
export async function setMemberJobPosition(
  projectId: string,
  userId: string,
  jobPositionId: string | null,
): Promise<ActionResult> {
  const access = await getProjectAccess(projectId);
  if (!access.ok) return { error: access.error };
  if (!access.canManage) return { error: "You don't have permission to change job positions." };

  try {
    // ต้องมีตำแหน่งนี้จริง
    if (jobPositionId) {
      const position = await db.jobPosition.findUnique({
        where: { id: jobPositionId },
        select: { id: true },
      });
      if (!position) return { error: "Job position not found." };
    }

    // update ด้วย composite key: ถ้าคนนี้ไม่ได้อยู่ในโปรเจกต์จะ throw (P2025) -> ตกไป catch
    await db.userProject.update({
      where: { userId_projectId: { userId, projectId } },
      data: { jobPositionId },
    });

    return { success: "Job position updated." };
  } catch {
    return { error: "Failed to update job position (is this person on the project?)." };
  }
}

// ---------- สร้างตำแหน่งงานใหม่ ----------
// ตาราง JobPosition ในตอนนี้เป็นของส่วนกลาง ตำแหน่งที่สร้างจะเห็นในทุกโปรเจกต์/องค์กร
export async function createJobPosition(
  projectId: string,
  rawName: string,
): Promise<{ position: { id: string; name: string } } | { error: string }> {
  const access = await getProjectAccess(projectId);
  if (!access.ok) return { error: access.error };
  if (!access.canManage) return { error: "You don't have permission to create job positions." };

  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) return { error: "Name is required." };
  if (name.length > 60) return { error: "Name is too long (max 60 characters)." };

  try {
    // ชื่อยังไม่ unique ใน schema จึงเช็กซ้ำแบบไม่สนตัวพิมพ์เล็ก/ใหญ่เอง ถ้ามีแล้วคืนอันเดิม
    const existing = await db.jobPosition.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
      select: { id: true, name: true },
    });
    if (existing) return { position: existing };

    const position = await db.jobPosition.create({
      data: { name },
      select: { id: true, name: true },
    });
    return { position };
  } catch {
    return { error: "Failed to create job position." };
  }
}