
import React, { useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import SettingsSection from "../../../settingComponent/settingsSection";

import { DEFAULT_JOB_POSITIONS } from "@/lib/defaultJobPositions";
import type { JobPositionOption, ProjectPersonnel } from "@/lib/job-position-types";

// ส่งต่อชนิดเดิมออกไป เพื่อให้ไฟล์อื่นที่ import จาก component นี้ยังใช้ได้
export type { JobPositionOption, ProjectPersonnel, PersonnelData } from "@/lib/job-position-types";

type ActionResult = { error?: string } | void;

type Props = {
  members: ProjectPersonnel[];
  positions: JobPositionOption[];
  canEdit?: boolean; // false = ดูอย่างเดียว
  // คืน { error } เพื่อแจ้งว่าล้มเหลว (component จะแสดงข้อความและย้อนค่าให้)
  onChangePosition: (userId: string, jobPositionId: string | null) => Promise<ActionResult> | ActionResult;
  // ไม่ส่ง = ซ่อนฟอร์มสร้างตำแหน่งใหม่
  onCreatePosition?: (name: string, department: string | null) => Promise<ActionResult> | ActionResult;
  orgId: string;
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
  orgId
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  // ค่าที่เลือกไว้ชั่วคราวระหว่างรอ server ตอบ จะได้ไม่เห็น select กระตุกกลับค่าเดิม
  const [pendingValue, setPendingValue] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newDepartment, setNewDepartment] = useState(""); // "" = ไม่ระบุกลุ่ม
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // จัดกลุ่มตำแหน่งสำหรับ dropdown: ตำแหน่งมาตรฐานแยกตามกลุ่ม ส่วนที่สร้างเองรวมไว้ที่ "Custom"
  // ลำดับกลุ่มเรียงตามลำดับที่ข้อมูลเข้ามา (server เรียงให้แล้ว)
  const groupedPositions = useMemo(() => {
    const groups = new Map<string, JobPositionOption[]>();
    for (const p of positions) {
      const label = p.department ?? "Custom";
      groups.set(label, [...(groups.get(label) ?? []), p]);
    }
    return Array.from(groups, ([label, items]) => ({ label, items }));
  }, [positions]);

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
      unwrap(await onCreatePosition(name, newDepartment || null));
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
          <select
            value={newDepartment}
            onChange={(e) => setNewDepartment(e.target.value)}
            aria-label="Group of the new position"
            className="bg-[#2c2a27] border border-[#322f2c] text-[#ece8e1] text-sm rounded-md px-3 py-2"
          >
            <option value="">No group</option>
            {DEFAULT_JOB_POSITIONS.map((g) => (
              <option key={g.department} value={g.department}>
                {g.department}
              </option>
            ))}
          </select>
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
                      {groupedPositions.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.items.map((p) => {
                            if(p.organizationId != null && p.organizationId == orgId || p.isDefault === true){
                              return(
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              )
                            }
                          })}
                        </optgroup>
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