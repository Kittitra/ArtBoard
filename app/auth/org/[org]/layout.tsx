// วางที่ app/auth/org/[org]/layout.tsx
// ถ้ามี layout.tsx ที่นี่อยู่แล้ว ให้เอาส่วนเช็กสมาชิกกับ <OrgAccessGuard /> ไปใส่ในไฟล์เดิมแทน

import { redirect } from "next/navigation";
import { auth } from "@/auth"; // ปรับให้ตรงกับระบบ auth ของคุณ
import db from "@/lib/db";
import OrgAccessGuard from "@/app/components/OrgAccessGuard";

const ORGANIZATIONS_PATH = "/"; // หน้าหลักที่จะพาไป

export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ org: string }>; // Next 14 ใช้ { params: { org: string } } แทน
}) {
  const { org } = await params;

//   console.log(params)

  // ชื่อ key ต้องตรงกับชื่อโฟลเดอร์: [org] -> org, [orgId] -> orgId
  // ถ้าไม่ตรง org จะเป็น undefined แล้ว Prisma ฟ้องว่า "Argument organizationId is missing"
  // จึงให้ error ที่บอกสาเหตุชัดๆ แทน
  if (!org) {
    throw new Error(
      'Route param "org" is undefined: rename the destructured key to match this layout\'s folder name',
    );
  }

  const session = await auth();
  const userId = session?.user?.id;

  const membership = userId
    ? await db.membership.findUnique({
        where: { userId_organizationId: { userId, organizationId: org } },
        select: { id: true },
      })
    : null;

  // ไม่ใช่สมาชิก (ถูกนำออกแล้ว, พิมพ์ URL เอง, organization ถูกลบ) -> ไปหน้าหลัก
  if (!membership) redirect(ORGANIZATIONS_PATH);

  return (
    <>
      {/* คอยเช็กต่อเนื่องระหว่างที่เปิดหน้าค้างไว้ */}
      <OrgAccessGuard organizationId={org} redirectTo={ORGANIZATIONS_PATH} />
      {children}
    </>
  );
}