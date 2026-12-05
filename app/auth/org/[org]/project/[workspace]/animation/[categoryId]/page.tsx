'use client';

import Animation from '@/app/components/workspace/animation/Animation';
import { getAnimationByStateId } from '@/lib/api/Animation';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    AnimationProps,
    useAnimationWorkspace,
} from './AnimationWorkspaceContext';

export default function AnimationPage() {
    const { org, workspace, categoryId } = useParams<{
        org: string;
        workspace: string;
        categoryId: string;
    }>();

    const { user } = useAnimationWorkspace();
    const [animations, setAnimations] = useState<AnimationProps[]>([]);

    useEffect(() => {
        getAnimationByStateId(categoryId)
            .then(setAnimations)
            .catch((e) => console.error('Failed to fetch animation:', e));
    }, [categoryId]);

    if (!user) return null;

    // console.log("workspace: ", workspace)

    return (
        <Animation
            data={animations}
            orgPath={org}
            moviePath={categoryId}
            projectId={workspace}
            user={user}
        />
    );
}