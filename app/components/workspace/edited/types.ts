// ใช้ UserLite และ STATUS_OPTIONS ร่วมกับ animation/footage เพื่อให้ status ตรงกันทั้งระบบ
// (ถ้าต้องการ ย้ายสองอย่างนี้ไปไว้ไฟล์กลาง เช่น workspace/shared/types.ts ได้)
import type { UserLite } from '@/app/components/workspace/animation/types';

export { STATUS_OPTIONS } from '@/app/components/workspace/animation/types';
export type { UserLite, AssetStatus } from '@/app/components/workspace/animation/types';

export interface EditedVersionLite {
    id: string;
    versionNumber: number;
    label: string | null;
    thumbnailUrl: string | null;
    muxPlaybackId: string | null;
    createdAt: Date | string;
}

// รูปแบบข้อมูลที่ getEditedByStateId ต้อง return (ดู query ใน reply)
export interface EditedItem {
    id: string;
    title: string;
    description: string | null;
    approved: boolean;
    stateId: string | null;     // Edited.stateId เป็น optional ใน schema
    createdAt: Date | string;
    updatedAt: Date | string;

    // มาจาก Asset (null ได้สำหรับแถวเก่าที่ยังไม่ backfill)
    asset: {
        id: string;
        status: string | null;
        createdBy: UserLite;
        assignedTo: UserLite | null;
    } | null;

    // เอาแค่ version ล่าสุด 1 อัน (orderBy versionNumber desc, take 1)
    EditedVersions: EditedVersionLite[];
    _count: { EditedVersions: number };
}