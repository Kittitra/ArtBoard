"use client";

// วางข้าง ProjectMembersRoles ในโฟลเดอร์ settingComponent ของหน้า projectsetting
// (ปรับ path ของ SettingsSection ให้ตรงกับที่ ProjectMembersRoles ใช้อยู่)
//
// ตัวอย่างการใช้ในหน้า page (client):
//
//   const [data, setData] = useState<Awaited<ReturnType<typeof getProjectPersonnel>> | null>(null);
//   useEffect(() => { getProjectPersonnel(projectId).then(setData); }, [projectId]);
//   if (!data || "error" in data) return null;
//
//   <ProjectJobPositions
//     members={data.members}
//     positions={data.positions}
//     canEdit={data.canManage}
//     onChangePosition={async (userId, jobPositionId) => {
//       const res = await setMemberJobPosition(projectId, userId, jobPositionId);
//       if (res.error) return res;                       // component จะแสดง error และย้อนค่าให้เอง
//       setData((prev) => prev && !("error" in prev)
//         ? { ...prev, members: prev.members.map((m) => m.userId === userId ? { ...m, jobPositionId } : m) }
//         : prev);
//     }}
//     onCreatePosition={async (name) => {
//       const res = await createJobPosition(projectId, name);
//       if ("error" in res) return res;
//       setData((prev) => prev && !("error" in prev) && !prev.positions.some((p) => p.id === res.position.id)
//         ? { ...prev, positions: [...prev.positions, res.position].sort((a, b) => a.name.localeCompare(b.name)) }
//         : prev);
//     }}
//   />

import React, { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import SettingsSection from "../../../settingComponent/settingsSection";

export type JobPositionOption = {
  id: string;
  name: string;
};

export type ProjectPersonnel = {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: string; // ProjectRole เช่น "OWNER", "DIRECTOR" (แสดงเป็นป้ายอย่างเดียว ไม่ได้แก้ที่นี่)
  jobPositionId: string | null;
};

type ActionResult = { error?: string } | void;

type Props = {
  members: ProjectPersonnel[];
  positions: JobPositionOption[];
  canEdit?: boolean; // false = ดูอย่างเดียว
  // คืน { error } เพื่อแจ้งว่าล้มเหลว (component จะแสดงข้อความและย้อนค่าให้)
  onChangePosition: (userId: string, jobPositionId: string | null) => Promise<ActionResult> | ActionResult;
  // ไม่ส่ง = ซ่อนฟอร์มสร้างตำแหน่งใหม่
  onCreatePosition?: (name: string) => Promise<ActionResult> | ActionResult;
};

const ROLE_LABEL: Record<string, string> = {
  OWNER: "Owner",
  PRODUCER: "Producer",
  DIRECTOR: "Director",
  DEPARTMENT_LEAD: "Department lead",
  MEMBER: "Member",
};

// ถ้า action คืน { error } ให้ throw เพื่อให้ try/catch ด้านล่างจัดการที่เดียว
const unwrap = (result: unknown) => {
  const message = (result as { error?: string } | undefined)?.error;
  if (message) throw new Error(message);
};

export default function ProjectJobPositions({
  members,
  positions,
  canEdit = true,
  onChangePosition,
  onCreatePosition,
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  // ค่าที่เลือกไว้ชั่วคราวระหว่างรอ server ตอบ จะได้ไม่เห็น select กระตุกกลับค่าเดิม
  const [pendingValue, setPendingValue] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const positionName = (id: string | null) => positions.find((p) => p.id === id)?.name ?? null;

  const handleChange = async (userId: string, value: string) => {
    setError("");
    setBusyId(userId);
    setPendingValue((prev) => ({ ...prev, [userId]: value }));

    try {
      unwrap(await onChangePosition(userId, value === "" ? null : value));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update the job position.");
    } finally {
      // ถึงตรงนี้ parent อัปเดตข้อมูลแล้ว (สำเร็จ) หรือยังเป็นค่าเดิม (ล้มเหลว) จึงเลิกใช้ค่าชั่วคราวได้
      setPendingValue((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      setBusyId(null);
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || !onCreatePosition) return;

    setError("");
    setCreating(true);
    try {
      unwrap(await onCreatePosition(name));
      setNewName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create the job position.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <SettingsSection
      title="Job positions"
      description="What each person does on this project, such as Editor, Colorist or Gaffer."
    >
      {canEdit && onCreatePosition && (
        <div className="flex flex-col sm:flex-row gap-2 mb-5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            maxLength={60}
            placeholder="New position, e.g. Sound designer"
            className="flex-1 bg-[#2c2a27] border border-[#322f2c] text-[#ece8e1] text-sm rounded-md px-3 py-2 placeholder:text-[#9b958c] focus-visible:outline-2 focus-visible:outline-[#e8a33d]"
          />
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating || !newName.trim()}
            className="flex items-center justify-center gap-1.5 bg-[#e8a33d] text-[#201a0d] text-[13px] font-semibold px-4 py-2 rounded-lg hover:brightness-110 transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} strokeWidth={2} />}
            Add position
          </button>
        </div>
      )}

       <div className="flex flex-row w-full gap-2.5 ">
            {positions.map((p) => (
                <div key={p.id} className="bg-[#e8a33d] w-fit p-1 px-2 rounded-md mb-4">
                    {p.name}
                </div>
            ))}
       </div>

      {error && <p className="text-xs text-[#c1584a] mb-3">{error}</p>}

      {positions.length === 0 && (
        <p className="text-[12.5px] text-[#9b958c] mb-4">
          There are no job positions yet.
          {canEdit && onCreatePosition ? " Add one above to start assigning." : ""}
        </p>
      )}

      {members.length === 0 ? (
        <p className="text-[12.5px] text-[#9b958c]">No one is on this project yet.</p>
      ) : (
        <ul className="divide-y divide-[#322f2c] border-t border-b border-[#322f2c]">
          {members.map((member) => {
            const isBusy = busyId === member.userId;
            const value = pendingValue[member.userId] ?? member.jobPositionId ?? "";

            return (
              <li key={member.userId} className="flex items-center gap-3 py-3">
                <div className="w-8 h-8 rounded-full bg-[#171615] border border-[#322f2c] flex items-center justify-center overflow-hidden shrink-0">
                  {member.avatarUrl ? (
                    <img src={member.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[11px] text-[#9b958c] font-semibold">
                      {member.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm text-[#ece8e1] truncate">{member.name}</div>
                  <div className="text-xs text-[#9b958c] truncate">
                    {member.email} · {ROLE_LABEL[member.role] ?? member.role}
                  </div>
                </div>

                {canEdit ? (
                  <div className="flex items-center gap-2">
                    {isBusy && <Loader2 size={13} className="animate-spin text-[#9b958c]" />}
                    <select
                      value={value}
                      onChange={(e) => handleChange(member.userId, e.target.value)}
                      disabled={isBusy}
                      aria-label={`Job position of ${member.name}`}
                      className="bg-[#2c2a27] border border-[#322f2c] text-[#ece8e1] text-xs rounded-md px-2.5 py-1.5 min-w-40 disabled:opacity-50"
                    >
                      <option value="">No position</option>
                      {positions.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="text-xs text-[#9b958c] px-2 py-1">
                    {positionName(member.jobPositionId) ?? "No position"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SettingsSection>
  );
}