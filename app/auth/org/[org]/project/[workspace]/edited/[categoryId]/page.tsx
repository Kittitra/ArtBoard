'use client';

import Edited from '@/app/components/workspace/edited/Edited';
import { getEditedByStateId } from '@/lib/api/Edited';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EditedProps, useEditedWorkspace } from './EditedWorkspaceContext';

export default function EditedPage() {
    const { workspace, categoryId, org } = useParams<{
        workspace: string;
        categoryId: string;
        org: string;
    }>();

    const { user } = useEditedWorkspace();
    const [editedItems, setEditedItems] = useState<EditedProps[]>([]);

    useEffect(() => {
        getEditedByStateId(categoryId)
            .then(setEditedItems)
            .catch((e) => console.error('Failed to fetch edited:', e));
    }, [categoryId]);

    if (!user) return null;

    return (
        <Edited
            data={editedItems}
            moviePath={categoryId}
            projectId={workspace}
            user={user}
            orgPath={org}
        />
    );
}