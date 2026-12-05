'use server';

// วางที่ action/notification.ts

import db from '@/lib/db'; // ใช้ default import ตามไฟล์ organization actions ของคุณ

// TODO ทุกฟังก์ชัน: ตอนนี้รับ userId จาก client ซึ่งปลอมได้
// (ใครก็อ่านแจ้งเตือนของคนอื่น หรือกดรับ/ปฏิเสธคำเชิญแทนคนอื่นได้ถ้ารู้ inviteId)
// ให้เปลี่ยนไปอ่าน userId จาก session ฝั่ง server แล้วตัดพารามิเตอร์ userId ออก

export interface NotificationItem {
    id: string;
    type: string;
    title: string;
    body: string | null;
    link: string | null;
    read: boolean;
    createdAt: string;        // ISO
    inviteId: string | null;  // เฉพาะ ORG_INVITE
    invitePending: boolean;   // คำเชิญนี้ยังรอตอบรับอยู่ไหม (ถ้า false = ตอบรับแล้ว/ถูกยกเลิก)
}

type ActionResult = { success?: string; error?: string; organizationId?: string };

export const getMyNotifications = async (
    userId: string,
): Promise<{ items: NotificationItem[]; unreadCount: number }> => {
    const [rows, unreadCount] = await Promise.all([
        db.notification.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 20,
        }),
        db.notification.count({ where: { userId, readAt: null } }),
    ]);

    // คำเชิญที่ยังอยู่ในตาราง Invite = ยังรอตอบรับ (ถูกรับ/ปฏิเสธ/ยกเลิกแล้วแถวจะถูกลบ)
    const inviteIds = rows.map((n) => n.inviteId).filter((id): id is string => !!id);
    const pendingInvites = inviteIds.length
        ? await db.invite.findMany({
              where: { id: { in: inviteIds } },
              select: { id: true },
          })
        : [];
    const pendingSet = new Set(pendingInvites.map((i) => i.id));

    return {
        items: rows.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            body: n.body,
            link: n.link,
            read: n.readAt !== null,
            createdAt: n.createdAt.toISOString(),
            inviteId: n.inviteId,
            invitePending: n.inviteId ? pendingSet.has(n.inviteId) : false,
        })),
        unreadCount,
    };
};

export const markNotificationRead = async (userId: string, notificationId: string) => {
    // เช็ก userId ด้วย เพื่อไม่ให้ทำเครื่องหมายอ่านของคนอื่น
    await db.notification.updateMany({
        where: { id: notificationId, userId, readAt: null },
        data: { readAt: new Date() },
    });
};

export const markAllNotificationsRead = async (userId: string) => {
    await db.notification.updateMany({
        where: { userId, readAt: null },
        data: { readAt: new Date() },
    });
};

// ---------- ตอบรับ / ปฏิเสธคำเชิญเข้า Organization ----------

// ดึง invite และเช็กว่าส่งถึงอีเมลของผู้ใช้คนนี้จริง
const findInviteForUser = async (userId: string, inviteId: string) => {
    const [user, invite] = await Promise.all([
        db.user.findUnique({ where: { id: userId }, select: { email: true } }),
        db.invite.findUnique({ where: { id: inviteId } }),
    ]);

    if (!user || !invite) return { error: 'This invitation is no longer available.' } as const;

    if (invite.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) {
        return { error: 'This invitation was sent to a different email.' } as const;
    }

    return { invite } as const;
};

export const acceptOrgInvite = async (
    userId: string,
    inviteId: string,
): Promise<ActionResult> => {
    try {
        const found = await findInviteForUser(userId, inviteId);
        if ('error' in found) return { error: found.error };
        const { invite } = found;

        // ทำพร้อมกันทั้งหมดใน transaction: เพิ่ม Membership + ลบ invite + ทำเครื่องหมายอ่านแจ้งเตือน
        await db.$transaction([
            db.membership.upsert({
                where: {
                    userId_organizationId: { userId, organizationId: invite.organizationId },
                },
                create: {
                    userId,
                    organizationId: invite.organizationId,
                    role: invite.role,
                },
                update: {}, // เป็นสมาชิกอยู่แล้ว ไม่ทับ role เดิม
            }),
            db.invite.delete({ where: { id: inviteId } }),
            db.notification.updateMany({
                where: { userId, inviteId, readAt: null },
                data: { readAt: new Date() },
            }),
        ]);

        return { success: 'Joined organization.', organizationId: invite.organizationId };
    } catch {
        return { error: 'Failed to accept the invitation.' };
    }
};

export const declineOrgInvite = async (
    userId: string,
    inviteId: string,
): Promise<ActionResult> => {
    try {
        const found = await findInviteForUser(userId, inviteId);
        if ('error' in found) return { error: found.error };

        await db.$transaction([
            db.invite.delete({ where: { id: inviteId } }),
            db.notification.updateMany({
                where: { userId, inviteId, readAt: null },
                data: { readAt: new Date() },
            }),
        ]);

        return { success: 'Invitation declined.' };
    } catch {
        return { error: 'Failed to decline the invitation.' };
    }
};