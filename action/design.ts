"use server";

import * as z from "zod"
import { DesignCategorySchema, DesignSubCategorySchema, DesignVersionSchema } from "@/schemas";
import db from "@/lib/db";
import { auth } from "@/auth";

export const createDesignCategory = async (values: z.infer<typeof DesignCategorySchema>) => {
  const validateFields = DesignCategorySchema.safeParse(values);
  if (!validateFields.success) return { error: "invalid field!" };

  const { name, userId, projectId } = validateFields.data;

  // เช็คซ้ำภายใน project เดียวกัน (ผ่าน asset เพราะ DesignCategory ไม่มี projectId)
  const existingCategory = await db.designCategory.findFirst({
    where: { name, asset: { projectId } },
  });
  if (existingCategory) return { error: "Design category already exists!" };

  const asset = await db.asset.create({
    data: {
      projectId,
      createdById: userId,
      type: "DESIGN",
      title: name,
      designCategory: { create: { name } }, // ผูก assetId ให้อัตโนมัติ
      
    },
    include: { designCategory: true },
  });

  return {
    success: "Create Design Category Success",
    designCategory: asset.designCategory,
  };
};

export const createDesignSubClass = async (values: z.infer<typeof DesignSubCategorySchema>) => {
    const validateFields = DesignSubCategorySchema.safeParse(values);

    if (!validateFields.success) {
        return {error: "Invalid field!"};
    }

    const { name, userId, categoryId } = validateFields.data;

    const existingDesign = await db.designSubClass.findFirst({
        where: {
            name,
            categoryId
        }
    });

    if (existingDesign) {
        return {error: "Design already exists!"};
    }

    const newDesign = await db.designSubClass.create({
        data: {
            name,
            categoryId,
        }
    });

    return {success: "Create Design Success", designCategoriesSubClass: { ...newDesign, versions: [] }};
};

export const createDesignVersion = async (value: z.infer<typeof DesignVersionSchema>) => {
    const validateFields = DesignVersionSchema.safeParse(value);

    if (!validateFields.success) {
        return {error: "Invalid field!"};
    }

    const { name, subCategoryId } = validateFields.data;

    const existingVersion = await db.designSubClassVersion.findFirst({
        where: {
            name,
            DesignSubClassId: subCategoryId
        }
    });

    if (existingVersion) {
        return {error: "Version already exists!"};
    }

    const newVersion = await db.designSubClassVersion.create({
        data: {
            name,
            DesignSubClassId: subCategoryId,
        }
    });

    return {success: "Create Version Success", designVersion: {...newVersion, createdAt: new Date().toISOString()}};
};

// ผู้ใช้ที่ login อยู่แก้ version นี้ได้ไหม (กติกาเดียวกับ action/comment.ts)
const canEditVersion = async (versionId: string) => {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return false;

    const version = await db.designSubClassVersion.findUnique({
        where: { id: versionId },
        select: {
            DesignSubClass: {
                select: {
                    category: {
                        select: {
                            asset: {
                                select: { projectId: true, project: { select: { organizationId: true } } },
                            },
                        },
                    },
                },
            },
        },
    });
    const asset = version?.DesignSubClass?.category?.asset;
    if (!asset) return false;

    const [projectMember, orgMember] = await Promise.all([
        db.userProject.findUnique({
            where: { userId_projectId: { userId, projectId: asset.projectId } },
            select: { userId: true },
        }),
        db.membership.findUnique({
            where: { userId_organizationId: { userId, organizationId: asset.project.organizationId } },
            select: { role: true },
        }),
    ]);

    return projectMember !== null || orgMember?.role === "OWNER" || orgMember?.role === "ADMIN";
};

// retry: true = ปัญหาชั่วคราว ให้หน้าจอลองบันทึกใหม่ได้
export const updateDesignVersionContent = async (
    versionId: string,
    content: any
): Promise<{ success?: string; error?: string; retry?: boolean }> => {
    if (!versionId || !content || typeof content !== "object" || Array.isArray(content)) {
        return { error: "Version ID and content are required!" };
    }

    try {
        if (!(await canEditVersion(versionId))) {
            return { error: "You don't have permission to edit this design." };
        }

        await db.designSubClassVersion.update({
            where: { id: versionId },
            data: { content },
        });
    } catch (error) {
        console.error("updateDesignVersionContent error:", error);
        return { error: "Failed to update version content!", retry: true };
    }

    return {success: "Version content updated successfully!"};
}