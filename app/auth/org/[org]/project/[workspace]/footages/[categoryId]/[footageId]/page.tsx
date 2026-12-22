'use client';

import FootageViewer from '@/app/components/workspace/footage/FootageViewer';
import { FootageVersion } from '@/app/generated/prisma';
import { getFootageById, getFootageVersionsByFootageId } from '@/lib/api/Footage';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FootageProps, useFootageWorkspace } from '../FootageWorkSpaceContext';

export default function FootageVersionPage() {
    const { footageId } = useParams<{
        workspace: string;
        categoryId: string;
        footageId: string;
    }>();

    const { user } = useFootageWorkspace();

    const [footage, setFootage] = useState<FootageProps>();
    const [versions, setVersions] = useState<FootageVersion[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);

        Promise.all([
            getFootageById(footageId),
            getFootageVersionsByFootageId(footageId),
        ])
            .then(([f, v]) => {
                setFootage(f);
                setVersions(v);
            })
            .catch((e) => console.error('Failed to fetch footage:', e))
            .finally(() => setLoading(false));
    }, [footageId]);

    if (!user || !footage) return null;

    return (
        <FootageViewer
            versions={versions}
            moviePath={footageId}
            user={user}
            animationTitle={footage.title} // ชื่อ prop เดิมของ FootageViewer
            loading={loading}
            assetId={footage.assetId}
        />
    );
}