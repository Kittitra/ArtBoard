'use client';

import { useCallback, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Gantt, IColumnConfig, Willow } from '@svar-ui/react-gantt';
import '@svar-ui/react-gantt/all.css';
import { Button } from '@/components/ui/button';
import { useCurrentUser } from '@/hooks/use-current-user';
import {
    createDependency,
    createTask,
    deleteDependency,
    deleteTask,
    updateProjectProgress,
    updateTask,
    updateTaskDates,
} from '@/action/task';
import {
    AssetOption,
    DependencyItem,
    ScheduleTask,
    TaskInput,
    UserLite,
} from '@/lib/task-type';
import TaskForm from './TaskForm';
import ProjectProgress from './ProjectProgress';

interface Props {
    projectId: string;
    overallProgress: number;
    canManage?: boolean;   // ผูกกับ ProjectRole: ปรับความคืบหน้ารวมได้หรือไม่
    tasks: ScheduleTask[];
    links: DependencyItem[];
    assets: AssetOption[];
    members: UserLite[];
}

const DAY = 24 * 60 * 60 * 1000;

// ซ่อนคอลัมน์ปุ่ม "+" ของ Gantt (เพิ่มงานผ่านปุ่ม Add task ของเราแทน เพื่อให้บันทึกลงฐานข้อมูล)
const COLUMNS: IColumnConfig[] = [
    { id: 'text', header: 'Task', flexgrow: 2 },
    { id: 'start', header: 'Start', align: 'center', width: 100, flexgrow: 1 },
    { id: 'duration', header: 'Days', align: 'center', width: 60, flexgrow: 1 },
];

// ---------- helper วันที่ ----------
// DB/ฟอร์มเก็บเป็น 'YYYY-MM-DD' (นับรวมวันสุดท้าย)
// Gantt ใช้ Date และ end แบบไม่นับรวม (exclusive) จึงต้องบวก/ลบ 1 วันตอนแปลง
const toLocalDate = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
};

const toDateStr = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const addDays = (d: Date, n: number) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
};

const daysBetween = (a: Date, b: Date) => Math.max(1, Math.round((b.getTime() - a.getTime()) / DAY));

const ProjectScheduler = ({
    projectId,
    overallProgress,
    canManage = true,
    tasks,
    links,
    assets,
    members,
}: Props) => {
    const router = useRouter();
    const currentUser = useCurrentUser();

    const [panel, setPanel] = useState<'closed' | 'create' | 'edit'>('closed');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [isPending, startTransition] = useTransition();

    const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

    // ---------- แปลงข้อมูลจาก DB เป็นรูปแบบที่ Gantt ใช้ ----------
    const ganttTasks = useMemo(
        () =>
            tasks.map((t) => {
                const start = toLocalDate(t.startDate);

                if (t.kind === 'MILESTONE') {
                    return { id: t.id, text: t.title, start, type: 'milestone' };
                }

                const end = addDays(toLocalDate(t.endDate), 1);
                return {
                    id: t.id,
                    text: t.title,
                    start,
                    end,
                    duration: daysBetween(start, end),
                    progress: t.progress,
                    type: 'task',
                };
            }),
        [tasks],
    );

    const ganttLinks = useMemo(
        () =>
            links.map((l) => ({
                id: l.id,
                source: l.predecessorId,
                target: l.successorId,
                type: 'e2s', // finish-to-start
            })),
        [links],
    );

    const selectedTask = tasks.find((t) => t.id === selectedId);

    // milestone ที่ตั้งตำแหน่ง (%) ไว้ จะแสดงเป็นจุดบนแถบความคืบหน้ารวม
    const progressMilestones = useMemo(
        () =>
            tasks
                .filter((t) => t.kind === 'MILESTONE' && t.progressMark !== null)
                .map((t) => ({ id: t.id, title: t.title, percent: t.progressMark as number })),
        [tasks],
    );

    // ---------- เรียก server action แล้วรีเฟรชข้อมูล ----------
    const run = useCallback(
        (action: () => Promise<{ error?: string }>, after?: () => void) => {
            setError('');
            startTransition(async () => {
                const res = await action();
                if (res?.error) setError(res.error);
                else after?.();
                router.refresh(); // ดึงข้อมูลใหม่ (ย้อนค่าบน Gantt ด้วยถ้าบันทึกไม่สำเร็จ)
            });
        },
        [router],
    );

    // ---------- ฟังเหตุการณ์จาก Gantt ----------
    const init = useCallback(
        (api: any) => {
            // ลาก/ยืดหดแท่ง: หน่วง 400ms เพื่อบันทึกครั้งเดียวหลังปล่อยเมาส์
            const scheduleSave = (id: string) => {
                clearTimeout(timers.current.get(id));
                timers.current.set(
                    id,
                    setTimeout(() => {
                        timers.current.delete(id);

                        const t = api.getTask(id);
                        if (!t?.start) return;

                        const start = new Date(t.start);
                        const isMilestone = t.type === 'milestone' || !t.end;
                        const startStr = toDateStr(start);
                        const endStr = isMilestone ? startStr : toDateStr(addDays(new Date(t.end), -1));

                        run(() => updateTaskDates(id, startStr, endStr));
                    }, 400),
                );
            };

            api.on('update-task', ({ id, inProgress }: { id: string | number; inProgress?: boolean }) => {
                if (inProgress) return;
                scheduleSave(String(id));
            });

            // คลิกแท่งงาน: เปิดแผงรายละเอียดด้านขวา
            api.on('select-task', ({ id }: { id: string | number }) => {
                setSelectedId(String(id));
                setPanel('edit');
            });

            // ลากเส้นเชื่อมลำดับงาน
            api.on('add-link', ({ link }: { link: { source: string | number; target: string | number } }) => {
                run(() => createDependency(String(link.source), String(link.target)));
            });
            api.on('delete-link', ({ id }: { id: string | number }) => {
                run(() => deleteDependency(String(id)));
            });

            // กันการเพิ่ม/ลบ task ภายใน Gantt เอง (ให้ทำผ่านฟอร์มเพื่อให้บันทึกลงฐานข้อมูล)
            api.intercept('add-task', () => false);
            api.intercept('delete-task', () => false);
        },
        [run],
    );

    // ---------- ฟอร์ม ----------
    const openCreate = () => {
        setSelectedId(null);
        setPanel('create');
    };

    const closePanel = () => {
        setPanel('closed');
        setSelectedId(null);
    };

    const handleSubmit = (input: TaskInput) => {
        if (panel === 'create') {
            if (!currentUser?.id) {
                setError('Please sign in again.');
                return;
            }
            run(() => createTask(projectId, currentUser.id!, input), closePanel);
        } else if (selectedId) {
            run(() => updateTask(selectedId, input, currentUser?.id), closePanel);
        }
    };

    const handleCommitProgress = (value: number) => {
        run(() => updateProjectProgress(projectId, value));
    };

    // คลิก milestone บนแถบความคืบหน้า -> เปิดแผงแก้ไขของ milestone นั้น
    const handleSelectMilestone = (id: string) => {
        setSelectedId(id);
        setPanel('edit');
    };

    const handleDelete = () => {
        if (!selectedId) return;
        if (!window.confirm('Delete this task?')) return;
        run(() => deleteTask(selectedId), closePanel);
    };

    return (
        <div className="flex flex-col gap-4 w-full">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Schedule</h2>
                <Button className="btn-custom" onClick={openCreate}>
                    Add task
                </Button>
            </div>

            {error && <span className="text-red-500 text-xs">{error}</span>}

            <ProjectProgress
                value={overallProgress}
                milestones={progressMilestones}
                canManage={canManage}
                saving={isPending}
                onCommit={handleCommitProgress}
                onSelectMilestone={handleSelectMilestone}
            />

            <div className="flex flex-row gap-4 w-full items-start">
                <div className="h-[600px] flex-1 min-w-0 bg-white rounded-lg overflow-hidden">
                    <Willow>
                        <Gantt init={init} tasks={ganttTasks} links={ganttLinks} columns={COLUMNS} />
                    </Willow>
                </div>

                {panel === 'create' && (
                    <TaskForm
                        key="new"
                        mode="create"
                        assets={assets}
                        members={members}
                        saving={isPending}
                        error={error}
                        onSubmit={handleSubmit}
                        onClose={closePanel}
                    />
                )}

                {panel === 'edit' && selectedTask && (
                    <TaskForm
                        key={selectedTask.id}
                        mode="edit"
                        initial={selectedTask}
                        assets={assets}
                        members={members}
                        saving={isPending}
                        error={error}
                        onSubmit={handleSubmit}
                        onDelete={handleDelete}
                        onClose={closePanel}
                    />
                )}
            </div>

            {tasks.length === 0 && (
                <p className="text-sm text-gray-400 text-center">
                    ยังไม่มีงานในตาราง กด "Add task" เพื่อเริ่มวางแผน
                </p>
            )}
        </div>
    );
};

export default ProjectScheduler;