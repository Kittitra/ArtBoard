'use client';

import { createNewVideoCategory } from '@/action/video';
import SideBarVideo from '@/app/components/SideBarVideo';
import { useCurrentUser } from '@/hooks/use-current-user';
import { getAnimationCategoriesByProjectId } from '@/lib/api/Animation';
import { getUserByUserId } from '@/lib/api/User';
import { useParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import {
    AnimationState,
    AnimationWorkspaceContext,
} from './AnimationWorkspaceContext';

export default function AnimationLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { workspace } = useParams<{
        orgId: string;
        workspace: string;
        animationId: string;
    }>();

    const currentUser = useCurrentUser();

    const [selected, setSelected] = useState('');
    const [newCategoryName, setNewCategoryName] = useState('');
    const [error, setError] = useState<string | undefined>('');
    const [success, setSuccess] = useState<string | undefined>('');
    const [alert, setAlert] = useState(false);
    const [categories, setCategories] = useState<AnimationState[]>([]);
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [, startTransition] = useTransition();

    const handleAlert = () => {
        setAlert(true);
        setTimeout(() => setAlert(false), 3000);
    };

    const handleCreateNewVideoCategory = () => {
        if (!newCategoryName.trim()) {
            setError('Category name is required');
            return;
        }
        if (!currentUser?.id) return;

        setError('');
        setSuccess('');

        startTransition(() => {
            createNewVideoCategory({
                name: newCategoryName,
                userId: currentUser.id!,
                projectId: workspace,
                type: 'animation',
            })
                .then((data) => {
                    const created = data?.animationCategory;
                    if (created) {
                        setCategories((prev) => [created, ...prev]); // เพิ่มบนสุด
                    }
                    setError(data?.error);
                    setSuccess(data?.success);
                })
                .catch(() => setError('Failed to create animation category.'))
                .finally(() => {
                    setNewCategoryName('');
                    handleAlert();
                });
        });
    };

    // categories (โหลดครั้งเดียว ไม่โหลดซ้ำเวลาสลับหน้า)
    useEffect(() => {
        getAnimationCategoriesByProjectId(workspace)
            .then(setCategories)
            .catch((e) => console.error('Failed to fetch animation categories:', e))
            .finally(() => setLoading(false));
    }, [workspace]);

    // user
    useEffect(() => {
        if (!currentUser?.id) return;
        getUserByUserId(currentUser.id)
            .then(setUser)
            .catch((e) => console.error('Failed to fetch user:', e));
    }, [currentUser?.id]);

    // console.log("projecId: ", workspace)

    return (
        <AnimationWorkspaceContext.Provider value={{ user, categories, loading }}>
            <div className="flex flex-row w-full min-h-screen bg-custom !p-0">
                <SideBarVideo
                    setNewCategoryName={setNewCategoryName}
                    handleCreateNewVideoCategory={handleCreateNewVideoCategory}
                    onSelect={(title) => setSelected(title)}
                    data={categories}
                    loading={loading}
                />
                {children}
            </div>
        </AnimationWorkspaceContext.Provider>
    );
}