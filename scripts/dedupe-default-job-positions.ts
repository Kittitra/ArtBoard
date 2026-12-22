// สคริปต์รันครั้งเดียว: รวมตำแหน่งมาตรฐานที่ถูกสร้างซ้ำ (ชื่อเดียวกันหลายแถว) ให้เหลือแถวเดียว
// รันด้วย:  npx tsx scripts/dedupe-default-job-positions.ts
// (ต้องรัน "ก่อน" migration ที่เพิ่ม unique/partial unique index ไม่งั้น migration จะไม่ผ่านเพราะข้อมูลซ้ำ)
// ปรับ path ของ db ให้ตรงกับโปรเจกต์ (ถ้า tsx ไม่รู้จัก alias "@/" ให้ใช้ relative path)

import db from "@/lib/db";

async function main() {
  const defaults = await db.jobPosition.findMany({
    where: { isDefault: true },
    select: {
      id: true,
      name: true,
      _count: { select: { userproject: true, members: true } },
    },
    orderBy: { id: "asc" },
  });

  // จัดกลุ่มตามชื่อ
  const byName = new Map<string, typeof defaults>();
  for (const p of defaults) {
    byName.set(p.name, [...(byName.get(p.name) ?? []), p]);
  }

  let removed = 0;

  for (const [name, group] of byName) {
    if (group.length < 2) continue;

    // เก็บตัวที่ถูกใช้งานมากที่สุดไว้ (เท่ากันเอาตัวที่ id น้อยสุด) ที่เหลือรวมเข้าตัวนี้
    const [keeper, ...duplicates] = [...group].sort(
      (a, b) =>
        b._count.userproject + b._count.members - (a._count.userproject + a._count.members) ||
        a.id.localeCompare(b.id),
    );

    await db.$transaction(async (tx) => {
      for (const dup of duplicates) {
        // คนในโปรเจกต์ที่ใช้ตำแหน่งซ้ำ -> ย้ายไปชี้ตัวที่เก็บไว้
        await tx.userProject.updateMany({
          where: { jobPositionId: dup.id },
          data: { jobPositionId: keeper.id },
        });

        // โปรไฟล์ผู้ใช้ (primary key คือคู่ user+ตำแหน่ง) ย้ายทีละแถว กันชนกับแถวที่มีอยู่แล้ว
        const profiles = await tx.userJobPosition.findMany({ where: { jobPositionId: dup.id } });
        for (const row of profiles) {
          await tx.userJobPosition.upsert({
            where: { userId_jobPositionId: { userId: row.userId, jobPositionId: keeper.id } },
            create: { userId: row.userId, jobPositionId: keeper.id },
            update: {},
          });
        }
        await tx.userJobPosition.deleteMany({ where: { jobPositionId: dup.id } });

        await tx.jobPosition.delete({ where: { id: dup.id } });
        removed++;
      }
    });

    console.log(`merged "${name}": kept ${keeper.id}, removed ${duplicates.length}`);
  }

  console.log(`done. removed ${removed} duplicate row(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());