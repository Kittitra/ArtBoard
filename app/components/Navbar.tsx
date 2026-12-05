"use client";

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCurrentUser } from '@/hooks/use-current-user'
import { getProjectById } from '@/lib/api/Project';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import path from 'path';
import React, { useEffect, useState } from 'react'
import { FaUser } from 'react-icons/fa'
import { IoSettingsOutline } from 'react-icons/io5'
import { MdNotificationsNone } from 'react-icons/md'
import NotificationBell from './NotificationBell';
import { Input } from '@/components/ui/input';

const Navbar = () => {
    const [title, setTitle] = useState<string>("");
    const [job, setJob] = useState<string>("");
    const [projectData, setProjectData] = useState<any>(null);
    const user = useCurrentUser();
    const pathname = usePathname();
    const [openDialog, setOpenDialog] = useState(false)
    

    const SignOut = () => {
        signOut();
    }

    const org = pathname.split("/")[3];
    const projectId = pathname.split("/")[5];
    const settingProjectId = pathname.split("/")[6];
    const workId = pathname.split("/")[7];

    useEffect(() => {
        const fetchProject = async () => {
            const project = await getProjectById(projectId);
            if(!project?.name){
                setTitle("");
                return;
            }
            // console.log("project : ", project);
            setTitle(project.name);
            setProjectData(project?.scripts.find((script: any) => script.id === workId));
        };
        // console.log("projectId: ", projectId);
        fetchProject();
    }, [projectId, workId]);

    const isOrgId = org !== undefined
    const isProjectId = settingProjectId !== undefined

    console.log(job)
        
  return (
    <nav className='w-full bg-white h-fit px-5 py-2 text-black absolute top-0 left-0 z-10 shadow-md'>
        <div className='w-full flex justify-between items-center'>

            <div className='flex flex-row gap-5 justify-between items-center'>
                <Link href={"/"}>
                    <div className='bg-gray-600 rounded-full w-6 h-6'></div>
                </Link>

                {isProjectId ?
                    <Link href={`/auth/org/${org}/project/`}> / PROJECT</Link>
                : 
                    <div></div>
                }

                {/* <Link href={`/auth/project/${pathname.split("/")[3]}`}> */}
                    <span>{title}

                        {projectData?.title ? ` / ${projectData.title}` : ""}
                    </span>
                {/* </Link> */}
            </div>

            <div className='flex flex-row gap-5'>

                <NotificationBell />

                <DropdownMenu> 
                <DropdownMenuTrigger>
                    <IoSettingsOutline size={27} className='text-gray-600' />
                </DropdownMenuTrigger>
                <DropdownMenuContent className='p-5'>
                    <DropdownMenuLabel className='flex flex-row justify-between gap-20'>
                        <div className='flex flex-col gap-7'>
                            <div className='flex flex-col'>
                                <span className='text-xl'>{user?.name}</span>
                                <span className='text-gray-400'>{user?.email}</span>
                            </div>
                            <div className='text-md flex flex-row gap-5'>
                                <span  >
                                    <Dialog>
                                        <DialogTrigger className='hover:cursor-pointer'>Setting</DialogTrigger>
                                        <DialogContent>
                                            <DialogHeader className='flex-col gap-5'>
                                            <DialogTitle>Job position</DialogTitle>
                                            <DialogDescription>
                                                <Input value={job} onChange={((e) => setJob(e.target.value))} />
                                            </DialogDescription>
                                            <DialogTitle>123</DialogTitle>

                                            </DialogHeader>
                                        </DialogContent>
                                    </Dialog>
                                </span>
                                <span className='hover:cursor-pointer' 
                                onClick={SignOut}>Signout</span>
                            </div>
                        </div>
                         <Avatar className='w-25 h-25'>
                            <AvatarImage src={user?.image || ""} />
                                <AvatarFallback className='bg-white'>
                                    <FaUser className='text-black' />
                                </AvatarFallback>
                        </Avatar>
                    </DropdownMenuLabel>
                    
                </DropdownMenuContent>
                </DropdownMenu>
                
            </div>
        </div>
    </nav>
  )
}

export default Navbar