"use client";

import Menu from '@/app/components/Menu'
import Note from '@/app/components/drag/Note';
import Tools from '@/app/components/Tools'
import Konva from 'konva';
import React, { useEffect, useRef, useState } from 'react'
import { Layer, Rect, Stage } from 'react-konva'
import Link from '@/app/components/drag/Link';
import { LinkItem, NoteItem, BoardItem, ArrowItem, HeaderTextItem, ColorCardItem, DocumentItem, SketchItem, VideoItem, CommentItem, AudioItem, GroupItem, DrawItem, ImageItem } from '@/lib/type';
import Board from '@/app/components/drag/Board';
import ArrowConnector, { getEdgePoint } from '../../drag/ArrowConnector';

import { useHistory } from "@/hooks/useHistory";
import HeaderText from '../../drag/HeaderText';
import ColorCard from '../../drag/ColorCard';
import ColorPicker from './ColorPicker';
import DocumentIcon from '../../drag/DocumentIcon';
import DocumentEditor from '../../drag/DocumentEditor';
import SketchIcon from '../../drag/SketchIcon';
import SketchEditor from '../../drag/SketchEditor';
import VideoIcon from '../../drag/VideoIcon';
import VideoUploader from '../../drag/VideoUploader';
import { VideoPlayer } from '../../drag/VideoPlayer';
import CommentIcon from '../../drag/CommentIcon';
import CommentPanel from '../../drag/CommentPanel';
import { useCurrentUser } from '@/hooks/use-current-user';
import AudioElement from '../../drag/AudioElement';
import AudioPanel from '../../drag/AudioPanel';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';
import GroupElement, { getItemsInsideGroup } from '../../drag/GroupElement';
import DrawElement from '../../drag/DrawElement';
import DrawEditor from '../../drag/DrawEditor';
import ImageElement from '../../drag/ImageElement';
import ImageUploader from '../../drag/ImageUploader';
import ImageViewer from '../../drag/ImageViewer';
import {
    CLIPBOARD_TYPE, CONTENT_KEYS, ITEM_KEYS,
    cloneForPaste, collectForCopy, contentKey, getCenter, parseClipboard, stripEditing, toContent,
    type CanvasContent, type ContentKey,
} from '@/lib/design-content';

const PADDING = 8;

interface Version {
    id: string
    name: string
    content: any
}

interface Props {
    versions:  Version[]
    updateVersionData: (data: Version[], parentId?: string | null) => void
    parentBoardId?: string
    getFullContent: () => any                              // content ทั้ง version (ใช้ตอน copy board ให้ได้ของข้างในด้วย)
    addNestedContent: (content: CanvasContent) => void     // เพิ่มของที่อยู่ใน board ที่เพิ่ง paste
}

const AUTOSAVE_DELAY = 3000;
const HISTORY_DELAY = 400;
const PASTE_OFFSET = 20;

const isTypingTarget = (el: Element | null) =>
    !!el && (!!el.closest("input, textarea, select") || (el as HTMLElement).isContentEditable);

// หน้าต่างอื่น (เช่น dialog ของ sidebar) เปิดอยู่ไหม
const isDialogOpen = () => !!document.querySelector('[role="dialog"], [role="menu"]');

// component นี้ถูก mount ใหม่ทุกครั้งที่เปลี่ยน version หรือ board (ดู key ใน DesignWorkSpace)
// จึงอ่าน content ครั้งเดียวตอน mount ได้เลย
const Design = ({ versions, updateVersionData, parentBoardId, getFullContent, addNestedContent }: Props) => {
    const [initialContent] = useState<CanvasContent>(() => toContent(versions[0]?.content));

    const containerRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<Konva.Stage | null>(null);
    const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
    // const [editingTarget, setEditingTarget] = useState<EditingTarget>(null);
    const [notes, setNotes] = useState<NoteItem[]>(initialContent.notes);
    const [links, setLinks] = useState<LinkItem[]>(initialContent.links);
    const [board, setBoard] = useState<BoardItem[]>(initialContent.board);
    const [arrows, setArrows] = useState<ArrowItem[]>(initialContent.arrows);
    const [headerTexts, setHeaderTexts] = useState<HeaderTextItem[]>(initialContent.headerTexts);
    const [draggingArrow, setDraggingArrow] = useState<ArrowItem | null>(null);
    const [draggingArrowId, setDraggingArrowId] = useState<string | null>(null);
    const [colorCards, setColorCards] = useState<ColorCardItem[]>(initialContent.colorCards);
    const [colorPickerPos, setColorPickerPos] = useState<{ x: number; y: number } | null>(null);
    const [documents, setDocuments] = useState<DocumentItem[]>(initialContent.documents);
    const [openDocId, setOpenDocId] = useState<string | null>(null);
    const [sketches, setSketches] = useState<SketchItem[]>(initialContent.sketches);
    const [videos, setVideos] = useState<VideoItem[]>(initialContent.videos);
    const [comments, setComments] = useState<CommentItem[]>(initialContent.comments);
    const [audios, setAudios] = useState<AudioItem[]>(initialContent.audios);
    const [groups, setGroups] = useState<GroupItem[]>(initialContent.groups);
    const [draws, setDraws] = useState<DrawItem[]>(initialContent.draws);
    const [images, setImages] = useState<ImageItem[]>(initialContent.images);
    const [viewImageId, setViewImageId] = useState<string | null>(null);

    const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
    const [openImageId, setOpenImageId] = useState<string | null>(null);
    const [selectedDrawId, setSelectedDrawId] = useState<string | null>(null);
    const [openDrawId, setOpenDrawId] = useState<string | null>(null);
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
    const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
    const [openVideoId, setOpenVideoId] = useState<string | null>(null);
    const [selectedSketchId, setSelectedSketchId] = useState<string | null>(null);
    const [openSketchId, setOpenSketchId] = useState<string | null>(null);
    const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
    const [colorPickerTargetId, setColorPickerTargetId] = useState<string | null>(null);
    const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
    const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
    const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
    const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
    const [selectedArrowId, setSelectedArrowId] = useState<string | null>(null);
    const [selectedHeaderTextId, setSelectedHeaderTextId] = useState<string | null>(null);
    const [selectedCommentId, setSelectedCommentId] = useState<string | null>(null);
    const [openCommentId, setOpenCommentId] = useState<string | null>(null);
    const [selectedAudioId, setSelectedAudioId] = useState<string | null>(null);
    const [openAudioId, setOpenAudioId] = useState<string | null>(null);
    const [versionContent, setVersionContent] = useState<any>(null);

    const session = useCurrentUser();

    const audioPlayer = useAudioPlayer();

    const setters: Record<ContentKey, React.Dispatch<React.SetStateAction<any[]>>> = {
        notes: setNotes, links: setLinks, board: setBoard, arrows: setArrows,
        headerTexts: setHeaderTexts, colorCards: setColorCards, documents: setDocuments,
        sketches: setSketches, videos: setVideos, comments: setComments, audios: setAudios,
        groups: setGroups, draws: setDraws, images: setImages,
    };

    const content: CanvasContent = {
        notes, links, board, arrows, headerTexts, colorCards, documents,
        sketches, videos, comments, audios, groups, draws, images,
    };
    const contentRef = useRef(content);   // content ล่าสุด สำหรับ timer และ event ที่อยู่นอก render
    contentRef.current = content;

    const applyContent = (next: CanvasContent) => {
        CONTENT_KEYS.forEach((key) => setters[key](next[key]));
    };

    // แก้ element ทุกชนิดด้วยฟังก์ชันเดียว ชนิดที่ไม่มีอะไรเปลี่ยนจะคง array เดิมไว้
    const updateItems = (fn: (item: any) => any) => {
        ITEM_KEYS.forEach((key) => setters[key]((prev) => {
            const next = prev.map(fn);
            return next.some((item, i) => item !== prev[i]) ? next : prev;
        }));
    };

    // ---- ประวัติ undo/redo ----
    // บันทึกเองจาก content ที่เปลี่ยนจริง จึงครอบคลุมทุกการแก้ไข ไม่ต้องสั่งบันทึกทีละจุด
    const history = useHistory<CanvasContent>(stripEditing(initialContent));

    const isEditingText =
        notes.some((i) => i.isEditing) || links.some((i) => i.isEditing) || headerTexts.some((i) => i.isEditing) ||
        board.some((i) => i.isEditingTitle) || groups.some((i) => i.isEditingTitle) || colorCards.some((i) => i.isEditingCaption);

    const isPanelOpen = !!(
        openDocId || openSketchId || openVideoId || openCommentId || openAudioId ||
        openDrawId || openImageId || viewImageId
    );

    const recordHistory = () => {
        const next = stripEditing(contentRef.current);
        if (contentKey(next) !== contentKey(history.current())) history.push(next);
    };

    const restoreHistory = (move: () => CanvasContent | null) => {
        if (isPanelOpen) return;
        recordHistory(); // เก็บสิ่งที่เพิ่งแก้ก่อน ไม่งั้นจะย้อนข้ามขั้น
        const target = move();
        if (!target) return;
        applyContent(target);
        clearSelection();
    };

    const handleUndo = () => restoreHistory(history.undo);
    const handleRedo = () => restoreHistory(history.redo);

    useEffect(() => {
        // ระหว่างพิมพ์หรือเปิดหน้าต่างอยู่ ให้รอจนเสร็จแล้วค่อยนับเป็นหนึ่งขั้น
        if (isEditingText || isPanelOpen) return;

        let timeout: ReturnType<typeof setTimeout>;
        const tick = () => {
            if (Konva.isDragging()) timeout = setTimeout(tick, HISTORY_DELAY);
            else recordHistory();
        };
        timeout = setTimeout(tick, HISTORY_DELAY);
        return () => clearTimeout(timeout);
    }, [notes, links, board, arrows, headerTexts, colorCards, documents, sketches, videos, audios, comments, groups, draws, images, isEditingText, isPanelOpen]);

    useEffect(() => {
        const updateDimensions = () => {
            if (containerRef.current) {
                setDimensions({
                    width: containerRef.current.offsetWidth,
                    height: containerRef.current.offsetHeight,
                });
            }
        };
        updateDimensions();
        window.addEventListener('resize', updateDimensions);
        return () => window.removeEventListener('resize', updateDimensions);
    }, []);

    const updateNote = (id: string, updates: Partial<NoteItem>) => {
        setNotes((prev) =>
            prev.map((note) =>
                note.id === id ? { ...note, ...updates } : note
            )
        );
    };
    const updateText = (id: string, text: string) => {
        updateNote(id, { text });
    };

    const updateLink = (id: string, updates: Partial<LinkItem>) => {
        setLinks((prev) =>
            prev.map((link) =>
                link.id === id ? { ...link, ...updates } : link
            )
        );
    };
    const updateTextLink = (id: string, text: string) => {
        updateLink(id, { text });
    };

    const updateSketch = (id: string, updates: Partial<SketchItem>) => {
        setSketches((prev) => prev.map((s) => s.id === id ? { ...s, ...updates } : s));
    };

    const updateAudio = (id: string, updates: Partial<AudioItem>) => {
        setAudios((prev) => prev.map((a) => a.id === id ? { ...a, ...updates } : a));
    };
    
    const stopEdit = (id: string) => {
        updateNote(id, { isEditing: false });
    };

    const stopEditHeaderText = (id: string) => {
        updateHeaderText(id, { isEditing: false });
    }

    const updateBoard = (id: string, updates: Partial<BoardItem>) => {
        setBoard((prev) =>
            prev.map((board) =>
                board.id === id ? { ...board, ...updates } : board
            )
        );
    };

    const updateHeaderText = (id: string, updates: Partial<HeaderTextItem>) => {
        setHeaderTexts((prev) =>
            prev.map((text) =>
                text.id === id ? { ...text, ...updates } : text
            )
        );
    };

    const updateHeaderTextContent = (id: string, text: string) => {
        updateHeaderText(id, { text });
    }

    const updateDoc = (id: string, updates: Partial<DocumentItem>) => {
        setDocuments((prev) => prev.map((d) => d.id === id ? { ...d, ...updates } : d));
    };

    const updateCard = (id: string, updates: Partial<ColorCardItem>) => {
        setColorCards((prev) => prev.map((c) => c.id === id ? { ...c, ...updates } : c));
    };

    const updateVideo = (id: string, updates: Partial<VideoItem>) => {
        setVideos((prev) => prev.map((v) => v.id === id ? { ...v, ...updates } : v));
    }

    const updateComment = (id: string, updates: Partial<CommentItem>) => {
        setComments((prev) => prev.map((c) => c.id === id ? { ...c, ...updates } : c));
    };

    const updateGroup = (id: string, updates: Partial<GroupItem>) => {
        setGroups((prev) => prev.map((g) => g.id === id ? { ...g, ...updates } : g));
    };

    const updateDraw = (id: string, updates: Partial<DrawItem>) => {
        setDraws((prev) => prev.map((d) => d.id === id ? { ...d, ...updates } : d));
    };

    const updateImage = (id: string, updates: Partial<ImageItem>) => {
        setImages((prev) => prev.map((i) => i.id === id ? { ...i, ...updates } : i));
    };

    const deleteComment = (id: string) => {
        setComments((prev) => prev.filter((c) => c.id !== id));
        setOpenCommentId(null);
    };

    const stopEditLink = async (id: string, url: string) => {
        let preview: { image?: string | null; title?: string | null } = {};

        if (url.trim()) {
            try {
                const res = await fetch("/api/link-preview", {
                    method: "POST",
                    body: JSON.stringify({ url }),
                });
                if (res.ok) preview = await res.json();
            } catch (error) {
                console.error("Failed to load link preview:", error);
            }
        }

        // ปิดโหมดแก้ไขเสมอ ถึงจะโหลด preview ไม่ได้
        updateLink(id, {
            isEditing: false,
            previewImage: preview.image ?? null,
            title: preview.title ?? undefined,
        });
    };

    const openCaptionEdit = (id: string) => {
        updateCard(id, { isEditingCaption: true });
    };
    
    // updateNote อัปเดต width/height → getTextareaStyleBase อ่านค่าใหม่อัตโนมัติ
    const getTextareaStyleBase = (item: { x: number; y: number; width: number; height: number }, type?: string) => {
        if (!stageRef.current) return {};
        const stage = stageRef.current;
        const scale = stage.scaleX();
        const stagePos = stage.position();

        if(type === "header") {
            return {
                position: "absolute" as const,
                left: stagePos.x + item.x * scale,
                top: stagePos.y + item.y * scale,
                width: item.width * scale,   // ← ขนาดตาม note state
                height: item.height * scale, // ← ขนาดตาม note state
                padding: `${PADDING * scale}px`,
                margin: "0",
                outline: "none",
                resize: "none" as const,
                fontSize: 24 * scale,
                fontWeight: "bold",
                textAlign: "center"
            }
        }

        return {
            position: "absolute" as const,
            left: stagePos.x + item.x * scale,
            top: stagePos.y + item.y * scale,
            width: item.width * scale,   // ← ขนาดตาม note state
            height: item.height * scale, // ← ขนาดตาม note state
            padding: `${PADDING * scale}px`,
            margin: "0",
            outline: "none",
            resize: "none" as const,
        };
    };

    // ---- บันทึก ----
    const syncedRef = useRef(JSON.stringify(stripEditing(initialContent)));  // content ที่ส่งให้ parent แล้ว

    // ส่ง content ให้ parent (parent เป็นคนบันทึกลง server และลองใหม่เมื่อไม่สำเร็จ)
    const commitContent = () => {
        const next = stripEditing(contentRef.current);
        const json = JSON.stringify(next);
        if (!versions[0]?.id || json === syncedRef.current) return;

        syncedRef.current = json;
        updateVersionData([{ ...versions[0], content: next }], parentBoardId ?? null);
    };
    const commitRef = useRef(commitContent);
    commitRef.current = commitContent;

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        const tick = () => {
            if (Konva.isDragging()) timeout = setTimeout(tick, 500);
            else commitRef.current();
        };
        timeout = setTimeout(tick, AUTOSAVE_DELAY);
        return () => clearTimeout(timeout);
    }, [notes, links, board, arrows, headerTexts, colorCards, documents, sketches, videos, audios, comments, groups, draws, images]);

    // เปลี่ยน board, สลับแท็บ หรือปิดหน้า: บันทึกทันที ไม่รอ autosave
    useEffect(() => {
        const commit = () => commitRef.current();
        const commitWhenHidden = () => {
            if (document.visibilityState === "hidden") commit();
        };
        window.addEventListener("beforeunload", commit);
        document.addEventListener("visibilitychange", commitWhenHidden);
        return () => {
            window.removeEventListener("beforeunload", commit);
            document.removeEventListener("visibilitychange", commitWhenHidden);
            commit();
        };
    }, []);

      const createNote = (noteData: Omit<NoteItem, 'id'>) => {
        const newNote = { ...noteData, id: crypto.randomUUID() };
        setNotes((prev) => [...prev, newNote]);
        clearSelection();
        setSelectedNoteId(newNote.id);
      };

      const createLink = (linkData: Omit<LinkItem, 'id'>) => {
        const newLink = { ...linkData, id: crypto.randomUUID() };
        setLinks((prev) => [...prev, newLink]);
        clearSelection();
        setSelectedLinkId(newLink.id);
      };
    
      const createBoard = (boardData: Omit<BoardItem, 'id'>) => {
        const newBoard = { ...boardData, id: crypto.randomUUID() };
        setBoard((prev) => [...prev, newBoard]);
        clearSelection();
        setSelectedBoardId(newBoard.id);
      };


      const createHeaderText = (textData: Omit<HeaderTextItem, 'id'>) => {
        const newHeaderText = { ...textData, id: crypto.randomUUID() };
        setHeaderTexts((prev) => [...prev, newHeaderText]);
        clearSelection();
        setSelectedHeaderTextId(newHeaderText.id);
      };

    const createColorCard = (x: number, y: number) => {
        const newCard: ColorCardItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 160,
            height: 120,
            color: "#4A90D9",
            caption: "",
            isEditingCaption: false,
            parentBoardId,
        };
        setColorCards((prev) => [...prev, newCard]);
    };

    const createDocument = (x: number, y: number) => {
        const newDoc: DocumentItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 70,
            height: 80,
            title: "",
            content: "",
            parentBoardId,
        };
        setDocuments((prev) => [...prev, newDoc]);
    };

    const createSketch = (x: number, y: number) => {
        const newSketch: SketchItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 90,
            height: 90,
            thumbnail: null,
            parentBoardId,
        };
        setSketches((prev) => [...prev, newSketch]);
    };

    const createVideo = (x: number, y: number) => {
        const newVideo: VideoItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 200,
            height: 120,
            uploadId: null,       // ← เพิ่ม
            playbackId: null,     // ← เพิ่ม
            thumbnailUrl: null,   // ← เพิ่ม
            status: "idle",
            parentBoardId,        // ← เพิ่ม
        };
        setVideos((prev) => [...prev, newVideo]);
        setOpenVideoId(newVideo.id);  // ← เปิด uploader ทันที
    };

    const createComment = (x: number, y: number) => {
        const newComment: CommentItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 48,
            height: 48,
            author: session?.name || "Anonymous",
            avatar: session?.image || undefined,
            text: "",
            replies: [],
            resolved: false,
            createdAt: new Date().toISOString(),
            parentBoardId,
        };
        setComments((prev) => [...prev, newComment]);
        setOpenCommentId(newComment.id);  // ← เปิด panel ทันที
    };

    const createAudio = (x: number, y: number) => {
        const newAudio: AudioItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 220,
            height: 64,
            url: "",
            title: "",
            status: "idle",
            parentBoardId,
        };
        setAudios((prev) => [...prev, newAudio]);
        setOpenAudioId(newAudio.id);
    };

    const createGroup = (x: number, y: number) => {
        const newGroup: GroupItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 300,
            height: 200,
            title: "Group",
            isEditingTitle: false,
            color: "rgba(240,240,255,0.6)",
            parentBoardId,
        };
        setGroups((prev) => [...prev, newGroup]);
        selectGroup(newGroup.id);
    };

    const createDraw = (x: number, y: number) => {
        const newDraw: DrawItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 300,
            height: 200,
            strokes: [],
            parentBoardId,
        };
        setDraws((prev) => [...prev, newDraw]);
        setOpenDrawId(newDraw.id);
    };

    const createImage = (x: number, y: number) => {
        const newImage: ImageItem = {
            id: crypto.randomUUID(),
            x, y,
            width: 200,
            height: 150,
            url: null,
            publicId: null,
            status: "idle",
            parentBoardId,
        };
        setImages((prev) => [...prev, newImage]);
        setOpenImageId(newImage.id);
    };

    const startEditBoardTitle = (id: string) => {
        setBoard((prev) =>
            prev.map((b) => b.id === id ? { ...b, isEditingTitle: true } : b)
        );
        setSelectedBoardId(id);
    };

    const stopEditBoardTitle = (id: string) => {
        setBoard((prev) =>
            prev.map((b) => b.id === id ? { ...b, isEditingTitle: false } : b)
        );
    };

    const updateBoardTitle = (id: string, title: string) => {
        setBoard((prev) =>
            prev.map((b) => b.id === id ? { ...b, title } : b)
        );
    };

    const handleSketchSave = (id: string, dataUrl: string) => {
        updateSketch(id, { thumbnail: dataUrl });
        setOpenSketchId(null);
    };
    
     const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
    
      const stage = stageRef.current;
      if (!stage) return;
    
      stage.setPointersPositions(e);
      const pos = stage.getPointerPosition();
      if (!pos) return;
    
      const data = e.dataTransfer.getData("application/x-konva");
      if (!data) return;
    
      const payload = JSON.parse(data);

      // แปลงจากตำแหน่งบนจอเป็นตำแหน่งบน canvas (ให้ถูกต้องหลังเลื่อน/ซูม)
      const sp = stage.getAbsoluteTransform().copy().invert().point(pos);
    
      if (payload.type === "note") {
            createNote({
            x: sp.x,
            y: sp.y,
            width: 200,
            height: 120,
            text: "",
            isEditing: true,
            parentBoardId: parentBoardId,
            });
        }else if (payload.type === "link") {
            createLink({
            x: sp.x,
            y: sp.y,
            width: 200,
            height: 120,
            text: "",
            previewImage: null,
            isEditing: true,
            parentBoardId: parentBoardId,
            });
        }else if(payload.type === "board") {
            createBoard({
            x: sp.x,
            y: sp.y,
            width: 65,
            height: 65,
            text: "",
            isEditing: false,
            isEditingTitle: true,
            title: "",
            parentBoardId: parentBoardId,

            });
        }else if (payload.type === "arrow") {
            const newArrow: ArrowItem = {
                id: crypto.randomUUID(),
                fromId: null,
                toId: null,
                fromX: sp.x,
                fromY: sp.y,
                toX: sp.x + 150,
                toY: sp.y,
                unconnected: true,
                parentBoardId: parentBoardId,
            };
            setArrows((prev) => [...prev, newArrow]);
        }else if (payload.type === "header") {
            createHeaderText({
                x: sp.x,
                y: sp.y,
                width: 250,
                height: 75,
                text: "",
                isEditing: true,
                parentBoardId: parentBoardId,
            })
        }else if (payload.type === "colorcard") {
            createColorCard(sp.x, sp.y);
        }else if (payload.type === "document") {
            createDocument(sp.x, sp.y);
        }else if (payload.type === "sketch") {
            createSketch(sp.x, sp.y);
        }else if (payload.type === "video") {
            createVideo(sp.x, sp.y);
        }else if (payload.type === "comment") {
            createComment(sp.x, sp.y);
        }else if (payload.type === "audio") {
            createAudio(sp.x, sp.y);
        }else if (payload.type === "group") {
            createGroup(sp.x, sp.y);
        }else if (payload.type === "draw") {
            createDraw(sp.x, sp.y);
        }else if (payload.type === "image") {
            createImage(sp.x, sp.y);
        }
    };

    const clearEditingState = () => {
        setNotes(prev => prev.map(n => n.isEditing ? { ...n, isEditing: false } : n));
        setLinks(prev => prev.map(l => l.isEditing ? { ...l, isEditing: false } : l));
        setBoard(prev => prev.map(b => b.isEditingTitle ? { ...b, isEditingTitle: false } : b));
        setHeaderTexts(prev => prev.map(t => t.isEditing ? { ...t, isEditing: false } : t));
        setColorCards(prev => prev.map(c => c.isEditingCaption ? { ...c, isEditingCaption: false } : c));
    };

    const selectedSingleIds = [
        selectedNoteId, selectedLinkId, selectedBoardId, selectedArrowId, selectedHeaderTextId,
        selectedCardId, selectedDocId, selectedSketchId, selectedVideoId, selectedCommentId,
        selectedAudioId, selectedGroupId, selectedDrawId, selectedImageId,
    ].filter((id): id is string => !!id);

    // ล้างการเลือกแบบคลิกทีละชิ้น (ไม่รวมกรอบลากเลือก)
    const clearSingleSelection = () => {
        setSelectedNoteId(null);
        setSelectedLinkId(null);
        setSelectedBoardId(null);
        setSelectedArrowId(null);
        setSelectedHeaderTextId(null);
        setSelectedCardId(null);
        setSelectedDocId(null);
        setSelectedSketchId(null);
        setSelectedVideoId(null);
        setSelectedCommentId(null);
        setSelectedAudioId(null);
        setSelectedGroupId(null); 
        setSelectedDrawId(null);
        setSelectedImageId(null);
    };

    const clearSelection = () => {
        clearSingleSelection();
        setSelectedIds([]);
    };

    const selectNote = (id: string) => {
        clearSelection();
        setSelectedNoteId(id);
        setNotes((prev) => {
            const selected = prev.find((n) => n.id === id);
            const rest = prev.filter((n) => n.id !== id);
            if (!selected) return prev;
            // ย้าย selected ไปท้าย + clear isEditing ทุกตัว
            return [
                ...rest.map((n) => n.isEditing ? { ...n, isEditing: false } : n),
                { ...selected, isEditing: false },
            ];
        });
    };

    const selectHeaderText = (id: string) => {
        clearSelection();
        setSelectedHeaderTextId(id);
        setHeaderTexts((prev) => {
            const selected = prev.find((text) => text.id === id);
            const rest = prev.filter((text) => text.id !== id);
            return selected ? [...rest, selected] : prev; // ← ย้าย selected ไปท้าย
        });
    };

    const selectCard = (id: string) => {
        clearSelection();
        setSelectedCardId(id);
    };

    const selectDoc = (id: string) => {
        clearSelection();
        setSelectedDocId(id);
    };

    const selectSketch = (id: string) => {
        clearSelection();
        setSelectedSketchId(id);
    };

    const selectVideo = (id: string) => {
        clearSelection();
        setSelectedVideoId(id);
    };

    const selectComment = (id: string) => {
        clearSelection();
        setSelectedCommentId(id);
    };

    const selectAudio = (id: string) => {
        clearSelection();
        setSelectedAudioId(id);
    };

    const handleSelectArrow = (id: string | null) => {
        if (id) clearSelection();
        setSelectedArrowId(id);
    };

    const selectGroup = (id: string) => {
        clearSelection();
        setSelectedGroupId(id);
    };

    const selectDraw = (id: string) => {
        clearSelection();
        setSelectedDrawId(id);
    };

    const selectImage = (id: string) => {
        clearSelection();
        setSelectedImageId(id);
    };

    const openColorPicker = (id: string, x: number, y: number) => {
        setColorPickerTargetId(id);
        setColorPickerPos({ x, y });
    };

    const handleColorChange = (color: string) => {
        if (!colorPickerTargetId) return;
        updateCard(colorPickerTargetId, { color });
    };

    const handleStageClick = (e: any) => {
        const clickedOnEmpty = e.target === e.target.getStage();
        if (clickedOnEmpty) {
            clearSingleSelection(); // กรอบลากเลือกถูกล้างใน handleMouseDown แล้ว
            clearEditingState();
        }
    };

    const deleteSelected = () => {
        const ids = new Set([...selectedIds, ...selectedSingleIds]);
        if (ids.size === 0) return;

        CONTENT_KEYS.forEach((key) => setters[key]((prev) =>
            prev.some((item) => ids.has(item.id)) ? prev.filter((item) => !ids.has(item.id)) : prev
        ));
        setColorPickerTargetId(null);
        setColorPickerPos(null);
        clearSelection();
    };

    const allItems = [...notes, ...links, ...board, ...headerTexts, ...colorCards, ...documents, ...sketches, ...videos, ...comments, ...audios, ...groups, ...draws, ...images];

    // แก้ onConnectHead ให้ track การลาก
    const onConnectHead = (
        arrowId: string,
        side: "from" | "to",
        x: number,
        y: number,
        targetId?: string,
        isDragging?: boolean  // ← เพิ่ม parameter
    ) => {
        if (isDragging) setDraggingArrowId(arrowId);
        else setDraggingArrowId(null);

        setArrows((prev) =>
            prev.map((a) => {
                if (a.id !== arrowId) return a;
                if (targetId) {
                    const target = allItems.find((i) => i.id === targetId);
                    const edgePoint = target
                        ? getEdgePoint(target,
                            side === "from" ? a.toX : a.fromX,
                            side === "from" ? a.toY : a.fromY)
                        : { x, y };
                    return side === "from"
                        ? { ...a, fromId: targetId, fromX: edgePoint.x, fromY: edgePoint.y, unconnected: !a.toId }
                        : { ...a, toId: targetId, toX: edgePoint.x, toY: edgePoint.y, unconnected: !a.fromId };
                }
                return side === "from"
                    ? { ...a, fromId: null, fromX: x, fromY: y, unconnected: true }
                    : { ...a, toId: null, toX: x, toY: y, unconnected: true };
            })
        );
    };

    // ---- copy / cut / paste ----
    // ใช้ clipboard ของระบบ จึงวางข้าม board, ข้าม version และข้ามแท็บได้
    const pasteRef = useRef<{ pointer: string; count: number; fromOriginal: boolean } | null>(null);

    const getPointer = () => {
        const pos = stageRef.current?.getPointerPosition();
        return pos && pos.x >= 0 && pos.y >= 0 && pos.x <= dimensions.width && pos.y <= dimensions.height ? pos : null;
    };

    const pointerKey = () => {
        const pos = getPointer();
        return pos ? `${pos.x},${pos.y}` : "none";
    };

    // ปลายลูกศรที่ติดกับ element คำนวณสดตอนวาด ต้องคำนวณก่อน copy ไม่งั้นได้ตำแหน่งเก่า
    const withCurrentPoints = (arrow: ArrowItem): ArrowItem => {
        const from = allItems.find((i) => i.id === arrow.fromId);
        const to = allItems.find((i) => i.id === arrow.toId);
        const start = from ? getEdgePoint(from,
            to ? to.x + to.width / 2 : arrow.toX, to ? to.y + to.height / 2 : arrow.toY) : { x: arrow.fromX, y: arrow.fromY };
        const end = to ? getEdgePoint(to,
            from ? from.x + from.width / 2 : arrow.fromX, from ? from.y + from.height / 2 : arrow.fromY) : { x: arrow.toX, y: arrow.toY };
        return { ...arrow, fromX: start.x, fromY: start.y, toX: end.x, toY: end.y };
    };

    const handleCopy = (e: ClipboardEvent, isCut: boolean) => {
        const ids = new Set([...selectedIds, ...selectedSingleIds]);
        if (ids.size === 0 || !e.clipboardData) return;

        // เลือก group = เอาของที่อยู่ในกรอบไปด้วย เหมือนตอนลาก
        groups.filter((g) => ids.has(g.id)).forEach((g) =>
            getItemsInsideGroup(g, allItems).forEach((i) => ids.add(i.id))
        );

        const payload = collectForCopy({
            current: { ...content, arrows: arrows.map(withCurrentPoints) },
            full: toContent(getFullContent()),
            ids,
        });
        e.preventDefault();
        e.clipboardData.setData(CLIPBOARD_TYPE, JSON.stringify(payload));
        e.clipboardData.setData("text/plain", [...payload.items.notes, ...payload.items.headerTexts, ...payload.items.links]
            .map((i) => i.text).filter(Boolean).join("\n"));

        pasteRef.current = { pointer: pointerKey(), count: isCut ? -1 : 0, fromOriginal: true };
        if (isCut) deleteSelected();
    };

    const handlePaste = (e: ClipboardEvent) => {
        const payload = parseClipboard(e.clipboardData?.getData(CLIPBOARD_TYPE) ?? "");
        const stage = stageRef.current;
        if (!payload || !stage) return;
        e.preventDefault();

        // เมาส์ยังอยู่ที่เดิม: วางเหลื่อมจากอันก่อนหน้า, ขยับแล้วหรืออยู่ board อื่น: วางที่เมาส์ (หรือกลางจอ)
        const pointer = pointerKey();
        const last = pasteRef.current;
        const paste = last?.pointer === pointer
            ? { ...last, count: last.count + 1 }
            : { pointer, count: 0, fromOriginal: false };
        pasteRef.current = paste;

        let dx = paste.count * PASTE_OFFSET;
        let dy = dx;
        if (!paste.fromOriginal) {
            const screen = getPointer() ?? { x: dimensions.width / 2, y: dimensions.height / 2 };
            const target = stage.getAbsoluteTransform().copy().invert().point(screen);
            const center = getCenter(payload.items);
            dx += target.x - center.x;
            dy += target.y - center.y;
        }

        const { items, nested, ids } = cloneForPaste(payload, { dx, dy, parentBoardId });
        CONTENT_KEYS.forEach((key) => {
            if (items[key].length > 0) setters[key]((prev) => [...prev, ...items[key]]);
        });
        if (CONTENT_KEYS.some((key) => nested[key].length > 0)) addNestedContent(nested);

        clearSingleSelection();
        setSelectedIds(ids);
    };

    // listener ผูกครั้งเดียว แต่เรียกฟังก์ชันของ render ล่าสุดเสมอ จึงไม่ติดข้อมูลเก่า
    const actionsRef = useRef({ handleUndo, handleRedo, deleteSelected, handleCopy, handlePaste, isEditingText, isPanelOpen });
    actionsRef.current = { handleUndo, handleRedo, deleteSelected, handleCopy, handlePaste, isEditingText, isPanelOpen };

    useEffect(() => {
        // กำลังพิมพ์หรือเปิดหน้าต่างอื่นอยู่ ปล่อยให้ browser จัดการตามปกติ
        const isBusy = () =>
            isTypingTarget(document.activeElement) || actionsRef.current.isPanelOpen || isDialogOpen();
        const hasTextSelection = () => !!window.getSelection()?.toString();

        const onKeyDown = (e: KeyboardEvent) => {
            if (isBusy()) return;
            const actions = actionsRef.current;

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
                e.preventDefault();
                if (e.shiftKey) actions.handleRedo();
                else actions.handleUndo();
            } else if (e.key === "Delete" && !actions.isEditingText) {
                actions.deleteSelected();
            }
        };
        const onCopy = (e: ClipboardEvent) => {
            if (!isBusy() && !hasTextSelection()) actionsRef.current.handleCopy(e, false);
        };
        const onCut = (e: ClipboardEvent) => {
            if (!isBusy() && !hasTextSelection()) actionsRef.current.handleCopy(e, true);
        };
        const onPaste = (e: ClipboardEvent) => {
            if (!isBusy()) actionsRef.current.handlePaste(e);
        };

        window.addEventListener("keydown", onKeyDown);
        document.addEventListener("copy", onCopy);
        document.addEventListener("cut", onCut);
        document.addEventListener("paste", onPaste);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("copy", onCopy);
            document.removeEventListener("cut", onCut);
            document.removeEventListener("paste", onPaste);
        };
    }, []);

    const deleteArrow = (id: string) => {
        setArrows((prev) => prev.filter((a) => a.id !== id));
    };

    const [stagePos, setStagePos] = useState({
        x: 0,
        y: 0,
    });

    const [stageScale, setStageScale] = useState(1);
    const [isPanning, setIsPanning] = useState(false);

    const scaleBy = 1.2;

    const handleWheel = (e: any) => {
        e.evt.preventDefault();

        if (!e.evt.ctrlKey) return;

        const stage = stageRef.current;
        if (!stage) return;

        const oldScale = stageScale;

        const pointer = stage.getPointerPosition();
        if (!pointer) return;

        // ตำแหน่ง mouse บน world
        const mousePointTo = {
            x: (pointer.x - stagePos.x) / oldScale,
            y: (pointer.y - stagePos.y) / oldScale,
        };

        // direction
        const direction = e.evt.deltaY > 0 ? -1 : 1;

        // scale ใหม่
        const newScale =
            direction > 0
                ? oldScale * scaleBy
                : oldScale / scaleBy;

        // จำกัด zoom
        const clampedScale = Math.min(Math.max(newScale, 0.2), 5);

        setStageScale(clampedScale);

        // ปรับตำแหน่ง stage ให้ zoom ตาม mouse
        setStagePos({
            x: pointer.x - mousePointTo.x * clampedScale,
            y: pointer.y - mousePointTo.y * clampedScale,
        });
    }

    const [selectionBox, setSelectionBox] = useState<{
        x: number; y: number; width: number; height: number
    } | null>(null);
    const [selectionStart, setSelectionStart] = useState<{ x: number; y: number } | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    const handleMouseDown = (e: any) => {
        if (e.target !== e.target.getStage()) return;
        if (e.evt.button === 2){
            setIsPanning(true);
        }else if(e.evt.button === 0){
            const stage = stageRef.current;
            if (!stage) return;
            const pos = stage.getPointerPosition();
            if (!pos) return;

            const transform = stage.getAbsoluteTransform().copy().invert();
            const stagePos = transform.point(pos);

            setSelectionStart({ x: stagePos.x, y: stagePos.y });
            setSelectionBox({ x: stagePos.x, y: stagePos.y, width: 0, height: 0 });
            setSelectedIds([]);
        }else {
            return;
        }
    };

    const handleMouseMove = (e: any) => {
        if (isPanning) {
            setStagePos((prev) => ({
                x: prev.x + e.evt.movementX,
                y: prev.y + e.evt.movementY,
            }));
            return;
        }
        if (!selectionStart) return;

        const stage = stageRef.current;
        if (!stage) return;
        const pos = stage.getPointerPosition();
        if (!pos) return;

        const transform = stage.getAbsoluteTransform().copy().invert();
        const stagePos = transform.point(pos);

        const x = Math.min(selectionStart.x, stagePos.x);
        const y = Math.min(selectionStart.y, stagePos.y);
        const width = Math.abs(stagePos.x - selectionStart.x);
        const height = Math.abs(stagePos.y - selectionStart.y);

        setSelectionBox({ x, y, width, height });
    };

    useEffect(() => {
        const handleWindowMouseUp = () => {
            setIsPanning(false);
            setSelectionStart(null);
        };

        window.addEventListener("mouseup", handleWindowMouseUp);

        return () => {
            window.removeEventListener("mouseup", handleWindowMouseUp);
        };
    }, []);

    const handleMouseUp = () => {
        if (!selectionBox) return;

        // หา element ที่อยู่ใน selection box
        const selected = allItems.filter((item) => {
            return (
                item.x < selectionBox.x + selectionBox.width &&
                item.x + item.width > selectionBox.x &&
                item.y < selectionBox.y + selectionBox.height &&
                item.y + item.height > selectionBox.y
            );
        });

        setSelectedIds(selected.map((i) => i.id));
        setSelectionBox(null);
        setSelectionStart(null);
        setIsPanning(false)
    };

    // ชิ้นที่ต้องขยับไปพร้อมกัน จำไว้ตั้งแต่เริ่มลาก (ลาก group ผ่านชิ้นอื่นจึงไม่ดูดชิ้นนั้นติดมา)
    const dragRef = useRef<{ id: string; x: number; y: number; starts: Map<string, { x: number; y: number }> } | null>(null);

    const handleGroupDragStart = (draggedId: string, startX: number, startY: number) => {
        recordHistory(); // ปิดขั้นก่อนหน้า ให้การลากแต่ละครั้งเป็นคนละขั้น
        const ids = new Set(selectedIds.includes(draggedId) ? selectedIds : [draggedId]);
        groups.filter((g) => ids.has(g.id)).forEach((g) =>
            getItemsInsideGroup(g, allItems).forEach((i) => ids.add(i.id))
        );
        dragRef.current = {
            id: draggedId, x: startX, y: startY,
            starts: new Map(allItems.filter((i) => ids.has(i.id)).map((i) => [i.id, { x: i.x, y: i.y }])),
        };
    };

    const handleGroupDragMove = (draggedId: string, currentX: number, currentY: number) => {
        const drag = dragRef.current;
        if (drag?.id !== draggedId || drag.starts.size < 2) return; // ชิ้นเดียว element อัปเดตตัวเองแล้ว

        const dx = currentX - drag.x;
        const dy = currentY - drag.y;
        updateItems((item) => {
            if (item.id === draggedId) return { ...item, x: currentX, y: currentY };
            const start = drag.starts.get(item.id);
            return start ? { ...item, x: start.x + dx, y: start.y + dy } : item;
        });
    };

    const handleGroupDragEnd = (draggedId: string, currentX: number, currentY: number) => {
        updateItems((item) => (item.id === draggedId ? { ...item, x: currentX, y: currentY } : item));
        handleGroupDragMove(draggedId, currentX, currentY);
        dragRef.current = null;
    };

    const handleImageUploaded = (url: string, publicId: string, naturalW: number, naturalH: number) => {
        if (!openImageId) return;

        const maxSize = 300;
        let width = naturalW;
        let height = naturalH;

        if (width > maxSize || height > maxSize) {
            const ratio = Math.min(maxSize / width, maxSize / height);
            width = width * ratio;
            height = height * ratio;
        }

        updateImage(openImageId, {
            url,
            publicId,
            width,
            height,
            status: "ready",
        });
        setOpenImageId(null);
    };

    return (
        <div className="flex flex-col h-full overflow-y-hidden z-10 w-full">
            <div className="flex flex-row w-full h-full justify-between">
                <Tools deleteSelected={deleteSelected} />
                <div 
                    ref={containerRef}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    className="bg-[#F2F2F2] flex grow relative"
                >
                <Stage 
                    width={dimensions.width} 
                    height={dimensions.height} 
                    ref={stageRef}
                    x={stagePos.x}
                    y={stagePos.y}
                    scaleX={stageScale}
                    scaleY={stageScale}
                    onClick={handleStageClick}
                    onTap={handleStageClick}
                    draggable={!selectionStart}
                    onDragEnd={(e) => {
                        // ลากตัว canvas เอง (ปุ่มกลาง/ทัช) ต้องจำตำแหน่งใหม่ ไม่งั้นซูมแล้วกระโดด
                        if (e.target === stageRef.current) setStagePos(e.target.position());
                    }}
                    onContextMenu={(e) => e.evt.preventDefault()}
                    onWheel={handleWheel}

                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                >
                    <Layer>
                        <ArrowConnector 
                            selectedArrowId={selectedArrowId}
                            onSelectArrow={handleSelectArrow}
                            draggingArrowId={draggingArrowId} allItems={allItems} arrows={arrows} onConnectHead={onConnectHead} onDelete={deleteArrow} draggingArrow={draggingArrow} parentBoardId={parentBoardId}
                         />
                        {/* Selection Box */}
                        {selectionBox && selectionBox.width > 5 && (
                            <Rect
                                x={selectionBox.x}
                                y={selectionBox.y}
                                width={selectionBox.width}
                                height={selectionBox.height}
                                fill="rgba(74, 144, 217, 0.1)"
                                stroke="#4A90D9"
                                strokeWidth={1}
                                dash={[4, 2]}
                                listening={false}
                            />
                        )}
                        {versions.slice(0, 1).map((version) => (
                            <React.Fragment key={version.id}>
                                    <GroupElement
                                        groups={groups}
                                        selectedGroupId={selectedGroupId}
                                        selectedIds={selectedIds}
                                        parentBoardId={parentBoardId}
                                        allItems={allItems}
                                        updateGroup={updateGroup}
                                        selectGroup={selectGroup}
                                        setSelectedGroupId={setSelectedGroupId}
                                        onDragStart={handleGroupDragStart}
                                        onDragMove_group={handleGroupDragMove}
                                        onDragEnd={handleGroupDragEnd}
                                        onSelect={clearSelection}
                                    />
                                <Note 
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId} 
                                    updateNote={updateNote} 
                                    notes={notes} 
                                    selectedNoteId={selectedNoteId} 
                                    setSelectedNoteId={setSelectedNoteId} 
                                    selectNote={selectNote} />
                                <Link 
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId} 
                                    updateLink={updateLink} 
                                    links={links} selectedLinkId={selectedLinkId} setSelectedLinkId={setSelectedLinkId} onSelect={clearSelection}/>
                                <Board 
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId} 
                                    updateBoard={updateBoard} 
                                    board={board} 
                                    selectedBoardId={selectedBoardId} 
                                    setSelectedBoardId={setSelectedBoardId} 
                                    startEditBoardTitle={startEditBoardTitle} 
                                    versionId={version.id}
                                    onSelect={clearSelection}
                                />
                                    
                                <HeaderText
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateText={updateHeaderText}
                                    texts={headerTexts}
                                    selectedTextId={selectedHeaderTextId}
                                    setSelectedTextId={setSelectedHeaderTextId}
                                    selectText={selectHeaderText}
                                />
                                <ColorCard
                                    cards={colorCards}
                                    selectedCardId={selectedCardId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateCard={updateCard}
                                    selectCard={selectCard}
                                    setSelectedCardId={setSelectedCardId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenColorPicker={openColorPicker}
                                    onEditCaption={openCaptionEdit}
                                />
                                <DocumentIcon
                                    documents={documents}
                                    selectedDocId={selectedDocId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateDoc={updateDoc}
                                    selectDoc={selectDoc}
                                    setSelectedDocId={setSelectedDocId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenDoc={setOpenDocId}
                                />
                                <SketchIcon
                                    sketches={sketches}
                                    selectedSketchId={selectedSketchId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateSketch={updateSketch}
                                    selectSketch={selectSketch}
                                    setSelectedSketchId={setSelectedSketchId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenSketch={setOpenSketchId}
                                />
                                <VideoIcon
                                    videos={videos}
                                    selectedVideoId={selectedVideoId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateVideo={updateVideo}
                                    selectVideo={selectVideo}
                                    setSelectedVideoId={setSelectedVideoId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenVideo={setOpenVideoId}
                                    onSelect={clearSelection}
                                />
                                <CommentIcon
                                    comments={comments}
                                    selectedCommentId={selectedCommentId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateComment={updateComment}
                                    selectComment={selectComment}
                                    setSelectedCommentId={setSelectedCommentId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenComment={setOpenCommentId}
                                    onSelect={clearSelection}
                                />
                                <AudioElement
                                    audios={audios}
                                    selectedAudioId={selectedAudioId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateAudio={updateAudio}
                                    selectAudio={selectAudio}
                                    setSelectedAudioId={setSelectedAudioId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenAudio={setOpenAudioId}
                                    onSelect={clearSelection}
                                    audioPlayer={audioPlayer}
                                />
                                <DrawElement
                                    draws={draws}
                                    selectedDrawId={selectedDrawId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateDraw={updateDraw}
                                    selectDraw={selectDraw}
                                    setSelectedDrawId={setSelectedDrawId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    onOpenDraw={setOpenDrawId}
                                    onSelect={clearSelection}
                                />
                                <ImageElement
                                    images={images}
                                    selectedImageId={selectedImageId}
                                    selectedIds={selectedIds}
                                    parentBoardId={parentBoardId}
                                    updateImage={updateImage}
                                    selectImage={selectImage}
                                    setSelectedImageId={setSelectedImageId}
                                    onDragStart={handleGroupDragStart}
                                    onDragMove_group={handleGroupDragMove}
                                    onDragEnd={handleGroupDragEnd}
                                    // onOpenImage={setOpenImageId}
                                    onSelect={clearSelection}
                                    onViewImage={setViewImageId}
                                    onOpenImage={(id) => {
                                        const image = images.find((i) => i.id === id);
                                        if (image?.status === "ready") {
                                            setViewImageId(id);    // ← ถ้ามีรูปแล้ว เปิด viewer
                                        } else {
                                            setOpenImageId(id);   // ← ถ้าไม่มี เปิด uploader
                                        }
                                    }}
                                />
                            </React.Fragment>
                        ))}
                    </Layer>
                </Stage>

                {groups.map((g) => {
                    if (!g.isEditingTitle) return null;
                    const stage = stageRef.current;
                    const scaleX = stage?.scaleX() ?? 1;
                    const posX = stage?.position().x ?? 0;
                    const posY = stage?.position().y ?? 0;

                    return (
                        <input
                            key={g.id}
                            autoFocus
                            value={g.title}
                            onChange={(e) => updateGroup(g.id, { title: e.target.value })}
                            onBlur={() => updateGroup(g.id, { isEditingTitle: false })}
                            onKeyDown={(e) => e.key === "Enter" && updateGroup(g.id, { isEditingTitle: false })}
                            style={{
                                position: "absolute",
                                left: posX + g.x * scaleX + 10,
                                top: posY + g.y * (stage?.scaleY() ?? 1) + 4,
                                width: (g.width - 20) * scaleX,
                                height: 18,
                                background: "transparent",
                                border: "none",
                                outline: "none",
                                fontSize: 12 * scaleX,
                                fontWeight: 600,
                                color: "#ffffff",
                                zIndex: 300,
                            }}
                        />
                    );
                })}

                {notes.map((note) => note.isEditing && (
                    <textarea
                        key={note.id}
                        value={note.text}
                        onChange={(e) => updateText(note.id, e.target.value)}
                        onBlur={() => stopEdit(note.id)}
                        style={getTextareaStyleBase(note) as React.CSSProperties}
                    />
                ))}

                {headerTexts.map((text) => text.isEditing && (
                    <textarea
                        key={text.id}
                        value={text.text}
                        onChange={(e) => updateHeaderTextContent(text.id, e.target.value)}
                        onBlur={() => stopEditHeaderText(text.id)}
                        style={getTextareaStyleBase(text, "header") as React.CSSProperties}
                    />
                ))}

                {links.map((link) =>
                    link.isEditing && (
                        <textarea
                            key={link.id}
                            autoFocus
                            value={link.text}
                            onChange={(e) => updateTextLink(link.id, e.target.value)}
                            onBlur={() => stopEditLink(link.id, link.text)}
                            style={{...getTextareaStyleBase(link) as React.CSSProperties,
                                marginTop: link.previewImage ? link.height * 0.6 : 0
                            }}
                        />
                    )
                )}

                {board.map((b) =>
                    b.isEditingTitle && (
                        <input
                            key={b.id}
                            autoFocus
                            value={b.title}
                            onChange={(e) => updateBoardTitle(b.id, e.target.value)}
                            onBlur={() => stopEditBoardTitle(b.id)}
                            onKeyDown={(e) => e.key === "Enter" && stopEditBoardTitle(b.id)}
                            style={{
                                position: "absolute",
                                left: stageRef.current ? stageRef.current.position().x + b.x * stageRef.current.scaleX() : b.x,
                                top: stageRef.current ? stageRef.current.position().y + b.y * stageRef.current.scaleY() - 28 : b.y - 28,
                                width: b.width * (stageRef.current?.scaleX() || 1),
                                background: "transparent",
                                border: "none",
                                borderBottom: "1px solid #aaa",
                                outline: "none",
                                fontSize: 13,
                                fontWeight: 600,
                            }}
                        />
                    )
                )}

                {/* ColorPicker popup */}
                {colorPickerPos && (
                    <div style={{ position: "absolute", left: colorPickerPos.x, top: colorPickerPos.y, zIndex: 100 }}>
                        <ColorPicker
                            color={colorCards.find((c) => c.id === colorPickerTargetId)?.color || "#ffffff"}
                            onChange={handleColorChange}
                            onClose={() => setColorPickerPos(null)}
                        />
                    </div>
                )}

                {/* Caption input */}
                {colorCards.map((card) => {
                    if (!card.isEditingCaption) return null;
                    const stage = stageRef.current;
                    const scaleX = stage?.scaleX() ?? 1;
                    const scaleY = stage?.scaleY() ?? 1;
                    const posX = stage?.position().x ?? 0;
                    const posY = stage?.position().y ?? 0;

                    return (
                        <input
                            key={card.id}
                            autoFocus
                            value={card.caption}
                            onChange={(e) => updateCard(card.id, { caption: e.target.value })}
                            onBlur={() => updateCard(card.id, { isEditingCaption: false })}
                            onKeyDown={(e) => e.key === "Enter" && updateCard(card.id, { isEditingCaption: false })}
                            style={{
                                position: "absolute",
                                left: posX + card.x * scaleX,
                                top: posY + (card.y + card.height) * scaleY,
                                width: card.width * scaleX,
                                height: 40 * scaleY,
                                background: "white",
                                border: "none",
                                outline: "none",
                                fontSize: 12 * scaleX,
                                padding: "0 10px",
                                zIndex: 200,
                                borderRadius: "5px",
                            }}
                        />
                    );
                })}

                {openDocId && (
                    <DocumentEditor
                        doc={documents.find((d) => d.id === openDocId)!}
                        onClose={() => setOpenDocId(null)}
                        onUpdate={updateDoc}
                    />
                )}

                {openSketchId && (
                    <SketchEditor
                        sketchId={openSketchId}
                        initialData={sketches.find((s) => s.id === openSketchId)?.thumbnail ?? null}
                        onSave={handleSketchSave}
                        onCancel={() => setOpenSketchId(null)}
                    />
                )}

                {openVideoId && (() => {
                    const video = videos.find((v) => v.id === openVideoId);
                    if (!video) return null;

                    if (video.status === "ready" && video.playbackId) {
                        return (
                            <VideoPlayer
                                playbackId={video.playbackId}
                                onClose={() => setOpenVideoId(null)}
                            />
                        );
                    }

                    return (
                        <VideoUploader
                            onStartUpload={() => updateVideo(openVideoId!, { status: "uploading" })}
                            onReady={(uploadId, playbackId, thumbnailUrl) => {
                                updateVideo(openVideoId, {
                                    uploadId,
                                    playbackId,
                                    thumbnailUrl,
                                    status: "ready",
                                });
                                setOpenVideoId(null);
                            }}
                            onClose={() => {
                                const video = videos.find((v) => v.id === openVideoId);
                                if (video?.status === "idle" || video?.status === "error") {
                                    setVideos((prev) => prev.filter((v) => v.id !== openVideoId));
                                }
                                setOpenVideoId(null);
                            }}
                        />
                    );
                })()}

                {openCommentId && (() => {
                    const comment = comments.find((c) => c.id === openCommentId);
                    if (!comment) return null;
                    return (
                        <CommentPanel
                            comment={comment}
                            currentUser={{
                                name: session?.name || "Anonymous",
                                avatar: session?.image || undefined,
                            }}
                            onUpdate={updateComment}
                            onClose={() => {
                                // ถ้ายังไม่ได้พิมพ์อะไรเลยให้ลบทิ้ง
                                if (!comment.text) deleteComment(comment.id);
                                else setOpenCommentId(null);
                            }}
                            onDelete={deleteComment}
                        />
                    );
                })()}

                {openAudioId && (() => {
                    const audio = audios.find((a) => a.id === openAudioId);
                    if (!audio) return null;
                    return (
                        <AudioPanel
                            audio={audio}
                            onUpdate={updateAudio}
                            onClose={() => {
                                if (audio.status === "idle") {
                                    setAudios((prev) => prev.filter((a) => a.id !== openAudioId));
                                }
                                setOpenAudioId(null);
                            }}
                            audioPlayer={audioPlayer}
                        />
                    );
                })()}

                {openDrawId && (() => {
                    const draw = draws.find((d) => d.id === openDrawId);
                    if (!draw) return null;
                    return (
                        <DrawEditor
                            draw={draw}
                            onUpdate={updateDraw}
                            onClose={() => setOpenDrawId(null)}
                        />
                    );
                })()}

                {openImageId && (() => {
                    const image = images.find((i) => i.id === openImageId);
                    if (!image) return null;
                    if (image.status === "ready") return null; // ไม่เปิด uploader ถ้ามีรูปแล้ว

                    return (
                        <ImageUploader
                            onStartUpload={() => updateImage(openImageId, { status: "uploading" })}
                            onUploaded={handleImageUploaded}
                            onClose={() => {
                                if (image.status === "idle") {
                                    setImages((prev) => prev.filter((i) => i.id !== openImageId));
                                }
                                setOpenImageId(null);
                            }}
                        />
                    );
                })()}

                {viewImageId && (() => {
                    const image = images.find((i) => i.id === viewImageId);
                    if (!image?.url) return null;
                    return (
                        <ImageViewer
                            url={image.url}
                            onClose={() => setViewImageId(null)}
                        />
                    );
                })()}

                </div>
                <Menu
                    updateVersionData={updateVersionData}
                    versionContent={versionContent}
                    undo={handleUndo}   // ← เปลี่ยน
                    redo={handleRedo}   // ← เปลี่ยน
                    canUndo={history.canUndo}
                    canRedo={history.canRedo}
                    // onSave={() => handleSaveVersion(versions[0]?.id)} // ← ส่ง handler ไป
                />
            </div>
        </div>
    )
}

export default Design