"use client";

import { useState, useRef, useEffect, useMemo, type ClipboardEvent } from "react";
import { Paperclip, ChevronDown, Plus, X } from "lucide-react";
import { AnimationVersion, User } from "@/app/generated/prisma";
import VideoUploader from "../../drag/VideoUploader";
import { createNewAnimationVersion } from "@/action/video";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import MuxPlayer from "@mux/mux-player-react";
import { usePathname } from "next/navigation";
import { addComment, getComments, type CommentItem } from "@/action/comment";
import { uploadCommentImages } from "@/lib/upload-image-comment";

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB ต่อรูป (ตรวจที่หน้าจอ)
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

interface Props {
  versions: AnimationVersion[];
  moviePath: string; // animationId
  assetId: string | null | undefined; // Animation.assetId (null = แถวเก่าที่ยังไม่มี Asset จะคอมเมนต์ไม่ได้)
  user: User;
  animationTitle: string; // เพิ่ม prop สำหรับชื่อของ animation
  loading?: boolean; // เพิ่ม prop สำหรับสถานะการโหลด
}


const AnimationViewer = ({ versions: initialVersions, moviePath, assetId, animationTitle, loading }: Props) => {
  const [versions, setVersions] = useState<AnimationVersion[]>(initialVersions);
  const [selectedVersionId, setSelectedVersionId] = useState(initialVersions[0]?.id ?? "");
  const [versionDropdownOpen, setVersionDropdownOpen] = useState(false);

  // Add version flow
  const [step, setStep] = useState<"idle" | "form" | "upload">("idle");
  const [versionLabel, setVersionLabel] = useState("");
  const [labelError, setLabelError] = useState("");

  // Comments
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

  const selectedVersion = versions.find((v) => v.id === selectedVersionId && v.animationId === moviePath) ?? null;

  const version = versions.filter((v) => v.animationId === moviePath);

  // แสดงคอมเมนต์ของ version ที่กำลังดู + คอมเมนต์ทั่วไปของงาน (versionId เป็น null)
  const visibleComments = commentList.filter(
    (c) => c.versionId === null || c.versionId === selectedVersionId,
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

  // --- Add Version handlers ---
  const handleOpenForm = () => {
    setVersionLabel("");
    setLabelError("");
    setStep("form");
  };

  const handleSubmitForm = () => {
    if (!versionLabel.trim()) {
      setLabelError("Please enter a version label");
      return;
    }
    const isDuplicate = versions.some((v) => v.label === versionLabel);
    if (isDuplicate) {
      setLabelError("Label already in use");
      return;
    }
    setStep("upload");
  };

  const handleVersionReady = async (
    uploadId: string,
    playbackId: string,
    thumbnailUrl: string
  ) => {
    const result = await createNewAnimationVersion(
      {
        label: versionLabel,
        muxUploadId: uploadId,
        muxPlaybackId: playbackId,
        thumbnailUrl,
        videoId: moviePath,
      },
      "animation"
    );

    if (result?.error) {
      setLabelError(result.error);
      setStep("form");
      return;
    }

    if (result?.videoVersion) {
      setVersions((prev) => [...prev, result.videoVersion]);
      setSelectedVersionId(result.videoVersion.id);
    }

    setStep("idle");
  };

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
        versionId: selectedVersionId || null, // version ที่กำลังดูอยู่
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

  useEffect(() => {
    if (initialVersions.length > 0 && !selectedVersionId) {
      setSelectedVersionId(initialVersions[0].id);
    }
    setVersions(initialVersions);
  }, [initialVersions]);

  const path = usePathname()
   const pathname = path.split("/")[7];

  // console.log("path: ", moviePath, " ", pathname)

  return (
    <div className="flex flex-row flex-1 h-screen bg-[#2b2b2b] text-black p-10">
      {/* ── Left ── */}
      <div className="flex flex-col flex-1 p-6 gap-4 overflow-auto">
        <div className="w-full rounded-lg overflow-hidden bg-black aspect-video relative">
          {loading ? (
            // กำลังโหลดข้อมูล versions จาก server
            <div className="w-full h-full flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span className="text-gray-400 text-sm">Loading...</span>
            </div>
          ) : selectedVersion?.muxPlaybackId  ? (
            <MuxPlayer
              key={selectedVersion.muxPlaybackId}
              playbackId={selectedVersion.muxPlaybackId}
              metadata={{ video_title: selectedVersion.label ?? "Untitled" }}
              className="w-full h-full"
              style={{ aspectRatio: "16/9" }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-500 text-sm">
              No video available
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1 mt-1">
          <h1 className="text-2xl font-semibold text-white">{animationTitle}</h1>
          <p className="text-sm text-gray-400">
            Upload Date{" "}
            <span className="text-gray-300">
              {selectedVersion?.createdAt
                ? new Date(selectedVersion.createdAt).toLocaleDateString()
                : "-"}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-sm text-blue-400">Link to</span>
          <button className="text-sm text-gray-400 hover:text-gray-200 text-left w-fit">open link</button>
          <button className="text-sm text-gray-400 hover:text-gray-200 text-left w-fit">open link split</button>
        </div>
      </div>

      {/* ── Right Panel ── */}
      <div className="flex flex-col w-[300px] border-l border-[#3a3a3a]">

        {/* Version Dropdown + Add button */}
        <div className="relative p-4 border-b border-[#3a3a3a] flex items-center gap-2">
          <button
            onClick={() => setVersionDropdownOpen((prev) => !prev)}
            className="flex-1 flex items-center justify-between px-3 py-2 bg-[#3a3a3a] rounded-md text-sm text-white hover:bg-[#444] transition-colors"
          >
            <span>{selectedVersion?.label ?? "Select version"}</span>
            <ChevronDown
              size={16}
              className={`transition-transform ${versionDropdownOpen ? "rotate-180" : ""}`}
            />
          </button>

          {/* ปุ่ม Add Version */}
          <button
            onClick={handleOpenForm}
            title="Add new version"
            className="p-2 bg-[#3a3a3a] hover:bg-[#555] text-white rounded-md transition-colors"
          >
            <Plus size={16} />
          </button>

          {versionDropdownOpen && (
            <div className="absolute left-4 right-4 top-[calc(100%-8px)] z-50 bg-[#3a3a3a] rounded-md shadow-lg overflow-hidden">
              {version.map((v) => (
                <button
                  key={v.id}
                  onClick={() => {
                    setSelectedVersionId(v.id);
                    setVersionDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-[#555] transition-colors ${
                    v.id === selectedVersionId ? "text-blue-400" : "text-white"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
        </div>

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
      </div>

      {/* Step 1: Form กรอก label */}
      {step === "form" && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl p-8 flex flex-col gap-5 w-96">
            <h3 className="font-semibold text-gray-700">New Version</h3>
            <div className="flex flex-col gap-2">
              <Label htmlFor="version-label" className="text-gray-700">Version Label</Label>
              <Input
                id="version-label"
                placeholder="e.g. Version 2, Draft 3..."
                value={versionLabel}
                onChange={(e) => {
                  setVersionLabel(e.target.value);
                  setLabelError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleSubmitForm()}
              />
              {labelError && <span className="text-red-500 text-xs">{labelError}</span>}
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => setStep("idle")}>Cancel</Button>
              <Button onClick={handleSubmitForm}>Next</Button>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Upload */}
      {step === "upload" && (
        <VideoUploader
          onReady={handleVersionReady}
          onClose={() => setStep("form")}
        />
      )}
    </div>
  );
};

export default AnimationViewer;