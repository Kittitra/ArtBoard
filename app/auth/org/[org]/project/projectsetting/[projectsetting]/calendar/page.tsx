import { getScheduleData } from '@/action/task';
import { ScheduleTask } from '@/lib/task-type';
import ProjectScheduler from './ProjectScheduler';
import Navbar from '@/app/components/Navbar';

// วางที่ app/auth/org/[org]/project/projectsetting/[projectsetting]/calendar/page.tsx
// (Next.js 15+ params เป็น Promise ถ้าใช้ Next 14 ให้เปลี่ยนเป็น { params: { projectsetting: string } })
export default async function SchedulePage({
    params,
}: {
    params: Promise<{ org: string; projectsetting: string }>;
}) {
    const { projectsetting: projectId } = await params;

    const { tasks, assets, members, dependencies, overallProgress } =
        await getScheduleData(projectId);

    // วันที่ส่งเป็น 'YYYY-MM-DD' (เก็บใน DB เป็น UTC เที่ยงคืน จึงตัดจาก ISO ได้ตรงๆ)
    const toDateStr = (d: Date) => d.toISOString().slice(0, 10);

    const scheduleTasks: ScheduleTask[] = tasks.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        kind: t.kind,
        status: t.status,
        priority: t.priority,
        progress: t.progress,
        progressMark: t.progressMark,
        startDate: toDateStr(t.startDate),
        endDate: toDateStr(t.endDate),
        assigneeId: t.assigneeId,
        assigneeName: t.assignee?.name ?? null,
        assetId: t.assetId,
        assetTitle: t.asset?.title ?? null,
    }));

    console.log("member: ", members)

    return (
        <div className="w-full p-10 pt-26">
            <Navbar />
            <ProjectScheduler
                projectId={projectId}
                overallProgress={overallProgress}
                tasks={scheduleTasks}
                links={dependencies}
                assets={assets}
                members={members}
            />
        </div>
    );
}