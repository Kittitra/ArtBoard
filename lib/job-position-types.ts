// วางที่ lib/job-position-types.ts
// ชนิดข้อมูลที่ใช้ร่วมกันระหว่าง server action (action/jobPosition.ts) กับ component
// กำหนดไว้ที่เดียวแบบชัดเจน แทนการให้ TypeScript เดาจากผลลัพธ์ของ action (ซึ่งทำให้ชนิดไม่ตรงกันได้)

export type JobPositionOption = {
  id: string;
  name: string;
  department: string | null; // กลุ่มของตำแหน่งมาตรฐาน เช่น "3D & animation" (ตำแหน่งที่สร้างเองเป็น null)
  isDefault: boolean;        // true = ตำแหน่งมาตรฐานของระบบ, false = สร้างเอง
  organizationId: string | null
};

export type ProjectPersonnel = {
  userId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: string; // ProjectRole เช่น "OWNER", "DIRECTOR" (แสดงเป็นป้ายอย่างเดียว ไม่ได้แก้ที่นี่)
  jobPositionId: string | null;
};

// ข้อมูลทั้งหมดที่หน้า settings ของโปรเจกต์ใช้
export type PersonnelData = {
  canManage: boolean;
  members: ProjectPersonnel[];
  positions: JobPositionOption[];
};