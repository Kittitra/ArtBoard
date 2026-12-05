'use client';

import Footage from '@/app/components/workspace/footage/Footage';
import { getFootageByStateId } from '@/lib/api/Footage';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FootageProps, useFootageWorkspace } from './FootageWorkSpaceContext';

export default function FootagePage() {
    const { workspace, categoryId, org } = useParams<{
        workspace: string;
        categoryId: string;
        org: string;
    }>();

    const { user } = useFootageWorkspace();
    const [footages, setFootages] = useState<FootageProps[]>([]);

    useEffect(() => {
        getFootageByStateId(categoryId)
            .then(setFootages)
            .catch((e) => console.error('Failed to fetch footage:', e));
    }, [categoryId]);

    // console.log("p and c: ", workspace," ", categoryId)
    console.log("data footage: ", footages[0])

    if (!user) return null;

    return (
        <Footage
            data={footages}
            moviePath={categoryId}
            projectId={workspace}
            user={user}
            orgPath={org}
        />
    );
}