'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { PiDotsThreeOutlineVerticalFill } from 'react-icons/pi';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    assignAnimation,
    setAnimationApproved,
    setAnimationStatus,
} from '@/action/animationItem';
import { AnimationItem, STATUS_OPTIONS, UserLite } from './types';
import { Avatar } from '@/components/ui/avatar';

interface Props {
    item: AnimationItem;
    href: string;            // ลิงก์ไปหน้า viewer
    members: UserLite[];     // สมาชิกโปรเจกต์ (UserProject -> user) สำหรับ assign
    canManage?: boolean;     // approve / เปลี่ยน status / assign (ผูกกับ ProjectRole)
}

const UserAvatar = ({ user }: { user: UserLite }) =>
    user.image ? (
        <img src={user.image} alt={user.name ?? ''} className="w-6 h-6 rounded-full object-cover" />
    ) : (
        <span className="w-6 h-6 rounded-full bg-gray-300 text-[10px] flex items-center justify-center uppercase">
            {user.name?.[0] ?? '?'}
        </span>
    );

const AnimationCard = ({ item, href, members, canManage = true }: Props) => {
    const [approved, setApproved] = useState(item.approved);
    const [status, setStatus] = useState(item.asset?.status ?? 'in-progress');
    const [assignee, setAssignee] = useState<UserLite | null>(item.asset?.assignedTo ?? null);
    const [error, setError] = useState('');
    const [, startTransition] = useTransition();

    const assetId = item.asset?.id;
    const latest = item.AnimationVersions[0];
    const thumb =
        latest?.thumbnailUrl ??
        (latest?.muxPlaybackId
            ? `https://image.mux.com/${latest.muxPlaybackId}/thumbnail.jpg?width=480`
            : null);

    const currentStatus = STATUS_OPTIONS.find((s) => s.value === status) ?? STATUS_OPTIONS[0];
    const controlsDisabled = !canManage || !assetId;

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
            () => setAnimationApproved(item.id, next),
        );
    };

    const changeStatus = (next: string) => {
        if (!assetId || next === status) return;
        const prev = status;
        run(
            () => setStatus(next),
            () => setStatus(prev),
            () => setAnimationStatus(assetId, next),
        );
    };

    const changeAssignee = (next: UserLite | null) => {
        if (!assetId) return;
        const prev = assignee;
        run(
            () => setAssignee(next),
            () => setAssignee(prev),
            () => assignAnimation(assetId, next?.id ?? null),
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
                        <span>{item._count.AnimationVersions} version(s)</span>
                        <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
                        {item.asset && (
                            <span className="flex items-center gap-1">
                                by <UserAvatar user={item.asset.createdBy} />
                                {item.asset.createdBy.name}
                            </span>
                        )}
                    </div>
                </div>

                {/* Status (Asset.status) */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            disabled={controlsDisabled}
                            className={`text-xs px-3 py-1 rounded-full ${currentStatus.className} disabled:opacity-60`}
                        >
                            {currentStatus.label}
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuLabel>Status</DropdownMenuLabel>
                        {STATUS_OPTIONS.map((s) => (
                            <DropdownMenuItem key={s.value} onClick={() => changeStatus(s.value)}>
                                {s.label}
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>

                {/* Assignee (Asset.assignedTo) */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            disabled={controlsDisabled}
                            className="flex items-center gap-2 text-xs w-36 disabled:opacity-60"
                        >
                            {assignee ? (
                                <>
                                    <UserAvatar user={assignee} />
                                    <span className="truncate">{assignee.name}</span>
                                </>
                            ) : (
                                <span className="text-gray-400">Unassigned</span>
                            )}
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuLabel>Assign to</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => changeAssignee(null)}>
                            Unassigned
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {members.map((m) => (
                            <DropdownMenuItem key={m.id} onClick={() => changeAssignee(m)}>
                                {m.name ?? m.id}
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>

                {/* Approve (Animation.approved) */}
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
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {error && <span className="text-red-500 text-xs">{error}</span>}
        </div>
    );
};

export default AnimationCard;