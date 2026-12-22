'use client';

import { FootageVersionLite, UserLite } from '@/app/components/workspace/footage/types';
import { createContext, useContext } from 'react';

export interface FootageState {
    id: string;
    name: string;
    projectId: string | null;
}

export interface FootageProps {
    id: string;
    title: string;
    description: string | null;
    approved: boolean;
    stateId: string | null;     // Footage.stateId เป็น optional ใน schema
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
    FootageVersions: FootageVersionLite[];
    _count: { FootageVersions: number };
}

interface FootageWorkspaceValue {
    user: any;                    // ผลจาก getUserByUserId
    categories: FootageState[];
    loading: boolean;
}

export const FootageWorkspaceContext =
    createContext<FootageWorkspaceValue | null>(null);

export const useFootageWorkspace = () => {
    const ctx = useContext(FootageWorkspaceContext);
    if (!ctx) {
        throw new Error('useFootageWorkspace must be used inside footages layout');
    }
    return ctx;
};