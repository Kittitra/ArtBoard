'use client';

import { createNewVideo, createNewVideoCategory } from '@/action/video';
import SideBarVideo from '@/app/components/SideBarVideo';
import Animation from '@/app/components/workspace/animation/Animation';
import Edited from '@/app/components/workspace/edited/Edited';
import { EditedVersionLite, UserLite } from '@/app/components/workspace/edited/types';
import Footage from '@/app/components/workspace/footage/Footage';
import { getUserById } from '@/data/user';
import { useCurrentUser } from '@/hooks/use-current-user';
import { getAnimationByStateId, getAnimationCategoriesByProjectId } from '@/lib/api/Animation';
import { getEditedByStateId, getEditedCategoriesByProjectId } from '@/lib/api/Edited';
import { getFootageByStateId, getFootageCategoriesByProjectId } from '@/lib/api/Footage';
import { getUserByUserId } from '@/lib/api/User';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react'

interface FootageState {
    id:string
    name: string
    projectId: string | null
}

interface FootageProps {
    id: string;
    title: string;
    description: string | null;
    approved: boolean;
    stateId: string | null;     // Edited.stateId เป็น optional ใน schema
    createdAt: Date | string;
    updatedAt: Date | string;

    // มาจาก Asset (null ได้สำหรับแถวเก่าที่ยังไม่ backfill)
    asset: {
        id: string;
        status: string | null;
        createdBy: UserLite;
        assignedTo: UserLite | null;
    } | null;

    // เอาแค่ version ล่าสุด 1 อัน (orderBy versionNumber desc, take 1)
    EditedVersions: EditedVersionLite[];
    _count: { EditedVersions: number };
}

// interface Users {
//     id:            string         
//     name:          string
//     email:         string        
//     password:      string
//     emailVerified: string
//     image:         string
// }

const page = () => {

    const [selected, setSelected] = useState("");
    const [newCategoryName, setNewCategoryName] = useState("");
    const [error, setError] = useState<string | undefined>("");
    const [success, setSuccess] = useState<string | undefined>("");
    const [editedCategories, setEditedCategories] = useState<FootageState[]>([]);
    const [aleart, setAleart] = useState(false);
    const [loading, setLoading] = useState(true);
    const [edited, setEdited] = useState<FootageProps[]>([])
    const [users, setUsers] = useState<any>(null)
    const [showUploader, setShowUploader] = useState<boolean>(true)
    
    const [isPending, startTransition] = useTransition();

    const user = useCurrentUser();

    const path = usePathname();
    
    const org = path.split("/")[3];
    const projectPath = path.split("/")[5];
    const MoviePath = path.split("/")[7];
    
    const handleCreateNewVideoCategory = () => {

        if(!newCategoryName.trim()){
            setError("Category name is required");
            return;
            }

            if(!user?.id) return;

        setError("");
        setSuccess("");
    
        startTransition(() => {
            createNewVideoCategory({
                name: newCategoryName,
                userId: user.id,
                projectId: projectPath,
                type: "edited"
            })
            .then((data) => {
                const newCategoryFootage = data?.footageCategory;
    
                if (newCategoryFootage) {
                    setEditedCategories((prev) => [newCategoryFootage, ...prev]); // 🔥 เพิ่มบนสุด
                }
    
                setError(data?.error);
                setSuccess(data?.success);
            })
            .catch(() => {
                setError("Failed to create footage category.");
            })
            .finally(() => {
                setNewCategoryName("");
                handleAleart();
            });
        });
    }

    const handleAleart = () => {
        setAleart(true);

        setTimeout(() => {
            setAleart(false);
        }, 3000);
    };

    useEffect(() => {
        getEditedCategoriesByProjectId(projectPath)
        .then((categories) => {
            //   console.log("Footage Categories:", categories);
            setEditedCategories(categories);
            // console.log("Footage Categories:", categories); // ✅ ตรวจสอบข้อมูลที่ได้รับจาก API
        })
        .catch((error) => {
            console.error("Failed to fetch footage categories:", error);
        }).finally(() => {
            setLoading(false);
        })
    }, [projectPath]);

    useEffect(() => {
        getEditedByStateId(MoviePath)
        .then((edited) => {
            setEdited(edited);
        })
        .catch((error) => {
            console.error("Failed to fetch edited:", error);
        }).finally(() => {
            setLoading(false);
        })
    }, [MoviePath]);

     useEffect(() => {
        if(!user?.id){
            return;
        }
        getUserByUserId(user?.id)
        .then((users) => {
            setUsers(users);
        })
        .catch((error) => {
            console.error("Failed to fetch edited:", error);
        }).finally(() => {
            setLoading(false);
        })

        console.log(users)
    }, [user]);


    return (
        <div className='flex flex-row w-full min-h-screen bg-custom !p-0'>
            <SideBarVideo
                setNewCategoryName={setNewCategoryName}
                handleCreateNewVideoCategory={handleCreateNewVideoCategory}
                onSelect={(title) => setSelected(title)}
                data={editedCategories}
                loading={loading}
            />
            {users && <Edited data={edited} orgPath={org} moviePath={MoviePath} projectId={projectPath} user={users} />}
        </div>
    )
}

export default page