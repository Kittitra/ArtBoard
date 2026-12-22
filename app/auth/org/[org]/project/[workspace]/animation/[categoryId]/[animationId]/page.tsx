'use client';

import AnimationViewer from '@/app/components/workspace/animation/AnimationViewer';
import { AnimationVersion } from '@/app/generated/prisma';
import {
    getAnimationById,
    getAnimationVersionsByAnimationId,
} from '@/lib/api/Animation';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    AnimationProps,
    useAnimationWorkspace,
} from '../AnimationWorkspaceContext';

export default function AnimationVersionPage() {
    const { animationId } = useParams<{
        orgId: string;
        categoryId: string;
        workspace: string;
        animationId: string;
    }>();

    const { user } = useAnimationWorkspace();

    const [animation, setAnimation] = useState<AnimationProps>();
    const [versions, setVersions] = useState<AnimationVersion[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);

        Promise.all([
            getAnimationById(animationId),
            getAnimationVersionsByAnimationId(animationId),
        ])
            .then(([anim, vers]) => {
                setAnimation(anim);
                setVersions(vers);
            })
            .catch((e) => console.error('Failed to fetch animation:', e))
            .finally(() => setLoading(false));
    }, [animationId]);

    if (!user || !animation) return null;

    // console.log(animation.assetId)

    return (
        <AnimationViewer
            versions={versions}
            moviePath={animationId}
            user={user}
            animationTitle={animation.title}
            loading={loading}
            assetId={animation.assetId}
        />
    );
}