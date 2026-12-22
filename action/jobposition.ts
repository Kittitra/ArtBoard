"use server";

// วางที่ action/jobPosition.ts
// ตำแหน่งงานมี 2 ชนิด:
//   - ตำแหน่งมาตรฐานของระบบ  (organizationId = null, isDefault = true)  ทุก organization เห็น
//   - ตำแหน่งที่ organization สร้างเอง (organizationId = id ขององค์กร)  เห็นเฉพาะในองค์กรนั้น

import db from "@/lib/db";
import { DEFAULT_JOB_POSITIONS } from "@/lib/defaultJobPositions";
import type { JobPositionOption, PersonnelData } from "@/lib/job-position-types";
import { auth } from "@/auth"; // ปรับให้ตรงกับระบบ auth ของคุณ (ตัวอย่างนี้เดาตาม next-auth v5)

type ActionResult = { success?: string; error?: string };

// บทบาทในโปรเจกต์ที่จัดการตำแหน่งงานของคนอื่นได้
const MANAGER_PROJECT_ROLES = ["OWNER", "PRODUCER", "DIRECTOR"];

// ---------- helper (ไม่ export: ฟังก์ชันที่ export จากไฟล์ "use server" จะกลายเป็น endpoint) ----------

// เงื่อนไข "ตำแหน่งที่ organization นี้มองเห็น" = ของระบบ + ของ organization นี้เอง
const visibleTo = (organizationId: string) => ({
  OR: [{ organizationId: null }, { organizationId }],
});

// เติมตำแหน่งมาตรฐานลงฐานข้อมูล ทำครั้งเดียวต่อหนึ่ง process
// เพิ่มชื่อใน DEFAULT_JOB_POSITIONS แล้ว deploy ใหม่ ตำแหน่งใหม่จะโผล่เองโดยไม่ต้อง migrate/seed
let defaultsEnsured = false;

const ensureDefaultJobPositions = async () => {
  if (defaultsEnsured) return;

  const rows = DEFAULT_JOB_POSITIONS.flatMap((group) =>
    group.names.map((name) => ({
      name,
      department: group.department,
      isDefault: true,
      organizationId: null,
    })),
  );

  try {
    // @@unique([organizationId, name]) กันชื่อซ้ำของตำแหน่งระบบไม่ได้ (null สองค่าไม่ถือว่าเท่ากัน)
    // จึงดึงที่มีอยู่แล้วมาเทียบเอง แล้วเติมเฉพาะที่ขาด
    // (แนะนำให้เพิ่ม partial unique index ใน migration ด้วย ดู schema-jobposition.prisma)
    const existing = await db.jobPosition.findMany({
      where: { organizationId: null, name: { in: rows.map((r) => r.name) } },
      select: { name: true },
    });
    const have = new Set(existing.map((e) => e.name));
    const missing = rows.filter((r) => !have.has(r.name));

    if (missing.length > 0) {
      await db.jobPosition.createMany({ data: missing, skipDuplicates: true });
    }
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

  return { ok: true, userId, canManage, organizationId: project.organizationId } as const;
};

// ---------- ข้อมูลที่หน้า settings ใช้ ----------
export async function getProjectPersonnel(
  projectId: string,
): Promise<PersonnelData | { error: string }> {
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
    // เฉพาะตำแหน่งของระบบ + ของ organization นี้ (ของ organization อื่นไม่เห็น)
    db.jobPosition.findMany({
      where: visibleTo(access.organizationId),
      select: { id: true, name: true, department: true, isDefault: true, organizationId: true },
    }),
  ]);

  // เรียงตามลำดับกลุ่มใน DEFAULT_JOB_POSITIONS (ตำแหน่งที่ไม่มีกลุ่มไว้ท้ายสุด)
  // ในกลุ่มเดียวกัน ตำแหน่งมาตรฐานก่อน แล้วตามชื่อ
  const departmentOrder = new Map(DEFAULT_JOB_POSITIONS.map((g, i): [string, number] => [g.department, i]));
  positions.sort(
    (a, b) =>
      (departmentOrder.get(a.department ?? "") ?? 99) - (departmentOrder.get(b.department ?? "") ?? 99) ||
      Number(b.isDefault) - Number(a.isDefault) ||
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
    // ตำแหน่งต้องเป็นของระบบ หรือของ organization เดียวกับโปรเจกต์นี้เท่านั้น
    // (กันการเอา id ของตำแหน่งขององค์กรอื่นมาตั้งให้คนในโปรเจกต์ตัวเอง)
    if (jobPositionId) {
      const position = await db.jobPosition.findFirst({
        where: { id: jobPositionId, ...visibleTo(access.organizationId) },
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

// ---------- สร้างตำแหน่งงานใหม่ (เป็นของ organization ของโปรเจกต์นี้) ----------
export async function createJobPosition(
  projectId: string,
  rawName: string,
  department: string | null = null, // กลุ่มของตำแหน่งใหม่ (ไม่เลือก = null แสดงในกลุ่ม "Custom")
): Promise<{ position: JobPositionOption } | { error: string }> {
  const access = await getProjectAccess(projectId);
  if (!access.ok) return { error: access.error };
  if (!access.canManage) return { error: "You don't have permission to create job positions." };

  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) return { error: "Name is required." };
  if (name.length > 60) return { error: "Name is too long (max 60 characters)." };

  // กลุ่มต้องเป็นหนึ่งในกลุ่มที่มีอยู่ ไม่รับข้อความอิสระ เพื่อไม่ให้เกิดกลุ่มสะกดต่างกันไปเรื่อยๆ
  const validDepartments = DEFAULT_JOB_POSITIONS.map((g) => g.department);
  if (department !== null && !validDepartments.includes(department)) {
    return { error: "Invalid group." };
  }

  try {
    // เช็กชื่อซ้ำ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) เฉพาะในชุดที่ผู้ใช้มองเห็น = ของระบบ + ขององค์กรนี้
    // ชื่อซ้ำกับของ organization อื่นไม่เป็นไร เพราะแยกกันอยู่แล้ว
    // ถ้ามีแล้วคืนอันเดิม (ไม่เปลี่ยนกลุ่มของตำแหน่งที่คนอื่นใช้อยู่)
    const existing = await db.jobPosition.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, ...visibleTo(access.organizationId) },
      select: { id: true, name: true, department: true, isDefault: true, organizationId: true },
    });
    if (existing) return { position: existing };

    const position = await db.jobPosition.create({
      data: { name, department, isDefault: false, organizationId: access.organizationId },
      select: { id: true, name: true, department: true, isDefault: true, organizationId: true },
    });
    return { position };
  } catch {
    return { error: "Failed to create job position." };
  }
}