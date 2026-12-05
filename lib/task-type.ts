// วางที่ lib/task-types.ts
// ใช้ร่วมกันระหว่าง server action และ client component
// (ไม่ import จาก prisma client ฝั่ง client เพื่อไม่ให้ bundle บวม)

export const TASK_KINDS = ['TASK', 'MILESTONE'] as const;
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] as const;
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

export type TaskKindValue = (typeof TASK_KINDS)[number];
export type TaskStatusValue = (typeof TASK_STATUSES)[number];
export type TaskPriorityValue = (typeof TASK_PRIORITIES)[number];

export const KIND_LABEL: Record<TaskKindValue, string> = {
    TASK: 'Task',
    MILESTONE: 'Milestone',
};

export const STATUS_LABEL: Record<TaskStatusValue, string> = {
    TODO: 'To do',
    IN_PROGRESS: 'In progress',
    IN_REVIEW: 'In review',
    DONE: 'Done',
};

export const PRIORITY_LABEL: Record<TaskPriorityValue, string> = {
    LOW: 'Low',
    MEDIUM: 'Medium',
    HIGH: 'High',
    URGENT: 'Urgent',
};

export interface UserLite {
    id: string;
    name: string | null;
}

export interface AssetOption {
    id: string;
    title: string | null;
    type: string;
}

// วันที่เก็บเป็น 'YYYY-MM-DD' (นับรวมวันสุดท้าย) เพื่อเลี่ยงปัญหา timezone
export interface ScheduleTask {
    id: string;
    title: string;
    description: string | null;
    kind: TaskKindValue;
    status: TaskStatusValue;
    priority: TaskPriorityValue | null;
    progress: number;
    progressMark: number | null;   // ตำแหน่งของ milestone บนแถบความคืบหน้ารวม (0-100)
    startDate: string;
    endDate: string;
    assigneeId: string | null;
    assigneeName: string | null;
    assetId: string | null;
    assetTitle: string | null;
}

export interface DependencyItem {
    id: string;
    predecessorId: string;
    successorId: string;
}

// ข้อมูลที่ฟอร์มส่งเข้า createTask / updateTask
export interface TaskInput {
    title: string;
    description: string | null;
    kind: TaskKindValue;
    status: TaskStatusValue;
    priority: TaskPriorityValue | null;
    progress: number;
    progressMark: number | null;   // ใช้กับ MILESTONE เท่านั้น (ชนิดอื่นจะถูกบันทึกเป็น null)
    startDate: string;   // 'YYYY-MM-DD'
    endDate: string;     // 'YYYY-MM-DD' (นับรวม)
    assigneeId: string | null;
    assetId: string | null;
}