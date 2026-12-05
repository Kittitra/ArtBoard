"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getOwnedProjectsForMember,
  removeMember,
  transferProjectOwnership,
} from "@/action/organization";

export type RemovableMember = {
  membershipId: string;
  userId: string;
  name: string;
};

export type OrgMemberChoice = {
  userId: string;
  name: string;
  email: string;
};

type OwnedProject = { id: string; name: string };

type Props = {
  member: RemovableMember | null;       // null = ปิด dialog
  orgMembers: OrgMemberChoice[];        // สมาชิกทั้งหมดของ organization (ใช้เป็นตัวเลือกผู้รับโอน)
  onClose: () => void;
  onRemoved?: () => void;               // เรียกหลังลบสำเร็จ เช่น router.refresh()
};

const selectClass =
  "flex-1 min-w-0 bg-[#2c2a27] border border-[#322f2c] text-[#ece8e1] text-xs rounded-md px-2.5 py-1.5 focus-visible:outline-2 focus-visible:outline-[#e8a33d] w-full";

export default function RemoveMemberDialog({ member, orgMembers, onClose, onRemoved }: Props) {
  // null = กำลังโหลด, [] = ไม่มีโปรเจกต์ที่ต้องโอนแล้ว
  const [owned, setOwned] = useState<OwnedProject[] | null>(null);
  const [transferTo, setTransferTo] = useState<Record<string, string>>({});
  const [busyProject, setBusyProject] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");

  // ผู้รับโอนเลือกได้ทุกคนใน organization ยกเว้นคนที่กำลังจะถูกลบ
  const candidates = useMemo(
    () => orgMembers.filter((m) => m.userId !== member?.userId),
    [orgMembers, member?.userId],
  );

  // เปิด dialog ให้สมาชิกคนไหน -> ดึงรายการโปรเจกต์ที่เขาเป็นเจ้าของ
  useEffect(() => {
    setOwned(null);
    setTransferTo({});
    setError("");
    if (!member) return;

    let cancelled = false;
    getOwnedProjectsForMember(member.membershipId).then((res) => {
      if (cancelled) return;
      if ("error" in res) setError(res.error);
      else setOwned(res.projects);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member?.membershipId]);

  const handleTransfer = async (projectId: string) => {
    const toUserId = transferTo[projectId];
    if (!member || !toUserId) return;

    setBusyProject(projectId);
    setError("");
    const res = await transferProjectOwnership(projectId, member.userId, toUserId);
    setBusyProject(null);

    if ("error" in res) {
      setError(res.error);
      return;
    }
    // โอนสำเร็จ: เอาโปรเจกต์นี้ออกจากรายการที่ต้องโอน
    setOwned((prev) => (prev ? prev.filter((p) => p.id !== projectId) : prev));
  };

  const handleRemove = async () => {
    if (!member) return;

    setRemoving(true);
    setError("");
    const res = await removeMember(member.membershipId);
    setRemoving(false);

    if ("error" in res) {
      setError(res.error);
      // server ตรวจซ้ำแล้วพบว่ายังเป็นเจ้าของอยู่ (เช่นมีคนอื่นเพิ่งโอนให้) -> แสดงรายการล่าสุด
      if (res.ownedProjects) setOwned(res.ownedProjects);
      return;
    }

    onRemoved?.();
    onClose();
  };

  const loading = member !== null && owned === null && !error;
  const mustTransfer = owned !== null && owned.length > 0;
  const canRemove = owned !== null && owned.length === 0 && !removing;

  return (
    <Dialog open={member !== null} onOpenChange={(open) => !open && !removing && onClose()}>
      <DialogContent className="bg-[#201e1c] border-[#322f2c] text-[#ece8e1] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Remove {member?.name} from the organization?</DialogTitle>
          <DialogDescription className="text-[#9b958c]">
            They will lose access to the organization and every project in it, and will be removed
            from those projects. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-[#9b958c] py-2">
            <Loader2 size={14} className="animate-spin" /> Checking projects…
          </div>
        )}

        {mustTransfer && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-[#e8a33d]">
              {member?.name} owns {owned!.length} project{owned!.length > 1 ? "s" : ""}. Transfer
              ownership to someone else before removing them.
            </p>

            {candidates.length === 0 ? (
              <p className="text-xs text-[#9b958c]">
                There is nobody else in this organization to transfer to. Invite someone first.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-[#322f2c] border-y border-[#322f2c]">
                {owned!.map((project) => (
                  <li key={project.id} className="flex flex-col sm:flex-row sm:items-center gap-2 py-2.5">
                    <span className="text-sm truncate sm:w-40 shrink-0">{project.name}</span>

                    <select
                      value={transferTo[project.id] ?? ""}
                      onChange={(e) =>
                        setTransferTo((prev) => ({ ...prev, [project.id]: e.target.value }))
                      }
                      disabled={busyProject === project.id}
                      className={selectClass}
                    >
                      <option value="">Transfer to…</option>
                      {candidates.map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.name} — {c.email}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleTransfer(project.id)}
                      disabled={!transferTo[project.id] || busyProject === project.id}
                      className="flex items-center justify-center gap-1.5 bg-[#e8a33d] text-[#201a0d] text-xs font-semibold px-3 py-1.5 rounded-md hover:brightness-110 transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {busyProject === project.id && <Loader2 size={12} className="animate-spin" />}
                      Transfer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {owned !== null && owned.length === 0 && (
          <p className="text-xs text-[#9b958c]">
            {member?.name} doesn&apos;t own any projects, so they can be removed now.
          </p>
        )}

        {error && <p className="text-xs text-[#c1584a]">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={removing}
            className="text-sm px-4 py-2 rounded-lg border border-[#322f2c] text-[#ece8e1] hover:bg-[#2c2a27] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRemove}
            disabled={!canRemove}
            className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-lg bg-[#c1584a] text-white hover:brightness-110 transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {removing && <Loader2 size={14} className="animate-spin" />}
            Remove member
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}