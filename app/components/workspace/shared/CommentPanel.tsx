"use client";

// คอมเมนต์ + แนบรูป ใช้ร่วมกันระหว่าง FootageViewer และ EditedViewer
// พฤติกรรมเดียวกับส่วนคอมเมนต์ใน AnimationViewer

import { useState, useRef, useEffect, useMemo, type ClipboardEvent } from "react";
import { Paperclip, X } from "lucide-react";
import { addComment, getComments, type CommentItem } from "@/action/comment";
import { uploadCommentImages } from "@/lib/upload-image-comment";

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB ต่อรูป (ตรวจที่หน้าจอ)
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

interface Props {
  assetId: string | null | undefined; // null = แถวเก่าที่ยังไม่มี Asset จะคอมเมนต์ไม่ได้
  versionId: string | null; // version ที่กำลังดูอยู่
}

const CommentPanel = ({ assetId, versionId }: Props) => {
  const [commentText, setCommentText] = useState("");
  const [images, setImages] = useState<File[]>([]); // รูปที่เลือกไว้ รอส่งพร้อมคอมเมนต์
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [commentList, setCommentList] = useState<CommentItem[]>([]);
  const [commentError, setCommentError] = useState("");
  const [sending, setSending] = useState(false);

  // URL ชั่วคราวสำหรับพรีวิวรูปก่อนส่ง และคืนหน่วยความจำเมื่อรูปเปลี่ยน/ปิดหน้า
  const previews = useMemo(() => images.map((f) => URL.createObjectURL(f)), [images]);
  useEffect(() => {
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [previews]);

  // แสดงคอมเมนต์ของ version ที่กำลังดู + คอมเมนต์ทั่วไปของงาน (versionId เป็น null)
  const visibleComments = commentList.filter(
    (c) => c.versionId === null || c.versionId === versionId,
  );

  // โหลดคอมเมนต์ของ asset นี้ตอนเปิดหน้า (โหลดครั้งเดียวทุก version แล้วกรองบนหน้าจอ)
  useEffect(() => {
    if (!assetId) {
      setCommentList([]);
      return;
    }

    let cancelled = false;
    getComments(assetId).then((res) => {
      if (cancelled) return;
      if ("error" in res) {
        setCommentError(res.error);
      } else {
        setCommentError("");
        setCommentList(res.comments);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [assetId]);

  // เพิ่มรูปที่เลือก/วางเข้ามา: กรองชนิดและขนาด และจำกัดจำนวนรวม
  const addImages = (incoming: File[]) => {
    if (incoming.length === 0) return;

    let message = "";
    const accepted: File[] = [];

    for (const file of incoming) {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        message = "Only JPG, PNG, WebP or GIF images are supported.";
      } else if (file.size > MAX_IMAGE_BYTES) {
        message = "Each image must be 5 MB or smaller.";
      } else {
        accepted.push(file);
      }
    }

    const room = MAX_IMAGES - images.length;
    if (accepted.length > room) message = `You can attach up to ${MAX_IMAGES} images.`;

    setImages([...images, ...accepted.slice(0, room)]);
    setCommentError(message);
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
    if (files.length > 0) {
      e.preventDefault();
      addImages(files);
    }
  };

  const handleSend = async () => {
    if (sending || !assetId) return;
    if (!commentText.trim() && images.length === 0) return;

    setSending(true);
    setCommentError("");
    try {
      // 1) อัปโหลดรูปขึ้น storage  2) บันทึกคอมเมนต์พร้อมที่อยู่รูป
      const attachments = await uploadCommentImages(assetId, images);

      const res = await addComment({
        assetId,
        versionId, // version ที่กำลังดูอยู่
        body: commentText,
        attachments,
      });

      if ("error" in res) {
        setCommentError(res.error);
        return;
      }

      setCommentList((prev) => [res.comment, ...prev]);
      setCommentText("");
      setImages([]);
    } catch (e) {
      setCommentError(e instanceof Error ? e.message : "Failed to post the comment.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Comment Input */}
      <div className="flex flex-col gap-2 p-4 border-b border-[#3a3a3a]">
        <input
          type="text"
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
          onPaste={handlePaste}
          placeholder={assetId ? "Comment (paste an image to attach)" : "Comments are unavailable for this item"}
          disabled={!assetId}
          maxLength={2000}
          className="w-full bg-white text-black text-sm px-3 py-2 rounded-md outline-none disabled:opacity-60"
        />
        {commentError && <span className="text-red-400 text-xs">{commentError}</span>}

        {/* พรีวิวรูปที่เลือกไว้ กด × เพื่อเอาออก */}
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((file, i) => (
              <div key={`${file.name}-${i}`} className="relative w-14 h-14">
                <img
                  src={previews[i]}
                  alt={file.name}
                  className="w-full h-full object-cover rounded-md"
                />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                  disabled={sending}
                  aria-label={`Remove ${file.name}`}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black text-white flex items-center justify-center disabled:opacity-50"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={!assetId || sending || images.length >= MAX_IMAGES}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Paperclip size={13} />
            <span>
              Attach image ({images.length}/{MAX_IMAGES})
            </span>
          </button>
          <button
            onClick={handleSend}
            disabled={sending || !assetId || (!commentText.trim() && images.length === 0)}
            className="text-sm text-white bg-[#555] hover:bg-[#666] px-3 py-1 rounded-md disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          multiple
          className="hidden"
          onChange={(e) => {
            addImages(Array.from(e.target.files ?? []));
            e.target.value = ""; // เลือกไฟล์เดิมซ้ำได้อีกครั้ง
          }}
        />
      </div>

      {/* Comments List */}
      <div className="flex flex-col gap-3 p-4 overflow-auto flex-1">
        {visibleComments.length === 0 && (
          <p className="text-xs text-gray-500 text-center mt-4">No comments yet</p>
        )}
        {visibleComments.map((c) => (
          <div key={c.id} className="flex flex-col gap-1 bg-[#333] rounded-lg p-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-[#555] flex items-center justify-center text-xs font-semibold overflow-hidden text-white">
                {c.avatar ? (
                  <img src={c.avatar} alt={c.author} className="w-full h-full object-cover" />
                ) : (
                  c.author[0]?.toUpperCase()
                )}
              </div>
              <span className="text-sm font-medium text-white">{c.author}</span>
              <span className="text-[11px] text-gray-500 ml-auto">
                {new Date(c.createdAt).toLocaleString()}
              </span>
            </div>
            {c.text && (
              <p className="text-sm text-gray-300 ml-8 whitespace-pre-wrap break-words">{c.text}</p>
            )}
            {c.attachments.length > 0 && (
              <div className="ml-8 mt-1 grid grid-cols-2 gap-1.5">
                {c.attachments.map((a) => (
                  <a key={a.id} href={a.url} target="_blank" rel="noreferrer">
                    <img
                      src={a.url}
                      alt="attachment"
                      loading="lazy"
                      className="w-full h-24 object-cover rounded-md"
                    />
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
};

export default CommentPanel;
