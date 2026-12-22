"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  getProjectSettings,
  updateProjectGeneral,
  addProjectMember,
  changeProjectMemberRole,
  removeProjectMember,
  deleteProject,
} from "@/action/project";
import ProjectGeneralSettings, { ProjectGeneral } from "../../projectSettingComponent/projectGeneralSettings";
import ProjectMembersRoles, {
  ProjectMember,
  OrgMemberOption,
  ProjectRole,
} from "../../projectSettingComponent/projectMembersRoles";
import ProjectDangerZone, { ProjectImpactCounts } from "../../projectSettingComponent/projectDangerzone";
import Navbar from "@/app/components/Navbar";
import { createJobPosition, getProjectPersonnel, setMemberJobPosition } from "@/action/jobposition";
import ProjectJobPositions from "../../projectSettingComponent/projectJobPositions";
import type { PersonnelData } from "@/lib/job-position-types";

type SettingsData = {
  general: ProjectGeneral;
  members: ProjectMember[];
  availableOrgMembers: OrgMemberOption[];
  impactCounts: ProjectImpactCounts;
};

const Page = () => {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();

  // adjust the index to wherever the project id sits in your route, e.g. /auth/project/[projectId]/settings
  const orgId = pathname.split("/")[3];
  const projectId = pathname.split("/")[6];

  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<PersonnelData | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!projectId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    getProjectSettings(projectId)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load project settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // โหลดข้อมูลตำแหน่งงานแยกจากข้อมูลหลักของหน้า (คนละ action) จึงต้องดึงใหม่เองเมื่อรายชื่อสมาชิกเปลี่ยน
  const refreshJob = useCallback(async () => {
    if (!projectId) return;
    try {
      const res = await getProjectPersonnel(projectId);
      if ("error" in res) {
        setLoadError(res.error);
      } else {
        setLoadError("");
        setJob(res);
      }
    } catch {
      setLoadError("Failed to load job positions.");
    }
  }, [projectId]);

  useEffect(() => {
    refreshJob();
  }, [refreshJob]);

  if (loading) {
    return <div className="text-sm text-[#9b958c] p-6">Loading settings…</div>;
  }

  if (error || !data) {
    return <div className="text-sm text-[#c1584a] p-6">{error ?? "Project not found."}</div>;
  }

  const memberRole = data.members.find((item) => item.userId === user?.id);

  return (
    <div className="flex flex-col gap-5 p-6 w-full mx-auto">
      <div className="mb-10">
        <Navbar />
      </div>

      <ProjectGeneralSettings
        role={memberRole?.role}
        project={data.general}
        onSave={async (values) => {
          const result = await updateProjectGeneral(projectId, values);
          if (result.project) {
            setData((prev) => (prev ? { ...prev, general: { ...prev.general, ...values } } : prev));
          }
        }}
      />

      {memberRole?.role === "OWNER" && (
        <ProjectMembersRoles
          members={data.members}
          availableOrgMembers={data.availableOrgMembers}
          currentUserId={user?.id ?? ""}
          onAddMember={async (userId, role) => {
            const result = await addProjectMember(projectId, userId, role as ProjectRole);
            if (result.membership) {
              const added = data.availableOrgMembers.find((m) => m.userId === userId);
              if (added) {
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        members: [
                          ...prev.members,
                          { userId, name: added.name, email: added.email, avatarUrl: null, role },
                        ],
                        availableOrgMembers: prev.availableOrgMembers.filter((m) => m.userId !== userId),
                      }
                    : prev
                );
              }
              await refreshJob(); // คนใหม่ต้องโผล่ในรายการตำแหน่งงานด้วย
            }
          }}
          onChangeRole={async (userId, role) => {
            setData((prev) =>
              prev
                ? { ...prev, members: prev.members.map((m) => (m.userId === userId ? { ...m, role } : m)) }
                : prev
            );
            await changeProjectMemberRole(projectId, userId, role as ProjectRole);
            await refreshJob(); // ป้ายบทบาทในรายการตำแหน่งงานจะได้ตรงกัน
          }}
          onRemoveMember={async (userId) => {
            const removed = data.members.find((m) => m.userId === userId);
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    members: prev.members.filter((m) => m.userId !== userId),
                    availableOrgMembers: removed
                      ? [...prev.availableOrgMembers, { userId: removed.userId, name: removed.name, email: removed.email }]
                      : prev.availableOrgMembers,
                  }
                : prev
            );
            await removeProjectMember(projectId, userId);
            await refreshJob(); // คนที่ถูกลบต้องหายจากรายการตำแหน่งงานด้วย
          }}
        />
      )}

      {/* ย้ายออกมานอกเงื่อนไข OWNER: สมาชิกทุกคนในโปรเจกต์ดูตำแหน่งงานได้ (server อนุญาตให้ดู)
          ส่วนการแก้ไข component จะเปิดเฉพาะเมื่อ canManage เป็น true (OWNER/PRODUCER/DIRECTOR หรือ admin ขององค์กร) */}
      {loadError && <p className="text-xs text-[#c1584a]">{loadError}</p>}

      {job && (
        <ProjectJobPositions
          members={job.members}
          positions={job.positions}
          canEdit={job.canManage}
          onChangePosition={async (userId, jobPositionId) => {
            const res = await setMemberJobPosition(projectId, userId, jobPositionId);
            if (res.error) return res; // component จะแสดง error และย้อนค่าให้เอง
            setJob((prev) =>
              prev
                ? { ...prev, members: prev.members.map((m) => (m.userId === userId ? { ...m, jobPositionId } : m)) }
                : prev,
            );
          }}
          onCreatePosition={async (name, department) => {
            const res = await createJobPosition(projectId, name, department);
            if ("error" in res) return res;
            setJob((prev) =>
              prev && !prev.positions.some((p) => p.id === res.position.id)
                ? { ...prev, positions: [...prev.positions, res.position] }
                : prev,
            );
          }}
          orgId={orgId}
        />
      )}

      {memberRole?.role === "OWNER" && (
        <ProjectDangerZone
          projectName={data.general.name}
          impactCounts={data.impactCounts}
          onDelete={async () => {
            await deleteProject(projectId);
            // ใช้ orgId ที่ประกาศไว้ด้านบน (เดิมเว้นว่างไว้) พาไปรายการโปรเจกต์ของ organization
            router.push(`/auth/org/${orgId}/project`);
          }}
        />
      )}
    </div>
  );
};

export default Page;