'use server';

import db from '@/lib/db'; // ปรับ path ให้ตรงกับที่ใช้ใน action/video
import { STATUS_OPTIONS } from '@/app/components/workspace/animation/types';

type Result = { success?: string; error?: string };

// TODO ทุก action: ดึง session ฝั่ง server แล้วเช็กว่าผู้ใช้เป็นสมาชิกโปรเจกต์
// และมี ProjectRole ที่ทำสิ่งนี้ได้ (เช่น approve เฉพาะ OWNER/PRODUCER/DIRECTOR)

export const setEditedApproved = async (
    editedId: string,
    approved: boolean,
): Promise<Result> => {
    try {
        await db.edited.update({
            where: { id: editedId },
            data: { approved },
        });
        return { success: 'Updated' };
    } catch {
        return { error: 'Failed to update approval.' };
    }
};

// สองอันล่างทำงานกับ Asset เหมือนกับของ animation/footage ทุกประการ
// ควรรวมเป็น asset-item.ts ไฟล์เดียวแล้วใช้ร่วมกันทั้งสามหน้า
export const setEditedStatus = async (
    assetId: string,
    status: string,
): Promise<Result> => {
    if (!STATUS_OPTIONS.some((s) => s.value === status)) {
        return { error: 'Invalid status.' };
    }
    try {
        await db.asset.update({
            where: { id: assetId },
            data: { status },
        });
        return { success: 'Updated' };
    } catch {
        return { error: 'Failed to update status.' };
    }
};

export const assignEdited = async (
    assetId: string,
    userId: string | null,
): Promise<Result> => {
    try {
        const asset = await db.asset.findUnique({
            where: { id: assetId },
            select: { projectId: true },
        });
        if (!asset) return { error: 'Asset not found.' };

        // มอบหมายได้เฉพาะสมาชิกของโปรเจกต์นั้น
        if (userId) {
            const member = await db.userProject.findUnique({
                where: { userId_projectId: { userId, projectId: asset.projectId } },
            });
            if (!member) return { error: 'User is not a member of this project.' };
        }

        await db.asset.update({
            where: { id: assetId },
            data: { assignedToId: userId },
        });
        return { success: 'Updated' };
    } catch {
        return { error: 'Failed to assign.' };
    }
};