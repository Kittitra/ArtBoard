// hooks/useHistory.ts
import { useState, useCallback, useRef } from "react";

const MAX_HISTORY = 100;

export function useHistory<T>(initialState: T) {
    const historyRef = useRef<T[]>([initialState]);
    const indexRef = useRef(0);
    const [, forceRender] = useState(0);

    const canUndo = indexRef.current > 0;
    const canRedo = indexRef.current < historyRef.current.length - 1;

    const current = useCallback(() => historyRef.current[indexRef.current], []);

    const push = useCallback((newState: T) => {
        historyRef.current = [
            ...historyRef.current.slice(0, indexRef.current + 1),
            newState,
        ].slice(-MAX_HISTORY);
        indexRef.current = historyRef.current.length - 1;
        forceRender((n) => n + 1);
    }, []);

    // คืน state ที่ย้อนไปถึง หรือ null ถ้าย้อนไม่ได้แล้ว
    const undo = useCallback((): T | null => {
        if (indexRef.current <= 0) return null;
        indexRef.current -= 1;
        forceRender((n) => n + 1);
        return historyRef.current[indexRef.current];
    }, []);

    const redo = useCallback((): T | null => {
        if (indexRef.current >= historyRef.current.length - 1) return null;
        indexRef.current += 1;
        forceRender((n) => n + 1);
        return historyRef.current[indexRef.current];
    }, []);

    return { current, push, undo, redo, canUndo, canRedo };
}
