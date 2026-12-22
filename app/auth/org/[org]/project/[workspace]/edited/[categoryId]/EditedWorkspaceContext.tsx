'use client';

import { EditedVersionLite, UserLite } from '@/app/components/workspace/edited/types';
import { createContext, useContext } from 'react';

export interface EditedState {
    id: string;
    name: string;
    projectId: string | null;
}

export interface EditedProps {
    id: string;
    title: string;
    description: string | null;
    approved: boolean;
    stateId: string | null;     // Edited.stateId เป็น optional ใน schema
    createdAt: Date | string;
    updatedAt: Date | string;
    assetId: string | null;     // ใช้โหลด/ส่งคอมเมนต์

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

interface EditedWorkspaceValue {
    user: any;                    // ผลจาก getUserByUserId
    categories: EditedState[];
    loading: boolean;
}

export const EditedWorkspaceContext =
    createContext<EditedWorkspaceValue | null>(null);

export const useEditedWorkspace = () => {
    const ctx = useContext(EditedWorkspaceContext);
    if (!ctx) {
        throw new Error('useEditedWorkspace must be used inside edited layout');
    }
    return ctx;
};