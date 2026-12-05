export interface UserLite {
    id: string;
    name: string | null;
    image: string | null;
}

export interface AnimationVersionLite {
    id: string;
    versionNumber: number;
    label: string | null;
    thumbnailUrl: string | null;
    muxPlaybackId: string | null;
    createdAt: Date | string;
}

// รูปแบบข้อมูลที่ getAnimationByStateId ต้อง return (ดู query ใน reply)
export interface AnimationItem {
    id: string;
    title: string;
    description: string | null;
    approved: boolean;
    stateId: string;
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
    AnimationVersions: AnimationVersionLite[];
    _count: { AnimationVersions: number };
}

// Asset.status เป็น String? ใน schema จึงกำหนดค่าที่อนุญาตไว้ที่นี่ที่เดียว
export const STATUS_OPTIONS = [
    { value: 'in-progress', label: 'In progress', className: 'bg-blue-100 text-blue-700' },
    { value: 'in-review',   label: 'In review',   className: 'bg-amber-100 text-amber-700' },
    { value: 'revision',    label: 'Revision',    className: 'bg-red-100 text-red-700' },
    { value: 'done',        label: 'Done',        className: 'bg-green-100 text-green-700' },
] as const;

export type AssetStatus = (typeof STATUS_OPTIONS)[number]['value'];