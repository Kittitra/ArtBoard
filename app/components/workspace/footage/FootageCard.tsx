'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { PiDotsThreeOutlineVerticalFill } from 'react-icons/pi';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { setFootageApproved } from '@/action/footageitem';
import { FootageItem, UserLite } from './types';

interface Props {
    item: FootageItem;
    href: string;            // ลิงก์ไปหน้า viewer
    calendarLink: string;    // ลิงก์ไปหน้า schedule ของโปรเจกต์
    canManage?: boolean;     // approve (ผูกกับ ProjectRole)
}

const UserAvatar = ({ user }: { user: UserLite }) =>
    user.image ? (
        <img src={user.image} alt={user.name ?? ''} className="w-6 h-6 rounded-full object-cover" />
    ) : (
        <span className="w-6 h-6 rounded-full bg-gray-300 text-[10px] flex items-center justify-center uppercase">
            {user.name?.[0] ?? '?'}
        </span>
    );

const FootageCard = ({ item, href, calendarLink, canManage = true }: Props) => {
    const [approved, setApproved] = useState(item.approved);
    const [error, setError] = useState('');
    const [, startTransition] = useTransition();

    const latest = item.FootageVersions[0];
    const thumb =
        latest?.thumbnailUrl ??
        (latest?.muxPlaybackId
            ? `https://image.mux.com/${latest.muxPlaybackId}/thumbnail.jpg?width=480`
            : null);

    // optimistic update: เปลี่ยน UI ก่อน ถ้า server ตอบ error ค่อยย้อนกลับ
    const run = (
        apply: () => void,
        revert: () => void,
        action: () => Promise<{ error?: string }>,
    ) => {
        setError('');
        apply();
        startTransition(async () => {
            const res = await action();
            if (res?.error) {
                revert();
                setError(res.error);
            }
        });
    };

    const toggleApproved = () => {
        const next = !approved;
        run(
            () => setApproved(next),
            () => setApproved(!next),
            () => setFootageApproved(item.id, next),
        );
    };

    return (
        <div className="flex flex-col gap-2 w-full mt-6">
            <div className="flex flex-row gap-5 w-full items-center bg-white p-4 rounded-lg text-sm">
                {/* Thumbnail ของ version ล่าสุด */}
                <div className="w-44 shrink-0 aspect-video bg-gray-100 rounded overflow-hidden flex items-center justify-center text-xs text-gray-400">
                    {thumb ? (
                        <img src={thumb} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                        'No video yet'
                    )}
                </div>

                {/* ข้อมูลหลัก */}
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="font-semibold truncate">{item.title}</span>
                        {approved && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                                Approved
                            </span>
                        )}
                    </div>

                    {item.description && (
                        <p className="text-xs text-gray-500 line-clamp-2">{item.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
                        <span>
                            {latest
                                ? `v${latest.versionNumber}${latest.label ? ` · ${latest.label}` : ''}`
                                : 'No versions'}
                        </span>
                        <span>{item._count.FootageVersions} version(s)</span>
                        <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
                        {item.asset && (
                            <span className="flex items-center gap-1">
                                by <UserAvatar user={item.asset.createdBy} />
                                {item.asset.createdBy.name}
                            </span>
                        )}
                    </div>
                </div>

                {/* Approve (Footage.approved) */}
                <Button
                    variant={approved ? 'default' : 'outline'}
                    size="sm"
                    disabled={!canManage}
                    onClick={toggleApproved}
                >
                    {approved ? 'Approved' : 'Approve'}
                </Button>

                {/* Menu */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <PiDotsThreeOutlineVerticalFill className="hover:cursor-pointer" size={20} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <Link href={href}>
                            <DropdownMenuItem>View</DropdownMenuItem>
                        </Link>
                        <Link href={calendarLink}>
                            <DropdownMenuItem>Schedule</DropdownMenuItem>
                        </Link>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {error && <span className="text-red-500 text-xs">{error}</span>}
        </div>
    );
};

export default FootageCard;