// วางที่ lib/notify.ts
//
// สำคัญ: ไฟล์นี้ "ห้าม" ใส่ 'use server'
// ฟังก์ชันที่ export จากไฟล์ 'use server' จะกลายเป็น endpoint ที่ client เรียกได้
// ถ้าเป็นแบบนั้น ใครก็สร้างแจ้งเตือนปลอมให้คนอื่นได้ จึงให้เรียกใช้ได้เฉพาะจาก server action อื่นเท่านั้น

import db from '@/lib/db'; // default import ตามที่ใช้ใน action/organization

// ลิงก์ไปหน้า schedule ตามโครงสร้าง route ที่ใช้อยู่ (ปรับที่นี่ที่เดียวถ้า route เปลี่ยน)
const scheduleLink = (orgId: string, projectId: string) =>
    `/auth/org/${orgId}/project/projectsetting/${projectId}/calendar`;

interface NotifyTaskAssignedInput {
    taskId: string;
    taskTitle: string;
    projectId: string;
    assigneeId: string | null | undefined;  // ผู้รับผิดชอบคนใหม่
    actorId?: string | null;                // คนที่มอบหมาย
}

export const notifyTaskAssigned = async ({
    taskId,
    taskTitle,
    projectId,
    assigneeId,
    actorId,
}: NotifyTaskAssignedInput) => {
    // ไม่มีผู้รับผิดชอบ หรือมอบหมายให้ตัวเอง ไม่ต้องแจ้งเตือน
    if (!assigneeId || assigneeId === actorId) return;

    try {
        const [project, actor] = await Promise.all([
            db.project.findUnique({
                where: { id: projectId },
                select: { name: true, organizationId: true },
            }),
            actorId
                ? db.user.findUnique({ where: { id: actorId }, select: { name: true } })
                : null,
        ]);
        if (!project) return;

        await db.notification.create({
            data: {
                type: 'TASK_ASSIGNED',
                title: `${actor?.name ?? 'Someone'} assigned you a task`,
                body: `${taskTitle} · ${project.name}`,
                link: scheduleLink(project.organizationId, projectId),
                taskId,
                userId: assigneeId,
                actorId: actorId ?? null,
            },
        });
    } catch (err) {
        // แจ้งเตือนล้มเหลวต้องไม่ทำให้การบันทึกงานล้มเหลวไปด้วย แต่ต้อง log ไว้ ไม่งั้นหาสาเหตุไม่เจอ
        console.error('[notifyTaskAssigned] failed:', err);
    }
};

// ---------- คำเชิญเข้า Organization ----------

// ลิงก์ที่จะพาไปเมื่อคลิกแจ้งเตือน (ปรับที่นี่ที่เดียวถ้า route ที่รับคำเชิญต่างจากนี้)
const orgLink = (orgId: string) => `/auth/org/${orgId}/project`;

const roleLabel = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

interface NotifyOrgInvitedInput {
    inviteId: string;            // id ของแถว Invite ที่เพิ่งสร้าง (ใช้ตอนกด Accept/Decline)
    email: string;               // อีเมลของผู้ถูกเชิญ (ค่าเดียวกับ Invite.email)
    organizationId: string;
    role: string;                // Role ที่ถูกเชิญเข้ามา (OWNER/ADMIN/MEMBER/VIEWER)
    inviterId?: string | null;   // คนที่เชิญ
}

// เรียกหลังสร้าง Invite สำเร็จ
// แจ้งได้เฉพาะคนที่ "มีบัญชีอยู่แล้ว" เพราะ Notification ผูกกับ userId
// ถ้าอีเมลนี้ยังไม่ได้สมัคร จะไม่มีใครให้แจ้ง (ฟังก์ชันจะจบเงียบๆ)
export const notifyOrgInvited = async ({
    inviteId,
    email,
    organizationId,
    role,
    inviterId,
}: NotifyOrgInvitedInput) => {
    try {
        const [recipient, org, inviter] = await Promise.all([
            db.user.findFirst({
                where: { email: { equals: email.trim(), mode: 'insensitive' } },
                select: { id: true },
            }),
            db.organization.findUnique({
                where: { id: organizationId },
                select: { name: true },
            }),
            inviterId
                ? db.user.findUnique({ where: { id: inviterId }, select: { name: true } })
                : null,
        ]);

        if (!recipient || !org) {
            if (process.env.NODE_ENV !== 'production') {
                console.log(
                    `[notifyOrgInvited] skipped: ${!recipient ? `no user with email "${email}"` : 'organization not found'}`,
                );
            }
            return;
        }
        if (recipient.id === inviterId) {
            if (process.env.NODE_ENV !== 'production') {
                console.log('[notifyOrgInvited] skipped: inviter and recipient are the same user');
            }
            return; // เชิญตัวเอง ไม่ต้องแจ้ง
        }

        await db.notification.create({
            data: {
                type: 'ORG_INVITE',
                title: `${inviter?.name ?? 'Someone'} invited you to join ${org.name}`,
                body: `Role: ${roleLabel(role)}`,
                link: orgLink(organizationId),
                inviteId,
                userId: recipient.id,
                actorId: inviterId ?? null,
            },
        });
    } catch (err) {
        // แจ้งเตือนล้มเหลวต้องไม่ทำให้การเชิญล้มเหลวไปด้วย แต่ต้อง log ไว้ ไม่งั้นหาสาเหตุไม่เจอ
        console.error('[notifyOrgInvited] failed:', err);
    }
};