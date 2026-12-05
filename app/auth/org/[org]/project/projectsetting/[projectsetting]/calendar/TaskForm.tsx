'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    AssetOption,
    KIND_LABEL,
    PRIORITY_LABEL,
    STATUS_LABEL,
    ScheduleTask,
    TASK_KINDS,
    TASK_PRIORITIES,
    TASK_STATUSES,
    TaskInput,
    TaskKindValue,
    TaskPriorityValue,
    TaskStatusValue,
    UserLite,
} from '@/lib/task-type';

interface Props {
    mode: 'create' | 'edit';
    initial?: ScheduleTask;
    assets: AssetOption[];
    members: UserLite[];
    saving?: boolean;
    error?: string;
    onSubmit: (input: TaskInput) => void;
    onDelete?: () => void;
    onClose: () => void;
}

const fieldClass =
    'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-gray-500';

const todayStr = () => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// ใช้ key={taskId ?? 'new'} ที่ฝั่งเรียก เพื่อให้ state รีเซ็ตเมื่อเปลี่ยน task
const TaskForm = ({
    mode,
    initial,
    assets,
    members,
    saving,
    error,
    onSubmit,
    onDelete,
    onClose,
}: Props) => {
    const [title, setTitle] = useState(initial?.title ?? '');
    const [description, setDescription] = useState(initial?.description ?? '');
    const [kind, setKind] = useState<TaskKindValue>(initial?.kind ?? 'TASK');
    const [status, setStatus] = useState<TaskStatusValue>(initial?.status ?? 'TODO');
    const [priority, setPriority] = useState<TaskPriorityValue | ''>(initial?.priority ?? '');
    const [progress, setProgress] = useState(initial?.progress ?? 0);
    // ตำแหน่งบนแถบความคืบหน้ารวม (เฉพาะ milestone) เก็บเป็น string เพื่อให้เว้นว่างได้
    const [progressMark, setProgressMark] = useState(
        initial?.progressMark != null ? String(initial.progressMark) : '',
    );
    const [startDate, setStartDate] = useState(initial?.startDate ?? todayStr());
    const [endDate, setEndDate] = useState(initial?.endDate ?? todayStr());
    const [assigneeId, setAssigneeId] = useState(initial?.assigneeId ?? '');
    const [assetId, setAssetId] = useState(initial?.assetId ?? '');
    const [localError, setLocalError] = useState('');

    const isMilestone = kind === 'MILESTONE';

    const handleSubmit = () => {
        if (!title.trim()) {
            setLocalError('Please enter a title.');
            return;
        }
        if (!startDate || (!isMilestone && !endDate)) {
            setLocalError('Please select dates.');
            return;
        }
        if (!isMilestone && endDate < startDate) {
            setLocalError('End date must be on or after start date.');
            return;
        }

        const mark = isMilestone && progressMark.trim() !== '' ? Number(progressMark) : null;
        if (mark !== null && (!Number.isFinite(mark) || mark < 0 || mark > 100)) {
            setLocalError('Position must be between 0 and 100.');
            return;
        }

        setLocalError('');
        onSubmit({
            title,
            description: description || null,
            kind,
            status,
            priority: priority || null,
            progress,
            progressMark: mark,
            startDate,
            endDate: isMilestone ? startDate : endDate,
            assigneeId: assigneeId || null,
            assetId: assetId || null,
        });
    };

    return (
        <div className="flex flex-col gap-4 bg-white rounded-lg p-5 w-80 shrink-0 h-fit max-h-[600px] overflow-auto text-sm">
            <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-700">
                    {mode === 'create' ? 'New task' : 'Task details'}
                </h3>
                <button
                    className="text-gray-400 hover:text-gray-600 text-lg leading-none"
                    onClick={onClose}
                    aria-label="Close"
                >
                    ×
                </button>
            </div>

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-title">Title</Label>
                <Input
                    id="task-title"
                    value={title}
                    placeholder="เช่น ถ่ายทำฉากที่ 3"
                    onChange={(e) => setTitle(e.target.value)}
                />
            </div>

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-description">Description</Label>
                <textarea
                    id="task-description"
                    rows={3}
                    className={fieldClass}
                    value={description}
                    placeholder="รายละเอียดของงาน"
                    onChange={(e) => setDescription(e.target.value)}
                />
            </div>

            <div className="flex gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                    <Label htmlFor="task-kind">Kind</Label>
                    <select
                        id="task-kind"
                        className={fieldClass}
                        value={kind}
                        onChange={(e) => setKind(e.target.value as TaskKindValue)}
                    >
                        {TASK_KINDS.map((k) => (
                            <option key={k} value={k}>{KIND_LABEL[k]}</option>
                        ))}
                    </select>
                </div>

                <div className="flex flex-col gap-1.5 flex-1">
                    <Label htmlFor="task-priority">Priority</Label>
                    <select
                        id="task-priority"
                        className={fieldClass}
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as TaskPriorityValue | '')}
                    >
                        <option value="">—</option>
                        {TASK_PRIORITIES.map((p) => (
                            <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="flex gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                    <Label htmlFor="task-start">{isMilestone ? 'Date' : 'Start'}</Label>
                    <input
                        id="task-start"
                        type="date"
                        className={fieldClass}
                        value={startDate}
                        onChange={(e) => {
                            setStartDate(e.target.value);
                            if (endDate < e.target.value) setEndDate(e.target.value);
                        }}
                    />
                </div>

                {!isMilestone && (
                    <div className="flex flex-col gap-1.5 flex-1">
                        <Label htmlFor="task-end">End</Label>
                        <input
                            id="task-end"
                            type="date"
                            className={fieldClass}
                            min={startDate}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                        />
                    </div>
                )}
            </div>

            <div className="flex gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                    <Label htmlFor="task-status">Status</Label>
                    <select
                        id="task-status"
                        className={fieldClass}
                        value={status}
                        onChange={(e) => setStatus(e.target.value as TaskStatusValue)}
                    >
                        {TASK_STATUSES.map((s) => (
                            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                        ))}
                    </select>
                </div>

                <div className="flex flex-col gap-1.5 w-20">
                    <Label htmlFor="task-progress">Progress %</Label>
                    <input
                        id="task-progress"
                        type="number"
                        min={0}
                        max={100}
                        className={fieldClass}
                        value={progress}
                        onChange={(e) => setProgress(Number(e.target.value))}
                    />
                </div>
            </div>

            {isMilestone && (
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="task-mark">Position on overall progress (%)</Label>
                    <input
                        id="task-mark"
                        type="number"
                        min={0}
                        max={100}
                        className={fieldClass}
                        value={progressMark}
                        placeholder="เช่น 25"
                        onChange={(e) => setProgressMark(e.target.value)}
                    />
                    <span className="text-[11px] text-gray-400">
                        เว้นว่าง = ไม่แสดงบนแถบความคืบหน้ารวม
                    </span>
                </div>
            )}

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-assignee">Assignee</Label>
                <select
                    id="task-assignee"
                    className={fieldClass}
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                        <option key={m.id} value={m.id}>{m.name ?? m.id}</option>
                    ))}
                </select>
            </div>

            <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-asset">Linked asset (optional)</Label>
                <select
                    id="task-asset"
                    className={fieldClass}
                    value={assetId}
                    onChange={(e) => setAssetId(e.target.value)}
                >
                    <option value="">None</option>
                    {assets.map((a) => (
                        <option key={a.id} value={a.id}>
                            {a.title ?? 'Untitled'} ({a.type})
                        </option>
                    ))}
                </select>
            </div>

            {(localError || error) && (
                <span className="text-red-500 text-xs">{localError || error}</span>
            )}

            <div className="flex gap-3 justify-between pt-1">
                {mode === 'edit' && onDelete ? (
                    <Button variant="outline" size="sm" disabled={saving} onClick={onDelete}>
                        Delete
                    </Button>
                ) : (
                    <span />
                )}

                <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button size="sm" disabled={saving} onClick={handleSubmit}>
                        {saving ? 'Saving...' : mode === 'create' ? 'Create' : 'Save'}
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default TaskForm;