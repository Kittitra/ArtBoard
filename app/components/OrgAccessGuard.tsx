"use client";

// วางที่ app/components/OrgAccessGuard.tsx

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { checkOrgAccess } from "@/action/organization";

const CHECK_INTERVAL_MS = 30_000; // ตรวจทุก 30 วินาที (เฉพาะตอนแท็บเปิดอยู่)

type Props = {
  organizationId: string;
  redirectTo?: string; // หน้าหลักที่จะพาไป ปรับให้ตรงกับของคุณ
};

// ไม่แสดงอะไรบนหน้าจอ ทำหน้าที่เดียวคือคอยเช็กว่าผู้ใช้ยังเป็นสมาชิกอยู่ไหม
// ถ้าถูกนำออกขณะเปิดหน้านี้ค้างไว้ จะถูกพาออกไปเองโดยไม่ต้องรอรีเฟรช
export default function OrgAccessGuard({
  organizationId,
  redirectTo = "/auth/organizations",
}: Props) {
  const router = useRouter();

  useEffect(() => {
    let done = false;

    const check = async () => {
      if (done) return;
      try {
        const hasAccess = await checkOrgAccess(organizationId);
        if (!hasAccess && !done) {
          done = true;
          router.replace(redirectTo); // replace: กดย้อนกลับแล้วไม่วนกลับมาหน้าเดิม
          router.refresh();           // ล้างข้อมูลฝั่ง server ที่ cache ไว้
        }
      } catch {
        // เน็ตหลุดชั่วคราว ไม่ถือว่าเสียสิทธิ์ รอรอบถัดไป
      }
    };

    const checkIfVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    const timer = setInterval(checkIfVisible, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", checkIfVisible); // กลับมาที่แท็บ
    window.addEventListener("focus", check);                        // คลิกกลับมาที่หน้าต่าง

    return () => {
      done = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkIfVisible);
      window.removeEventListener("focus", check);
    };
  }, [organizationId, redirectTo, router]);

  return null;
}