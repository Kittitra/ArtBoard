"use server";

import db from "@/lib/db"
import { OrganizationSchema } from "@/schemas"
import * as z from "zod"
import { Role } from "@/app/generated/prisma";
import { revalidatePath } from "next/cache";
import { notifyOrgInvited } from "@/lib/notify";
import { auth } from "@/auth";

export const createOrganization = async (value: z.infer<typeof OrganizationSchema>) => {
    const validateFields = OrganizationSchema.safeParse(value);

    if (!validateFields.success) {
        return {error: "invalid field!"};
    }

    const { name, ownerId } = value
    try{
        const newOrg = await db.organization.create({
            data: {
                name,
                members: {
                    create: {
                        userId: ownerId,
                        role:"OWNER"
                    }
                }
            },
            include: {
                members: true
            }
        })

        return {success: "create organization success", org: newOrg}
    }catch(err){
        console.log(err)
    }
}

export const getOrganizationByUserId = async (userId: string) => {
    try {
        const orgData = await db.organization.findMany({
            where: {
                members: {
                    some: {
                        userId
                    }
                }
            },
            include: {
                members: true
            }
        });

        return orgData;
    } catch (error) {
        console.log(error);
        return [];
    }
};


export async function getOrganizationSettings(organizationId: string) {
  const organization = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true, image: true } } },
        orderBy: { role: "asc" },
      },
      invites: { orderBy: { createdAt: "desc" } },
      projects: {
        include: {
          members: {
            include: { user: { select: { name: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
 
  return {
    general: {
      id: organization.id,
      name: organization.name,
      // slug: organization.slug,
      logoUrl: organization.logoUrl,
      timezone: organization.timezone,
    },
    members: organization.members.map((m) => ({
      id: m.id,
      name: m.user.name ?? m.user.email,
      userId: m.userId,
      email: m.user.email,
      avatarUrl: m.user.image ?? null,
      role: m.role,
    })),
    pendingInvites: organization.invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
    })),
    projects: organization.projects.map((p) => {
      const owner = p.members.find((m) => m.role === "OWNER");
      return {
        id: p.id,
        name: p.name,
        ownerName: owner?.user.name ?? "Unassigned",
        memberCount: p.members.length,
        createdAt: p.createdAt.toISOString(),
        href: `/auth/project/${p.id}`,
      };
    }),
  };
}
 
// ---------------------------------------------------------------------------
// GENERAL
// ---------------------------------------------------------------------------
 
export async function updateOrgGeneral(
  organizationId: string,
  data: { name: string; timezone: string }
) {
  // const slugTaken = await db.organization.findFirst({
  //   where: { slug: data.slug, NOT: { id: organizationId } },
  //   select: { id: true },
  // });
  // if (slugTaken) return { error: "That URL slug is already taken." };
 
  const organization = await db.organization.update({
    where: { id: organizationId },
    data,
  });
 
  revalidatePath(`/auth/org/${organizationId}/settings`);
  return { organization };
}
 
export async function updateOrgLogo(organizationId: string, logoUrl: string) {
  const organization = await db.organization.update({
    where: { id: organizationId },
    data: { logoUrl },
  });
  revalidatePath(`/auth/org/${organizationId}/settings`);
  return organization;
}
 
// ---------------------------------------------------------------------------
// MEMBERS & ROLES
// ---------------------------------------------------------------------------

 export async function inviteMember(organizationId: string, rawEmail: string, role: Role) {
  // ผู้เชิญต้องมาจาก session ฝั่ง server ไม่รับ userId จาก client (ปลอมได้)
  const session = await auth();
  const inviterId = session?.user?.id;
  if (!inviterId) return { error: "Please sign in again." };

  // เฉพาะ OWNER / ADMIN ของ organization นี้เท่านั้นที่เชิญได้
  const inviter = await db.membership.findUnique({
    where: { userId_organizationId: { userId: inviterId, organizationId } },
  });
  if (!inviter || (inviter.role !== "OWNER" && inviter.role !== "ADMIN")) {
    return { error: "You don't have permission to invite members." };
  }

  // ไม่ให้เชิญเป็น OWNER (ถ้าจะโอนความเป็นเจ้าของ ให้ทำเป็นอีกขั้นตอนแยก)
  if (role === "OWNER") {
    return { error: "Invite as admin, then transfer ownership separately." };
  }

  // ทำอีเมลให้เป็นรูปแบบเดียวกัน กัน "A@x.com" กับ "a@x.com" กลายเป็นสองคำเชิญ
  const email = rawEmail.trim().toLowerCase();
  if (!email) return { error: "Email is required." };

  const existingMember = await db.membership.findFirst({
    where: {
      organizationId,
      user: { email: { equals: email, mode: "insensitive" } },
    },
  });
  if (existingMember) return { error: "This person is already a member." };

  const existingInvite = await db.invite.findFirst({
    where: { organizationId, email: { equals: email, mode: "insensitive" } },
  });
  if (existingInvite) return { error: "An invite is already pending for this email." };

  try {
    const invite = await db.invite.create({
      data: { organizationId, email, role },
    });

    await notifyOrgInvited({
      inviteId: invite.id,
      email,
      organizationId,
      role,
      inviterId,
    });

    // TODO: send the actual invite email here

    revalidatePath(`/auth/org/${organizationId}/settings`);
    return { invite };
  } catch {
    // เช่น ชน @@unique([email, organizationId]) จากการกดเชิญซ้อนกันสองครั้ง
    return { error: "Failed to create the invite." };
  }
}
 
export async function revokeInvite(inviteId: string) {
  const invite = await db.invite.delete({ where: { id: inviteId } });
  revalidatePath(`/auth/org/${invite.organizationId}/settings`);
}
 
export async function changeMemberRole(membershipId: string, role: Role) {
  const membership = await db.membership.findUniqueOrThrow({ where: { id: membershipId } });
 
  if (membership.role === "OWNER") {
    return { error: "Transfer ownership separately before changing this role." };
  }
 
  const updated = await db.membership.update({
    where: { id: membershipId },
    data: { role },
  });
 
  revalidatePath(`/auth/org/${membership.organizationId}/settings`);
  return { membership: updated };
}
 
// export async function removeMember(membershipId: string) {
//   const membership = await db.membership.findUniqueOrThrow({ where: { id: membershipId } });
 
//   if (membership.role === "OWNER") {
//     return { error: "The organization owner can't be removed." };
//   }
 
//   await db.membership.delete({ where: { id: membershipId } });
//   revalidatePath(`/auth/org/${membership.organizationId}/settings`);
//   return { success: true };
// }
 
// ---------------------------------------------------------------------------
// DANGER ZONE
// ---------------------------------------------------------------------------
 
export async function deleteOrganization(organizationId: string) {
  // TODO: auth check — only an OWNER should be able to call this
  await db.organization.delete({ where: { id: organizationId } });
  // no revalidatePath — the page is about to be gone; redirect from the client after this resolves
}

const requireOrgAdmin = async (organizationId: string) => {
  const session = await auth();
  const actorId = session?.user?.id;
  if (!actorId) return { error: "Please sign in again." } as const;

  const membership = await db.membership.findUnique({
    where: { userId_organizationId: { userId: actorId, organizationId } },
    select: { role: true },
  });
  if (!membership || (membership.role !== "OWNER" && membership.role !== "ADMIN")) {
    return { error: "You don't have permission to do this." } as const;
  }

  return { actorId } as const;
};

// เงื่อนไข "เป็นเจ้าของโปรเจกต์ใน organization นี้"
// นับทั้ง UserProject ที่เป็น OWNER และ Project.ownerId (กันโปรเจกต์เก่าที่ยังไม่มีแถว UserProject)
const ownedProjectsWhere = (userId: string, organizationId: string) => ({
  organizationId,
  OR: [{ ownerId: userId }, { members: { some: { userId, role: "OWNER" as const } } }],
});

type OwnedProject = { id: string; name: string };

// ---------- ดูว่าสมาชิกคนนี้เป็นเจ้าของโปรเจกต์ไหนบ้าง (ใช้แสดงใน dialog ก่อนลบ) ----------
export async function getOwnedProjectsForMember(
  membershipId: string,
): Promise<{ projects: OwnedProject[] } | { error: string }> {
  const membership = await db.membership.findUnique({
    where: { id: membershipId },
    select: { userId: true, organizationId: true },
  });
  if (!membership) return { error: "Member not found." };

  const guard = await requireOrgAdmin(membership.organizationId);
  if ("error" in guard) return { error: guard.error || ""};

  const projects = await db.project.findMany({
    where: ownedProjectsWhere(membership.userId, membership.organizationId),
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return { projects };
}

// ---------- โอนความเป็นเจ้าของโปรเจกต์จาก fromUserId ไปให้ toUserId ----------
export async function transferProjectOwnership(
  projectId: string,
  fromUserId: string,
  toUserId: string,
): Promise<{ success: true } | { error: string }> {
  if (fromUserId === toUserId) return { error: "Choose someone else." };

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      organizationId: true,
      ownerId: true,
      members: { where: { userId: fromUserId, role: "OWNER" }, select: { userId: true } },
    },
  });
  if (!project) return { error: "Project not found." };

  const guard = await requireOrgAdmin(project.organizationId);
  if ("error" in guard) return { error: guard.error || "" };

  const isCurrentOwner = project.ownerId === fromUserId || project.members.length > 0;
  if (!isCurrentOwner) return { error: "This person no longer owns the project." };

  // ผู้รับต้องเป็นสมาชิกของ organization เดียวกัน และไม่ใช่ VIEWER
  const newOwnerMembership = await db.membership.findUnique({
    where: { userId_organizationId: { userId: toUserId, organizationId: project.organizationId } },
    select: { role: true },
  });
  if (!newOwnerMembership || newOwnerMembership.role === "VIEWER") {
    return { error: "The new owner must be an organization member (not a viewer)." };
  }

  try {
    await db.$transaction([
      db.project.update({ where: { id: projectId }, data: { ownerId: toUserId } }),
      // ผู้รับ: เพิ่มเข้าโปรเจกต์ถ้ายังไม่อยู่ และตั้งเป็น OWNER
      db.userProject.upsert({
        where: { userId_projectId: { userId: toUserId, projectId } },
        create: { userId: toUserId, projectId, role: "OWNER" },
        update: { role: "OWNER" },
      }),
      // เจ้าของเดิม: ลดเป็น MEMBER (จะถูกถอดออกจากโปรเจกต์ทั้งหมดตอนลบจาก organization)
      db.userProject.updateMany({
        where: { userId: fromUserId, projectId },
        data: { role: "MEMBER" },
      }),
    ]);

    return { success: true };
  } catch {
    return { error: "Failed to transfer ownership." };
  }
}

// ---------- ลบสมาชิกออกจาก organization (แทนของเดิม) ----------
export async function removeMember(
  membershipId: string,
): Promise<{ success: true } | { error: string; ownedProjects?: OwnedProject[] }> {
  const membership = await db.membership.findUnique({ where: { id: membershipId } });
  if (!membership) return { error: "Member not found." };

  const guard = await requireOrgAdmin(membership.organizationId);
  if ("error" in guard) return { error: guard.error || "" };

  if (membership.role === "OWNER") {
    return { error: "The organization owner can't be removed." };
  }

  try {
    // เช็กและลบใน transaction เดียว กัน "เพิ่งกลายเป็นเจ้าของ" ระหว่างที่กำลังลบ
    const result = await db.$transaction(async (tx) => {
      const owned = await tx.project.findMany({
        where: ownedProjectsWhere(membership.userId, membership.organizationId),
        select: { id: true, name: true },
      });

      // ยังเป็นเจ้าของโปรเจกต์อยู่ -> ห้ามลบ ต้องโอนก่อน
      if (owned.length > 0) return { ownedProjects: owned };

      // ถอดออกจากทุกโปรเจกต์ใน organization นี้ ไม่งั้นยังเข้าโปรเจกต์ได้อยู่
      await tx.userProject.deleteMany({
        where: { userId: membership.userId, project: { organizationId: membership.organizationId } },
      });

      // ปลดงานที่เคยมอบหมายให้เขา ไม่งั้นจะค้างเป็นของคนที่เข้าโปรเจกต์ไม่ได้แล้ว
      await tx.task.updateMany({
        where: { assigneeId: membership.userId, project: { organizationId: membership.organizationId } },
        data: { assigneeId: null },
      });
      await tx.asset.updateMany({
        where: { assignedToId: membership.userId, project: { organizationId: membership.organizationId } },
        data: { assignedToId: null },
      });

      await tx.membership.delete({ where: { id: membershipId } });

      return { ownedProjects: null };
    });

    if (result.ownedProjects) {
      return {
        error: "Transfer ownership of these projects before removing this member.",
        ownedProjects: result.ownedProjects,
      };
    }

    revalidatePath(`/auth/org/${membership.organizationId}/settings`);
    return { success: true };
  } catch {
    return { error: "Failed to remove member." };
  }
}

// เพิ่มในไฟล์ action/organization.ts (ไฟล์ที่มี "use server" และ import db ไว้แล้ว)
// ต้อง import auth ด้วย (ปรับให้ตรงกับระบบของคุณ เช่น next-auth v5 มักเป็น auth จาก "@/auth")
//   import { auth } from "@/auth";

// คืน true ถ้าผู้ใช้ที่ล็อกอินอยู่ยังเป็นสมาชิกของ organization นี้
// อ่านผู้ใช้จาก session ฝั่ง server ไม่รับ userId จาก client จึงเช็กได้เฉพาะของตัวเอง
// (ถ้า organization ถูกลบ หรือไม่ได้ล็อกอิน ก็คืน false เช่นกัน)
export async function checkOrgAccess(organizationId: string): Promise<boolean> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return false;

  const membership = await db.membership.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
    select: { id: true },
  });

  return membership !== null;
}