// โครงสร้างข้อมูลบน canvas + ฟังก์ชัน copy/paste (ไม่ผูกกับ React)

// element ทุกชนิดที่มี x, y, width, height
export const ITEM_KEYS = [
    "notes", "links", "board", "headerTexts", "colorCards", "documents",
    "sketches", "videos", "comments", "audios", "groups", "draws", "images",
] as const;

export const CONTENT_KEYS = [...ITEM_KEYS, "arrows"] as const;

export type ContentKey = (typeof CONTENT_KEYS)[number];
export type CanvasContent = Record<ContentKey, any[]>;

export const CLIPBOARD_TYPE = "application/x-artboard-elements";

const EDIT_FLAGS = ["isEditing", "isEditingTitle", "isEditingCaption"];

const mapKeys = (fn: (key: ContentKey) => any[]): CanvasContent =>
    Object.fromEntries(CONTENT_KEYS.map((key) => [key, fn(key)])) as CanvasContent;

// อ่าน content จาก DB/clipboard ให้ครบทุก key เสมอ
export const toContent = (raw: any): CanvasContent =>
    mapKeys((key) => (Array.isArray(raw?.[key]) ? raw[key] : []));

// ปิดโหมดแก้ไขทุกชิ้น ใช้ก่อนบันทึกหรือเก็บประวัติ
export const stripEditing = (content: CanvasContent): CanvasContent =>
    mapKeys((key) =>
        content[key].map((item) => {
            const active = EDIT_FLAGS.filter((flag) => item[flag]);
            return active.length === 0
                ? item
                : { ...item, ...Object.fromEntries(active.map((flag) => [flag, false])) };
        })
    );

// ใช้เทียบว่าเนื้อหาเปลี่ยนจริงไหม (ไม่สนลำดับและโหมดแก้ไข เพราะการคลิกเลือกก็ทำให้สองอย่างนี้เปลี่ยน)
export const contentKey = (content: CanvasContent): string =>
    JSON.stringify(
        mapKeys((key) => [...content[key]].sort((a, b) => (a.id < b.id ? -1 : 1))),
        (key, value) => (EDIT_FLAGS.includes(key) ? undefined : value)
    );

export interface ClipboardPayload {
    v: 1;
    items: CanvasContent;   // ชิ้นที่เลือก
    nested: CanvasContent;  // ของที่อยู่ข้างใน board ที่เลือก (ทุกชั้น)
}

export const collectForCopy = ({
    current, full, ids,
}: {
    current: CanvasContent;  // element ใน board ที่เปิดอยู่
    full: CanvasContent;     // element ทั้ง version
    ids: Set<string>;
}): ClipboardPayload => {
    const items = mapKeys((key) => current[key].filter((item) => ids.has(item.id)));

    // ลูกศรที่ปลายทั้งสองข้างถูกเลือก ให้ติดไปด้วย
    items.arrows = current.arrows.filter(
        (arrow) => ids.has(arrow.id) || (ids.has(arrow.fromId) && ids.has(arrow.toId))
    );

    // ไล่เก็บของใน board ที่เลือก ลงไปทุกชั้น
    const visited = new Set<string>(items.board.map((b) => b.id));
    const nested = toContent(null);
    let frontier = new Set(visited);
    while (frontier.size > 0) {
        const next = new Set<string>();
        for (const key of CONTENT_KEYS) {
            for (const item of full[key]) {
                if (!frontier.has(item.parentBoardId)) continue;
                if (key === "board") {
                    if (visited.has(item.id)) continue;
                    visited.add(item.id);
                    next.add(item.id);
                }
                nested[key].push(item);
            }
        }
        frontier = next;
    }

    return { v: 1, items: stripEditing(items), nested: stripEditing(nested) };
};

export const parseClipboard = (text: string): ClipboardPayload | null => {
    try {
        const data = JSON.parse(text);
        if (data?.v !== 1) return null;
        return { v: 1, items: toContent(data.items), nested: toContent(data.nested) };
    } catch {
        return null;
    }
};

// จุดกึ่งกลางของทุกชิ้นที่ copy มา
export const getCenter = (items: CanvasContent) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const key of ITEM_KEYS) {
        for (const i of items[key]) {
            xs.push(i.x, i.x + i.width);
            ys.push(i.y, i.y + i.height);
        }
    }
    if (xs.length === 0) {
        for (const a of items.arrows) {
            xs.push(a.fromX, a.toX);
            ys.push(a.fromY, a.toY);
        }
    }
    if (xs.length === 0) return { x: 0, y: 0 };
    return {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
};

// สร้างสำเนาที่มี id ใหม่ทั้งหมด วางใน board ปลายทาง โดยเลื่อนไป dx, dy
export const cloneForPaste = (
    payload: ClipboardPayload,
    { dx, dy, parentBoardId }: { dx: number; dy: number; parentBoardId?: string }
) => {
    const newIds = new Map<string, string>();
    for (const key of CONTENT_KEYS) {
        for (const item of [...payload.items[key], ...payload.nested[key]]) {
            newIds.set(item.id, crypto.randomUUID());
        }
    }

    const clone = (item: any, parent: string | undefined, moveX: number, moveY: number) => {
        const copy = { ...item, id: newIds.get(item.id)!, parentBoardId: parent };
        if ("fromX" in item) {
            copy.fromId = newIds.get(item.fromId) ?? null; // ปลายที่ไม่ได้ copy มาด้วย ให้หลุดจากกัน
            copy.toId = newIds.get(item.toId) ?? null;
            copy.unconnected = !copy.fromId || !copy.toId;
            copy.fromX += moveX;
            copy.toX += moveX;
            copy.fromY += moveY;
            copy.toY += moveY;
        } else {
            copy.x += moveX;
            copy.y += moveY;
        }
        return copy;
    };

    const items = mapKeys((key) => payload.items[key].map((i) => clone(i, parentBoardId, dx, dy)));
    const nested = mapKeys((key) =>
        payload.nested[key].map((i) => clone(i, newIds.get(i.parentBoardId), 0, 0))
    );

    return { items, nested, ids: CONTENT_KEYS.flatMap((key) => items[key].map((i) => i.id as string)) };
};
