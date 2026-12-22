// วางที่ lib/default-job-positions.ts
//
// ตำแหน่งงานมาตรฐานของงานผลิตภาพยนตร์/แอนิเมชัน ที่ให้เลือกได้ทันทีโดยไม่ต้องสร้างเอง
// แก้รายการได้ที่นี่ที่เดียว: เพิ่มตำแหน่งใหม่แล้วจะถูกเติมลงฐานข้อมูลให้เอง (ดู ensureDefaultJobPositions)
// ลำดับของกลุ่มในรายการนี้ = ลำดับที่แสดงใน dropdown

export const DEFAULT_JOB_POSITIONS: { department: string; names: string[] }[] = [
  {
    department: "Direction & production",
    names: ["Director", "Assistant Director", "Producer", "Production Manager"],
  },
  {
    department: "Writing",
    names: ["Screenwriter", "Story Editor"],
  },
  {
    department: "Art & design",
    names: [
      "Concept Artist",
      "Character Designer",
      "Storyboard Artist",
      "2D Artist",
      "Illustrator",
      "Graphic Designer",
      "Production Designer",
    ],
  },
  {
    department: "3D & animation",
    names: [
      "3D Modeler",
      "Texture Artist",
      "Rigging Artist",
      "3D Animator",
      "2D Animator",
      "Motion Graphics Artist",
      "Lighting Artist",
      "VFX Artist",
      "Compositor",
    ],
  },
  {
    department: "Camera & footage",
    names: ["Director of Photography", "Camera Operator", "Gaffer"],
  },
  {
    department: "Editing & post",
    names: ["Video Editor", "Colorist"],
  },
  {
    department: "Sound",
    names: ["Sound Designer", "Sound Editor", "Foley Artist", "Composer", "Audio Mixer"],
  },
];

