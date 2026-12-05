'use server';

// วางที่ action/task.ts

import  db  from '@/lib/db'; // ปรับ path ให้ตรงกับโปรเจกต์
import { notifyTaskAssigned } from '@/lib/notify';
import {
    TASK_KINDS,
    TASK_PRIORITIES,
    TASK_STATUSES,
    TaskInput,
} from '@/lib/task-type';

type Result = { success?: string; error?: string };

// TODO ทุก action: ดึง session ฝั่ง server แล้วเช็กว่าผู้ใช้เป็นสมาชิกโปรเจกต์
// และมี ProjectRole ที่แก้ตารางงานได้ (เช่น OWNER/PRODUCER/DIRECTOR)
// รวมถึง createdById ควรมาจาก session ไม่ใช่ค่าที่ client ส่งมา

// 'YYYY-MM-DD' -> Date (UTC เที่ยงคืน)
const parseDate = (s: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(`${s}T00:00:00.000Z`);
    return isNaN(d.getTime()) ? null : d;
};

// ตรวจและแปลง input ให้พร้อมบันทึก (ใช้ทั้งตอนสร้างและแก้ไข)
const validate = async (projectId: string, input: TaskInput) => {
    const title = input.title?.trim();
    if (!title) return { error: 'Title is required.' };

    if (!TASK_KINDS.includes(input.kind)) return { error: 'Invalid kind.' };
    if (!TASK_STATUSES.includes(input.status)) return { error: 'Invalid status.' };
    if (input.priority && !TASK_PRIORITIES.includes(input.priority)) {
        return { error: 'Invalid priority.' };
    }

    const start = parseDate(input.startDate);
    let end = parseDate(input.endDate);
    if (!start || !end) return { error: 'Invalid date.' };

    // milestone มีแค่วันเดียว
    if (input.kind === 'MILESTONE') end = start;
    if (end < start) return { error: 'End date must be on or after start date.' };

    // asset ที่ผูกต้องอยู่โปรเจกต์เดียวกัน
    if (input.assetId) {
        const asset = await db.asset.findUnique({
            where: { id: input.assetId },
            select: { projectId: true },
        });
        if (!asset || asset.projectId !== projectId) return { error: 'Invalid asset.' };
    }

    // ผู้รับผิดชอบต้องเป็นสมาชิกโปรเจกต์
    if (input.assigneeId) {
        const member = await db.userProject.findUnique({
            where: { userId_projectId: { userId: input.assigneeId, projectId } },
        });
        if (!member) return { error: 'Assignee is not a member of this project.' };
    }

    return {
        data: {
            title,
            description: input.description?.trim() || null,
            kind: input.kind,
            status: input.status,
            priority: input.priority ?? null,
            progress: Math.min(100, Math.max(0, Math.round(input.progress || 0))),
            // ตำแหน่งบนแถบความคืบหน้ารวม ใช้ได้เฉพาะ milestone
            progressMark:
                input.kind === 'MILESTONE' &&
                input.progressMark != null &&
                Number.isFinite(input.progressMark)
                    ? Math.min(100, Math.max(0, Math.round(input.progressMark)))
                    : null,
            startDate: start,
            endDate: end,
            assigneeId: input.assigneeId ?? null,
            assetId: input.assetId ?? null,
        },
    };
};

// ---------- อ่านข้อมูลทั้งหมดที่หน้า schedule ใช้ ----------
export const getScheduleData = async (projectId: string) => {
    const [tasks, assets, members, dependencies, project] = await Promise.all([
        db.task.findMany({
            where: { projectId },
            orderBy: [{ startDate: 'asc' }, { order: 'asc' }],
            include: {
                assignee: { select: { id: true, name: true } },
                asset: { select: { id: true, title: true } },
            },
        }),
        db.asset.findMany({
            where: { projectId },
            select: { id: true, title: true, type: true },
            orderBy: { createdAt: 'desc' },
        }),
        db.userProject.findMany({
            where: { projectId },
            select: { user: { select: { id: true, name: true } } },
        }),
        db.taskDependency.findMany({
            where: { predecessor: { projectId } },
            select: { id: true, predecessorId: true, successorId: true },
        }),
        db.project.findUnique({
            where: { id: projectId },
            select: { progress: true },
        }),
    ]);

    return {
        tasks,
        assets,
        members: members.map((m) => m.user),
        dependencies,
        overallProgress: project?.progress ?? 0,
    };
};

// ---------- Task ----------
export const createTask = async (
    projectId: string,
    createdById: string,
    input: TaskInput,
): Promise<Result> => {
    try {
        const v = await validate(projectId, input);
        if ('error' in v) return { error: v.error };

        const task = await db.task.create({
            data: { ...v.data, projectId, createdById },
            select: { id: true, title: true },
        });

        // มีผู้รับผิดชอบตั้งแต่สร้าง -> แจ้งเตือน (ข้ามถ้ามอบหมายให้ตัวเอง)
        await notifyTaskAssigned({
            taskId: task.id,
            taskTitle: task.title,
            projectId,
            assigneeId: v.data.assigneeId,
            actorId: createdById,
        });

        return { success: 'Task created.' };
    } catch {
        return { error: 'Failed to create task.' };
    }
};

export const updateTask = async (
    taskId: string,
    input: TaskInput,
    actorId?: string, // คนที่กดบันทึก (ไว้ข้ามการแจ้งเตือนเมื่อมอบหมายให้ตัวเอง) ควรมาจาก session
): Promise<Result> => {
    try {
        const task = await db.task.findUnique({
            where: { id: taskId },
            select: { projectId: true, assigneeId: true },
        });
        if (!task) return { error: 'Task not found.' };

        const v = await validate(task.projectId, input);
        if ('error' in v) return { error: v.error };

        await db.task.update({ where: { id: taskId }, data: v.data });

        // แจ้งเตือนเฉพาะเมื่อ "เปลี่ยนผู้รับผิดชอบ" เป็นคนใหม่ (แก้ฟิลด์อื่นไม่แจ้ง)
        if (v.data.assigneeId && v.data.assigneeId !== task.assigneeId) {
            await notifyTaskAssigned({
                taskId,
                taskTitle: v.data.title,
                projectId: task.projectId,
                assigneeId: v.data.assigneeId,
                actorId,
            });
        }

        return { success: 'Task updated.' };
    } catch {
        return { error: 'Failed to update task.' };
    }
};

// ใช้ตอนลาก/ยืดแท่งบน timeline (อัปเดตเฉพาะวันที่)
export const updateTaskDates = async (
    taskId: string,
    startDate: string,
    endDate: string,
): Promise<Result> => {
    const start = parseDate(startDate);
    let end = parseDate(endDate);
    if (!start || !end) return { error: 'Invalid date.' };

    try {
        const task = await db.task.findUnique({
            where: { id: taskId },
            select: { kind: true },
        });
        if (!task) return { error: 'Task not found.' };

        if (task.kind === 'MILESTONE') end = start;
        if (end < start) return { error: 'End date must be on or after start date.' };

        await db.task.update({
            where: { id: taskId },
            data: { startDate: start, endDate: end },
        });
        return { success: 'Schedule updated.' };
    } catch {
        return { error: 'Failed to update schedule.' };
    }
};

export const deleteTask = async (taskId: string): Promise<Result> => {
    try {
        await db.task.delete({ where: { id: taskId } });
        return { success: 'Task deleted.' };
    } catch {
        return { error: 'Failed to delete task.' };
    }
};

// ---------- Dependency (เส้นเชื่อมลำดับงาน) ----------
export const createDependency = async (
    predecessorId: string,
    successorId: string,
): Promise<Result> => {
    if (predecessorId === successorId) return { error: 'A task cannot depend on itself.' };

    try {
        const tasks = await db.task.findMany({
            where: { id: { in: [predecessorId, successorId] } },
            select: { projectId: true },
        });
        if (tasks.length !== 2 || tasks[0].projectId !== tasks[1].projectId) {
            return { error: 'Tasks must be in the same project.' };
        }

        await db.taskDependency.create({ data: { predecessorId, successorId } });
        return { success: 'Dependency created.' };
    } catch {
        return { error: 'Failed to create dependency (it may already exist).' };
    }
};

export const deleteDependency = async (dependencyId: string): Promise<Result> => {
    try {
        await db.taskDependency.delete({ where: { id: dependencyId } });
        return { success: 'Dependency deleted.' };
    } catch {
        return { error: 'Failed to delete dependency.' };
    }
};

// ---------- ความคืบหน้ารวมของโปรเจกต์ (ผู้ใช้ตั้งเอง ไม่ได้คำนวณจากงาน) ----------
export const updateProjectProgress = async (
    projectId: string,
    progress: number,
): Promise<Result> => {
    if (!Number.isFinite(progress)) return { error: 'Invalid progress.' };

    const value = Math.min(100, Math.max(0, Math.round(progress)));

    try {
        await db.project.update({
            where: { id: projectId },
            data: { progress: value },
        });
        return { success: 'Progress updated.' };
    } catch {
        return { error: 'Failed to update progress.' };
    }
};