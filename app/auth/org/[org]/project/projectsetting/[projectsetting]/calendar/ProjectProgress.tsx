'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export interface ProgressMilestone {
    id: string;
    title: string;
    percent: number;   // ตำแหน่งบนแถบ 0-100
}

interface Props {
    value: number;                              // ความคืบหน้ารวมที่บันทึกไว้ (0-100)
    milestones: ProgressMilestone[];
    canManage?: boolean;                        // false = ดูอย่างเดียว ปรับไม่ได้
    saving?: boolean;
    onCommit: (value: number) => void;          // เรียกเมื่อปล่อยเมาส์/นิ้ว/ปุ่มคีย์บอร์ด
    onSelectMilestone?: (id: string) => void;   // คลิก milestone เพื่อเปิดรายละเอียด
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

const ProjectProgress = ({
    value,
    milestones,
    canManage = true,
    saving,
    onCommit,
    onSelectMilestone,
}: Props) => {
    // draft = ค่าที่กำลังลาก (แสดงทันที) ส่วน value = ค่าที่บันทึกแล้ว
    const [draft, setDraft] = useState(value);
    const trackRef = useRef<HTMLDivElement>(null);
    const dragging = useRef(false);

    useEffect(() => {
        setDraft(value);
    }, [value]);

    // เรียง milestone ตามตำแหน่ง แล้วคำนวณ "ช่วง" ของแต่ละอัน
    // ช่วงของ milestone ตัวที่ i = จากตำแหน่งของตัวก่อนหน้า (หรือ 0) ถึงตำแหน่งของตัวมันเอง
    const phases = useMemo(() => {
        const sorted = [...milestones].sort((a, b) => a.percent - b.percent);
        return sorted.map((m, i) => ({
            ...m,
            index: i + 1,
            from: i === 0 ? 0 : sorted[i - 1].percent,
        }));
    }, [milestones]);

    // milestone ที่กำลังมุ่งไปหา = ตัวแรกที่ตำแหน่งยังอยู่ข้างหน้าความคืบหน้าปัจจุบัน (-1 = ผ่านหมดแล้ว)
    const currentIndex = phases.findIndex((p) => draft < p.percent);

    const valueFromPointer = (e: React.PointerEvent) => {
        const rect = trackRef.current!.getBoundingClientRect();
        return clamp(((e.clientX - rect.left) / rect.width) * 100);
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!canManage) return;
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDraft(valueFromPointer(e));
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragging.current) return;
        setDraft(valueFromPointer(e));
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragging.current) return;
        dragging.current = false;
        const next = valueFromPointer(e);
        setDraft(next);
        if (next !== value) onCommit(next);
    };

    // คีย์บอร์ด: ลูกศร ±1 (Shift ±10), Home/End; บันทึกเมื่อปล่อยปุ่ม
    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!canManage) return;
        const step = e.shiftKey ? 10 : 1;

        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setDraft((d) => clamp(d + step));
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setDraft((d) => clamp(d - step));
        else if (e.key === 'Home') setDraft(0);
        else if (e.key === 'End') setDraft(100);
        else return;

        e.preventDefault();
    };

    const handleKeyUp = () => {
        if (canManage && draft !== value) onCommit(draft);
    };

    return (
        <div className="bg-white rounded-lg p-5 flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
                <h3 className="font-semibold text-gray-700 text-sm">Overall progress</h3>
                <div className="flex items-baseline gap-2">
                    {saving && <span className="text-[11px] text-gray-400">Saving...</span>}
                    <span className="text-2xl font-semibold tabular-nums">{draft}%</span>
                </div>
            </div>

            {/* แถบความคืบหน้า + ตัวเลื่อน + จุด milestone */}
            <div className="px-3">
                <div
                    ref={trackRef}
                    role="slider"
                    aria-label="Overall progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={draft}
                    aria-disabled={!canManage}
                    tabIndex={canManage ? 0 : -1}
                    className={`relative h-8 flex items-center touch-none select-none outline-none ${
                        canManage ? 'cursor-pointer' : 'cursor-default'
                    }`}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onKeyDown={handleKeyDown}
                    onKeyUp={handleKeyUp}
                >
                    {/* ราง */}
                    <div className="absolute inset-x-0 h-3 rounded-full bg-gray-200 overflow-hidden">
                        <div
                            className="h-full bg-green-500"
                            style={{ width: `${draft}%` }}
                        />
                    </div>

                    {/* จุด milestone (คลิกเพื่อเปิดรายละเอียด ไม่ลากตัวเลื่อน) */}
                    {phases.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            title={`${p.title} (${p.percent}%)`}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() => onSelectMilestone?.(p.id)}
                            className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-5 h-5 rounded-full border-2 text-[10px] flex items-center justify-center ${
                                draft >= p.percent
                                    ? 'bg-green-500 border-green-600 text-white'
                                    : 'bg-white border-gray-400 text-gray-600'
                            }`}
                            style={{ left: `${p.percent}%` }}
                        >
                            {p.index}
                        </button>
                    ))}

                    {/* ปุ่มเลื่อน */}
                    <div
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-green-600 shadow pointer-events-none"
                        style={{ left: `${draft}%` }}
                    />
                </div>
            </div>

            {/* สรุปช่วงปัจจุบัน */}
            {phases.length > 0 && (
                <p className="text-sm text-gray-600">
                    {currentIndex >= 0 ? (
                        <>
                            กำลังทำช่วง{' '}
                            <span className="font-medium">
                                {phases[currentIndex].from}–{phases[currentIndex].percent}%
                            </span>{' '}
                            มุ่งสู่ milestone:{' '}
                            <span className="font-medium">{phases[currentIndex].title}</span>
                        </>
                    ) : (
                        'ผ่านทุก milestone บนแถบแล้ว'
                    )}
                </p>
            )}

            {/* รายการช่วงทั้งหมด */}
            {phases.length > 0 ? (
                <ol className="flex flex-col gap-1">
                    {phases.map((p, i) => {
                        const done = draft >= p.percent;
                        const current = i === currentIndex;

                        return (
                            <li key={p.id}>
                                <button
                                    type="button"
                                    onClick={() => onSelectMilestone?.(p.id)}
                                    className={`w-full flex items-center gap-3 rounded-md px-3 py-1.5 text-left text-sm hover:bg-gray-50 ${
                                        current ? 'bg-green-50 ring-1 ring-green-200' : ''
                                    }`}
                                >
                                    <span
                                        className={`w-5 h-5 shrink-0 rounded-full text-[10px] flex items-center justify-center ${
                                            done ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-600'
                                        }`}
                                    >
                                        {p.index}
                                    </span>
                                    <span className="w-16 shrink-0 text-xs text-gray-400 tabular-nums">
                                        {p.from}–{p.percent}%
                                    </span>
                                    <span
                                        className={`flex-1 truncate ${
                                            done ? 'text-gray-400 line-through' : ''
                                        }`}
                                    >
                                        {p.title}
                                    </span>
                                    {current && (
                                        <span className="text-[11px] text-green-700">กำลังทำช่วงนี้</span>
                                    )}
                                    {done && <span className="text-[11px] text-gray-400">ผ่านแล้ว</span>}
                                </button>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <p className="text-xs text-gray-400">
                    ยังไม่มี milestone บนแถบนี้ ตั้งตำแหน่ง (%) ในฟอร์ม milestone เพื่อให้แสดงที่นี่
                </p>
            )}
        </div>
    );
};

export default ProjectProgress;