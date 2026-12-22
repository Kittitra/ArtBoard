// สคริปต์รันครั้งเดียว: ย้ายตำแหน่งที่ผู้ใช้สร้างเอง (isDefault = false) ไปผูกกับ organization
// รันด้วย:  npx tsx scripts/migrate-job-positions.ts
//
// ลำดับที่ถูกต้อง:
//   1) รัน dedupe-default-job-positions.ts (ถ้ามีตำแหน่งมาตรฐานซ้ำ)
//   2) migrate schema ให้มีคอลัมน์ organizationId (nullable)
//   3) รันสคริปต์นี้
// ปรับ path ของ db ให้ตรงกับโปรเจกต์

import db from "@/lib/db";

async function main() {
  const custom = await db.jobPosition.findMany({
    where: { isDefault: false, organizationId: null },
    select: {
      id: true,
      name: true,
      department: true,
      _count: { select: { members: true } },
      userproject: {
        select: { project: { select: { organizationId: true } } },
      },
    },
  });

  for (const position of custom) {
    // organization ที่ใช้ตำแหน่งนี้อยู่จริง (ดูจากโปรเจกต์ของคนที่ถูกกำหนดตำแหน่งนี้)
    const orgIds = [...new Set(position.userproject.map((u) => u.project.organizationId))];

    if (orgIds.length === 0) {
      if (position._count.members === 0) {
        // ไม่มีใครใช้เลย ลบทิ้ง
        await db.jobPosition.delete({ where: { id: position.id } });
        console.log(`deleted unused "${position.name}"`);
      } else {
        // ถูกใช้ในโปรไฟล์ผู้ใช้เท่านั้น (UserJobPosition) ไม่รู้ว่าเป็นขององค์กรไหน ปล่อยไว้ให้คนตัดสินใจเอง
        console.warn(`skipped "${position.name}": used only in user profiles, no organization to assign`);
      }
      continue;
    }

    // องค์กรแรก: ใช้แถวเดิม
    const [firstOrg, ...otherOrgs] = orgIds;
    await db.jobPosition.update({
      where: { id: position.id },
      data: { organizationId: firstOrg },
    });

    // องค์กรอื่นที่ใช้ชื่อเดียวกัน: สร้างสำเนาให้ แล้วย้ายคนในโปรเจกต์ขององค์กรนั้นไปชี้สำเนา
    for (const orgId of otherOrgs) {
      const copy = await db.jobPosition.create({
        data: {
          name: position.name,
          department: position.department,
          isDefault: false,
          organizationId: orgId,
        },
      });

      await db.userProject.updateMany({
        where: { jobPositionId: position.id, project: { organizationId: orgId } },
        data: { jobPositionId: copy.id },
      });
    }

    console.log(`assigned "${position.name}" to ${orgIds.length} organization(s)`);
  }

  console.log("done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());