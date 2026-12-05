'use client';

import { createNewVideoCategory } from '@/action/video';
import SideBarVideo from '@/app/components/SideBarVideo';
import { useCurrentUser } from '@/hooks/use-current-user';
import { getFootageCategoriesByProjectId } from '@/lib/api/Footage';
import { getUserByUserId } from '@/lib/api/User';
import { useParams } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { FootageState, FootageWorkspaceContext } from './FootageWorkSpaceContext';

export default function FootageLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    // ชื่อ param ต้องตรงกับชื่อโฟลเดอร์ [xxx] ที่อยู่เหนือ footages/
    const { workspace } = useParams<{ workspace: string }>();

    const currentUser = useCurrentUser();

    const [selected, setSelected] = useState('');
    const [newCategoryName, setNewCategoryName] = useState('');
    const [error, setError] = useState<string | undefined>('');
    const [success, setSuccess] = useState<string | undefined>('');
    const [alert, setAlert] = useState(false);
    const [categories, setCategories] = useState<FootageState[]>([]);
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
                type: 'footage', // เดิมไฟล์ viewer ใส่ 'animation' ผิด
            })
                .then((data) => {
                    const created = data?.footageCategory;
                    if (created) {
                        setCategories((prev) => [created, ...prev]); // เพิ่มบนสุด
                    }
                    setError(data?.error);
                    setSuccess(data?.success);
                })
                .catch(() => setError('Failed to create footage category.'))
                .finally(() => {
                    setNewCategoryName('');
                    handleAlert();
                });
        });
    };

    useEffect(() => {
        getFootageCategoriesByProjectId(workspace)
            .then(setCategories)
            .catch((e) => console.error('Failed to fetch footage categories:', e))
            .finally(() => setLoading(false));
    }, [workspace]);

    useEffect(() => {
        if (!currentUser?.id) return;
        getUserByUserId(currentUser.id)
            .then(setUser)
            .catch((e) => console.error('Failed to fetch user:', e));
    }, [currentUser?.id]);

    return (
        <FootageWorkspaceContext.Provider value={{ user, categories, loading }}>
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
        </FootageWorkspaceContext.Provider>
    );
}