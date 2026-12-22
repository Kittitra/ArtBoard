'use client';

import EditedViewer from '@/app/components/workspace/edited/EditedViewer';
import { EditedVersion } from '@/app/generated/prisma';
import { getEditedById, getEditedVersionsByEditedId } from '@/lib/api/Edited';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EditedProps, useEditedWorkspace } from '../EditedWorkspaceContext';

export default function EditedVersionPage() {
    const { editedId } = useParams<{
        workspace: string;
        categoryId: string;
        editedId: string;
    }>();

    const { user } = useEditedWorkspace();

    const [edited, setEdited] = useState<EditedProps>();
    const [versions, setVersions] = useState<EditedVersion[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);

        Promise.all([
            getEditedById(editedId),
            getEditedVersionsByEditedId(editedId),
        ])
            .then(([f, v]) => {
                setEdited(f);
                setVersions(v);
            })
            .catch((e) => console.error('Failed to fetch edited:', e))
            .finally(() => setLoading(false));
    }, [editedId]);

    if (!user || !edited) return null;

    return (
        <EditedViewer
            versions={versions}
            moviePath={editedId}
            user={user}
            editedTitle={edited.title}
            loading={loading}
            assetId={edited.assetId}
        />
    );
}