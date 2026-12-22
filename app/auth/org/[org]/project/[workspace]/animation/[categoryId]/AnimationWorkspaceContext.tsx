'use client';

import { createContext, useContext } from 'react';
import { UserLite, AnimationVersionLite } from '@/app/components/workspace/animation/types';

export interface AnimationState {
    id: string;
    name: string;
    projectId: string | null;
}

export interface AnimationProps {
    id: string;
    title: string;
    description: string | null;
    approved: boolean;
    stateId: string;
    createdAt: Date | string;
    updatedAt: Date | string;
    assetId: string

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

interface AnimationWorkspaceValue {
    user: any;                       // ผลจาก getUserByUserId
    categories: AnimationState[];
    loading: boolean;
}

export const AnimationWorkspaceContext =
    createContext<AnimationWorkspaceValue | null>(null);

export const useAnimationWorkspace = () => {
    const ctx = useContext(AnimationWorkspaceContext);
    if (!ctx) {
        throw new Error('useAnimationWorkspace must be used inside animation layout');
    }
    return ctx;
};