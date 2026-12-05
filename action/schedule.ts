'use server';

import db from '@/lib/db'; // ปรับ path ให้ตรงกับโปรเจกต์

// TODO ทั้งสองฟังก์ชัน: ดึง session ฝั่ง server แล้วเช็กว่าผู้ใช้เป็นสมาชิกโปรเจกต์
// และมี ProjectRole ที่แก้ตารางได้ (เช่น OWNER/PRODUCER/DIRECTOR)

// ดึง asset ทั้งโปรเจกต์ (ทุกประเภท) สำหรับวาดบน Gantt
export const getProjectSchedule = async (projectId: string) => {
    return db.asset.findMany({
        where: { projectId },
        select: {
            id: true,
            type: true,
            title: true,
            status: true,
            startDate: true,
            endDate: true,
            assignedTo: { select: { id: true, name: true } },
        },
        orderBy: [{ type: 'asc' }, { startDate: 'asc' }],
    });
};

// บันทึกช่วงเวลาของ asset (ใช้ทั้งตอนลากแท่ง และตอนกด "Add to timeline")
export const updateAssetSchedule = async (
    assetId: string,
    startDate: Date,
    endDate: Date,
): Promise<{ success?: string; error?: string }> => {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return { error: 'Invalid date.' };
    }
    if (end < start) {
        return { error: 'End date must be after start date.' };
    }

    try {
        await db.asset.update({
            where: { id: assetId },
            data: { startDate: start, endDate: end },
        });
        return { success: 'Schedule updated.' };
    } catch {
        return { error: 'Failed to update schedule.' };
    }
};