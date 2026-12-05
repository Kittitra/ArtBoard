"use client"

import Navbar from '@/app/components/Navbar'
import Link from 'next/link'
import React, { useEffect, useTransition } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useCurrentUser } from '@/hooks/use-current-user'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { AlertBasic } from '@/app/components/Aleart'
import { createProject, getProjectsWithAccess } from '@/action/project'
import { Project } from '@/app/generated/prisma'
import { usePathname } from 'next/navigation'

type Props = {}

type ProjectWithAccess = Project & { isMember: boolean }

const page = (props: Props) => {
    const [name, setName] = React.useState("");
    const [description, setDescription] = React.useState<string | undefined>("");
    const [isPending, startTransition] = useTransition();
    const [error, setError] = React.useState<string | undefined>("");
    const [success, setSuccess] = React.useState<string | undefined>("");
    const [aleart, setAleart] = React.useState(false);
    const [project, setProject] = React.useState<ProjectWithAccess[]>([]);
    const [loading, setLoading] = React.useState(true);
    // ชื่อ project ที่ผู้ใช้พยายามเข้าแต่ยังไม่ได้รับเชิญ (null = dialog ปิดอยู่)
    const [blockedProjectName, setBlockedProjectName] = React.useState<string | null>(null);

    const user = useCurrentUser();

    const path = usePathname();

    const orgPath = path.split("/")[3];

    // ถ้าไม่ใช่สมาชิก project → ยกเลิกการนำทางแล้วเปิด dialog แทน
    const guardAccess = (e: React.MouseEvent, item: ProjectWithAccess) => {
        if (item.isMember) return;
        if(item.ownerId === user?.id) return
        e.preventDefault();
        setBlockedProjectName(item.name);
    };

    const handleCreateProject = async () => {
        if (!name.trim()) {
            setError("Project name is required");
            handleAleart();
            return;
        }

        setError("");
        setSuccess("");

        startTransition(() => {
            createProject({
                name,
                orgId: orgPath,
                ownerId: user?.id || "",
                description,
            })
            .then((data) => {
                const newProject = data?.project;

                if (newProject) {
                    // ผู้สร้างถูกบันทึกเป็น OWNER ใน createProject แล้ว จึงเข้าได้ทันที
                    setProject((prev) => [...prev, { ...newProject, isMember: true }]);
                }
                setError(data?.error);
                setSuccess(data?.success);
                handleAleart();
            }).catch(() => {
                setError("Failed to create project. Please try again.");
                handleAleart();
            }).finally(() => {
                setName("");
            })
        });
    }

    const handleAleart = () => {
        setAleart(true);

        setTimeout(() => {
            setAleart(false);
        }, 3000);
    };

    useEffect(() => {
        if (!user?.id) return; // รอ user มาก่อน

        getProjectsWithAccess(orgPath, user.id).then((data) => {
            setProject(data);
        }).finally(() => {
            setLoading(false);
        });
    }, [user?.id]);

    // console.log(project)

  return (
    <div className='flex flex-col bg-custom w-full h-screen px-15 !pt-[5rem] relative overflow-x-hidden '>
        <Navbar />
        <div className='w-full flex flex-row justify-between '>
            <span className='text-white text-3xl'>All Project</span>
            <div className=' flex flex-row gap-3'>
                <Input className='w-85 text-white placeholder:text-white' placeholder='Search project...' />
            </div>
        </div>

        <div className='w-full flex flex-row gap-5 mt-10 flex-wrap '>

            <Dialog>
                <DialogTrigger>
                    <div className={`hover-highlight w-64 h-42 border-2 border-white border-dashed rounded-lg flex flex-col justify-center items-center ${loading ? "pointer-events-none opacity-50" : "hover:cursor-pointer"}`}>
                        <span className='text-white text-2xl'>+</span>
                        <span className='text-white'>New Project</span>
                    </div>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                    <DialogTitle>Project Title</DialogTitle>
                    <DialogDescription>
                        Enter the title of your project.
                    </DialogDescription>
                    <Input
                        placeholder="Project Title"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={isPending}
                    />

                    <DialogDescription>
                        Enter the title of your description.
                    </DialogDescription>
                    <Input
                        placeholder="Project Description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        disabled={isPending}
                    />

                    {error && (
                        <span className="text-red-500 text-sm mt-1 block">
                            {error}
                        </span>
                    )}
                    <Button className='mt-4' onClick={() => handleCreateProject()} disabled={isPending}>
                        Create
                    </Button>
                    </DialogHeader>
                </DialogContent>
            </Dialog>

            {loading ?

                <div className="w-full max-w-sm rounded-md border border-white p-4">
                    <div className="flex animate-pulse space-x-4">
                        <div className="flex-1 space-y-6 py-1">
                        <div className="h-2 rounded bg-gray-200"></div>
                        <div className="space-y-3">
                            <div className="grid grid-cols-3 gap-4">
                            <div className="col-span-2 h-2 rounded bg-gray-200"></div>
                            <div className="col-span-1 h-2 rounded bg-gray-200"></div>
                            </div>
                            <div className="h-2 rounded bg-gray-200"></div>
                        </div>
                        </div>
                    </div>
                </div>

            :
                <>
                    {project.map((items) => {
                            return (
                                <div key={items.id} className='w-64 h-42 bg-white rounded-lg flex flex-col justify-start items-start p-5 relative'>
                                    <Link
                                        href={`/auth/org/${orgPath}/project/${items.id}/script`}
                                        onClick={(e) => guardAccess(e, items)}
                                    >
                                        <span className='text-black hover:cursor-pointer'>{items.name}</span>
                                    </Link>
                                    <span className='text-gray-500 text-sm mt-22'>Create date: {new Date(items.createdAt).toLocaleDateString()}</span>
                                    <Link
                                        href={`/auth/org/${orgPath}/project/projectsetting/${items.id}`}
                                        onClick={(e) => guardAccess(e, items)}
                                    >
                                        <span className='absolute bottom-2 right-2 hover:cursor-pointer'>⚙️</span>
                                    </Link>
                                </div>
                            )
                    })}
                </>
            }
        </div>

        {/* Dialog สำหรับผู้ที่ยังไม่ได้รับเชิญเข้า project */}
        <Dialog
            open={blockedProjectName !== null}
            onOpenChange={(open) => { if (!open) setBlockedProjectName(null); }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>You haven't received an invitation yet.</DialogTitle>
                    <DialogDescription>
                        you don't have the permision to enter project &ldquo;{blockedProjectName}&rdquo;
                        
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button onClick={() => setBlockedProjectName(null)}>OK</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <div
            className={`absolute bottom-4 -right-10
            transition-all duration-300 ease-out
            ${aleart
            ? "opacity-100 -translate-x-15 scale-100"
            : "opacity-0 translate-x-10 scale-95 pointer-events-none"
            }`}
        >
            <AlertBasic message={success || error} />
        </div>
        <div className='flex flex-row gap-10 p-10'></div>
    </div>
  )
}

export default page