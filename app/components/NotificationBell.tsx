'use client';

// วางที่ app/components/NotificationBell.tsx

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MdNotificationsNone } from 'react-icons/md';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCurrentUser } from '@/hooks/use-current-user';
import {
    acceptOrgInvite,
    declineOrgInvite,
    getMyNotifications,
    markAllNotificationsRead,
    markNotificationRead,
    type NotificationItem,
} from '@/action/notification';

const POLL_MS = 30_000; // ดึงแจ้งเตือนใหม่ทุก 30 วินาที (เฉพาะตอนแท็บเปิดอยู่)

const timeAgo = (iso: string) => {
    const minutes = Math.floor(Math.max(0, Date.now() - new Date(iso).getTime()) / 60000);
    if (minutes < 1) return 'เมื่อสักครู่';
    if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`;
    return `${Math.floor(hours / 24)} วันที่แล้ว`;
};

// ข้อความบนปุ่มลิงก์ในหน้ารายละเอียด ตามชนิดของแจ้งเตือน
const linkLabel = (type: string) => {
    switch (type) {
        case 'TASK_ASSIGNED':
            return 'Open schedule';
        case 'ORG_INVITE':
            return 'View organization';
        default:
            return 'Open';
    }
};

const NotificationBell = () => {
    const user = useCurrentUser();
    const router = useRouter();
    const userId = user?.id;

    const [items, setItems] = useState<NotificationItem[]>([]);
    const [unread, setUnread] = useState(0);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [actionError, setActionError] = useState('');
    const [selected, setSelected] = useState<NotificationItem | null>(null); // รายการที่เปิดดูในหน้ารายละเอียด

    const load = useCallback(async () => {
        if (!userId) return;
        try {
            const res = await getMyNotifications(userId);
            setItems(res.items);
            setUnread(res.unreadCount);
        } catch {
            // เงียบไว้ ลองใหม่รอบถัดไป
        }
    }, [userId]);

    // โหลดตอนเริ่มต้น และดึงซ้ำเป็นระยะ
    useEffect(() => {
        load();
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') load();
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [load]);

    const handleOpen = (n: NotificationItem) => {
        if (!n.read && userId) {
            // อัปเดตหน้าจอทันที แล้วค่อยบันทึกเบื้องหลัง
            setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
            setUnread((u) => Math.max(0, u - 1));
            void markNotificationRead(userId, n.id);
        }
        setSelected(n); // เปิดหน้ารายละเอียด ลิงก์อยู่ที่ปุ่มในหน้านั้น
    };

    const handleReadAll = async () => {
        if (!userId) return;
        setItems((prev) => prev.map((x) => ({ ...x, read: true })));
        setUnread(0);
        await markAllNotificationsRead(userId);
    };

    // กด Accept / Decline บนคำเชิญเข้า organization
    const respondToInvite = async (n: NotificationItem, accept: boolean) => {
        if (!userId || !n.inviteId) return;

        setBusyId(n.id);
        setActionError('');

        const res = accept
            ? await acceptOrgInvite(userId, n.inviteId)
            : await declineOrgInvite(userId, n.inviteId);

        setBusyId(null);

        if (res.error) {
            setActionError(res.error);
            await load(); // คำเชิญอาจถูกยกเลิกไปแล้ว ดึงสถานะล่าสุดมาแสดง
            return;
        }

        await load();
        // ตอบรับแล้วรีเฟรชหน้า เพื่อให้รายการ organization/โปรเจกต์ของผู้ใช้อัปเดต
        if (accept) router.refresh();
    };

    const renderInvite = (n: NotificationItem) => (
        // ไม่ใช้ DropdownMenuItem เพราะมีปุ่มอยู่ข้างใน (กดแล้วเมนูไม่ควรปิดเอง)
        <div key={n.id} className="flex items-start gap-3 px-4 py-3 border-b border-gray-100 last:border-0">
            <span
                className={`mt-1.5 w-2 h-2 shrink-0 rounded-full ${
                    n.read ? 'bg-transparent' : 'bg-blue-500'
                }`}
            />
            <div className="flex flex-col gap-1 min-w-0 flex-1">
                <span className={`text-sm ${n.read ? 'text-gray-600' : 'font-medium'}`}>{n.title}</span>
                {n.body && <span className="text-xs text-gray-500">{n.body}</span>}
                <span className="text-[11px] text-gray-400">{timeAgo(n.createdAt)}</span>

                {n.invitePending ? (
                    <div className="flex gap-2 pt-1">
                        <Button
                            size="sm"
                            disabled={busyId === n.id}
                            onClick={() => respondToInvite(n, true)}
                        >
                            Accept
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === n.id}
                            onClick={() => respondToInvite(n, false)}
                        >
                            Decline
                        </Button>
                    </div>
                ) : (
                    <span className="text-[11px] text-gray-400 pt-1">
                        คำเชิญนี้ตอบรับแล้วหรือถูกยกเลิก
                    </span>
                )}
            </div>
        </div>
    );

    const renderItem = (n: NotificationItem) => (
        <DropdownMenuItem
            key={n.id}
            onClick={() => handleOpen(n)}
            className="flex items-start gap-3 rounded-none px-4 py-3 cursor-pointer"
        >
            <span
                className={`mt-1.5 w-2 h-2 shrink-0 rounded-full ${
                    n.read ? 'bg-transparent' : 'bg-blue-500'
                }`}
            />
            <div className="flex flex-col gap-0.5 min-w-0">
                <span className={`text-sm ${n.read ? 'text-gray-600' : 'font-medium'}`}>{n.title}</span>
                {n.body && <span className="text-xs text-gray-500 truncate">{n.body}</span>}
                <span className="text-[11px] text-gray-400">{timeAgo(n.createdAt)}</span>
            </div>
        </DropdownMenuItem>
    );

    const menu = (
        // เปิดเมนูแล้วดึงข้อมูลล่าสุดทันที ไม่ต้องรอรอบ polling
        <DropdownMenu onOpenChange={(open) => open && load()}>
            <DropdownMenuTrigger className="relative outline-none hover:cursor-pointer">
                <MdNotificationsNone size={27} className="text-gray-600" />
                {unread > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">
                        {unread > 9 ? '9+' : unread}
                    </span>
                )}
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between px-4 py-3">
                    <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
                    {unread > 0 && (
                        <button
                            type="button"
                            className="text-xs text-blue-600 hover:underline"
                            onClick={handleReadAll}
                        >
                            Mark all as read
                        </button>
                    )}
                </div>

                <DropdownMenuSeparator className="my-0" />

                {actionError && (
                    <p className="px-4 py-2 text-xs text-red-500 bg-red-50">{actionError}</p>
                )}

                <div className="max-h-96 overflow-auto">
                    {items.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-gray-400">
                            ยังไม่มีการแจ้งเตือน
                        </p>
                    ) : (
                        items.map((n) =>
                            n.type === 'ORG_INVITE' && n.inviteId ? renderInvite(n) : renderItem(n),
                        )
                    )}
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    );

    // Dialog ต้องอยู่ "นอก" DropdownMenu เพราะคลิกรายการแล้วเมนูจะปิดและถอด element ทิ้ง
    // ถ้าวางไว้ข้างใน dialog จะหายไปพร้อมเมนู
    const detailDialog = (
        <Dialog
            open={selected !== null}
            onOpenChange={(open) => {
                if (!open) setSelected(null);
            }}
        >
            <DialogContent>
                {selected && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{selected.title}</DialogTitle>
                            <DialogDescription>
                                {new Date(selected.createdAt).toLocaleString('th-TH')}
                                
                            </DialogDescription>
                        </DialogHeader>

                        {selected.body && (
                            <p className="text-sm text-gray-700 whitespace-pre-wrap">{selected.body}</p>
                        )}

                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" onClick={() => setSelected(null)}>
                                Close
                            </Button>
                            {selected.link && (
                                <Button
                                    onClick={() => {
                                        const link = selected.link!;
                                        setSelected(null);
                                        router.push(link);
                                    }}
                                >
                                    {linkLabel(selected.type)}
                                </Button>
                            )}
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );

    return (
        <>
            {menu}
            {detailDialog}
        </>
    );
};

export default NotificationBell;