import React, { useState, useRef, useEffect, useCallback, useMemo, useDeferredValue } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Trash2,
  FileEdit,
  Bold,
  Search,
  Check,
  X,
  Copy,
  Maximize2,
  Minimize2,
  Folder as FolderIcon,
  FolderPlus,
  FolderOpen,
  Pin,
  Edit2,
  ChevronDown,
  ChevronLeft,
  Layers,
  ArrowRight,
  ArrowUpDown,
  PanelRight,
} from 'lucide-react';
import { ActiveStudyTarget, NoteItem, NoteFolder, StudyFile, StickyNoteItem, formatDisplayDate } from '../types';
import {
  NotesOverview,
  NoteSortOption,
  NOTE_SORT_OPTIONS,
  NOTES_SORT_STORAGE_KEY,
  getNoteTimestamp,
} from './NotesOverview';
import { ImageZoomLightbox } from './ImageZoomLightbox';
import { extractCleanHtmlFromClipboard, insertCleanHtmlAtCursor, htmlToCleanPlainText, normalizeStickyContentToHtml } from '../utils/richPaste';
import {
  upgradeIosEmojisInElement,
  upgradeIosEmojisInHtml,
  stripIosEmojiImgs,
  hasNonEmojiImage,
} from '../utils/iosEmoji';
import {
  normalizePersianSearchText,
  analyzeSearchMatch,
  extractMatchingExcerpts,
  HighlightedText,
  SearchMatchAnalysis,
} from '../utils/searchHighlight';

export interface NotesViewProps {
  notes: NoteItem[];
  onAddNote: (note: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateNote: (id: string, title: string, content: string, extra?: Partial<NoteItem>) => void;
  onDeleteNote: (id: string) => void;
  studyFiles?: StudyFile[];
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  onUpdateStickyNote?: (fileId: string, stickyNote: StickyNoteItem) => void;
  onDeleteStickyNote?: (fileId: string, stickyNoteId: string) => void;
  onTriggerNewFile?: () => void;
  initialNoteId?: string | null;
  onActiveStudyTargetChange?: (target: ActiveStudyTarget | null) => void;
}

const FOLDERS_STORAGE_KEY = 'study_workspace_folders';

// Initial hierarchical folders (empty - user creates custom categories)
const DEFAULT_FOLDERS: NoteFolder[] = [];

const FOLDER_COLORS = [
  { name: 'آبی', value: '#2563eb' },
  { name: 'سبز', value: '#16a34a' },
  { name: 'نارنجی', value: '#ea580c' },
  { name: 'بنفش', value: '#7c3aed' },
  { name: 'قرمز', value: '#dc2626' },
  { name: 'فیروزه‌ای', value: '#0891b2' },
  { name: 'خاکستری', value: '#525252' },
];

// Preset Text Colors (فقط مشکی، آبی، سبز، قرمز)
const TEXT_COLORS = [
  { label: 'مشکی', value: '#171717' },
  { label: 'آبی', value: '#2563eb' },
  { label: 'سبز', value: '#16a34a' },
  { label: 'قرمز', value: '#dc2626' },
];

function rgbToHex(color: string): string {
  if (!color) return '';
  if (color.startsWith('#')) return color.toLowerCase();
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!match) return color.toLowerCase();
  const toHex = (n: string) => Number(n).toString(16).padStart(2, '0');
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`.toLowerCase();
}

/**
 * Optimizes and compresses image to lightweight base64 Data URL
 */
function compressImage(file: File, maxWidth = 1200, maxHeight = 1200, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getPreviewText(content: string) {
  if (!content) return 'بدون متن...';
  const cleanContent = stripIosEmojiImgs(content);
  const hasImage = hasNonEmojiImage(cleanContent);
  const text = cleanContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text && hasImage) return '📷 شامل تصویر';
  if (hasImage) return `📷 ${text}`;
  return text || 'بدون متن...';
}

/**
 * Recursive tree node interface
 */
interface FolderNode extends NoteFolder {
  children: FolderNode[];
}

function buildFolderTree(folders: NoteFolder[]): FolderNode[] {
  const map = new Map<string, FolderNode>();
  const roots: FolderNode[] = [];

  folders.forEach((f) => {
    map.set(f.id, { ...f, children: [] });
  });

  folders.forEach((f) => {
    const node = map.get(f.id)!;
    if (f.parentId && map.has(f.parentId)) {
      map.get(f.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
}

function getFolderAndDescendantIds(folderId: string, folders: NoteFolder[]): string[] {
  const result: string[] = [folderId];
  const queue: string[] = [folderId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const children = folders.filter((f) => f.parentId === curr);
    children.forEach((c) => {
      result.push(c.id);
      queue.push(c.id);
    });
  }

  return result;
}

function getFolderPath(folderId: string | undefined, folders: NoteFolder[]): NoteFolder[] {
  if (!folderId) return [];
  const path: NoteFolder[] = [];
  let curr: NoteFolder | undefined = folders.find((f) => f.id === folderId);
  while (curr) {
    path.unshift(curr);
    const parentId = curr.parentId;
    curr = parentId ? folders.find((f) => f.id === parentId) : undefined;
  }
  return path;
}

const NotesViewComponent: React.FC<NotesViewProps> = ({
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  studyFiles,
  onOpenFileAtPage,
  onUpdateStickyNote,
  onDeleteStickyNote,
  onTriggerNewFile,
  initialNoteId,
  onActiveStudyTargetChange,
}) => {
  // View mode: 'overview' (default dual-column review) or 'editor' (standalone note editing)
  const [viewMode, setViewMode] = useState<'overview' | 'editor'>('overview');

  useEffect(() => {
    if (initialNoteId) {
      setSelectedNoteId(initialNoteId);
      setIsCreatingNew(false);
      setViewMode('editor');
    }
  }, [initialNoteId]);

  // Folders State
  const [folders, setFolders] = useState<NoteFolder[]>(() => {
    try {
      const saved = localStorage.getItem(FOLDERS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return DEFAULT_FOLDERS;
  });

  // Expanded folders in the hierarchical tree
  const [expandedFolderIds, setExpandedFolderIds] = useState<Record<string, boolean>>({});

  // Toggle folder filter popover visibility inside the notes index
  const [isFolderTreeOpen, setIsFolderTreeOpen] = useState(false);
  const folderTreePopoverRef = useRef<HTMLDivElement>(null);

  // Toggle slim notes list sidebar visibility in editor view
  const [isListSidebarOpen, setIsListSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return false;
    return true;
  });

  // Auto-select newly created note once parent updates `notes`
  const pendingSelectNewestRef = useRef(false);

  // Selected folder filter: 'all' | 'uncategorized' | folderId
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    notes.length > 0 ? notes[0].id : null
  );
  const [isCreatingNew, setIsCreatingNew] = useState(notes.length === 0);
  const [newTitle, setNewTitle] = useState('');
  const [newFolderId, setNewFolderId] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sort State persisted in localStorage (مرتب‌سازی بر اساس جدیدترین، آخرین ویرایش، قدیمی‌ترین و الفبا)
  const [sortBy, setSortBy] = useState<NoteSortOption>(() => {
    try {
      const saved = localStorage.getItem(NOTES_SORT_STORAGE_KEY);
      if (saved && saved in NOTE_SORT_OPTIONS) return saved as NoteSortOption;
    } catch {}
    return 'newest';
  });
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const sortDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_SORT_STORAGE_KEY, sortBy);
    } catch {}
  }, [sortBy]);

  // Close sort dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
        setIsSortDropdownOpen(false);
      }
    };
    if (isSortDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isSortDropdownOpen]);

  // Folder Management Modal State
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<NoteFolder | null>(null);
  const [parentFolderIdInput, setParentFolderIdInput] = useState<string | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderColorInput, setFolderColorInput] = useState(FOLDER_COLORS[0].value);
  const [assignCreatedFolderToNote, setAssignCreatedFolderToNote] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<NoteFolder | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<NoteItem | null>(null);

  // Note Folder Selector Dropdown in Editor
  const [isNoteFolderDropdownOpen, setIsNoteFolderDropdownOpen] = useState(false);
  const noteFolderDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        noteFolderDropdownRef.current &&
        !noteFolderDropdownRef.current.contains(e.target as Node)
      ) {
        setIsNoteFolderDropdownOpen(false);
      }
    };
    if (isNoteFolderDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isNoteFolderDropdownOpen]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        folderTreePopoverRef.current &&
        !folderTreePopoverRef.current.contains(e.target as Node)
      ) {
        setIsFolderTreeOpen(false);
      }
    };
    if (isFolderTreeOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isFolderTreeOpen]);

  useEffect(() => {
    if (!isFolderModalOpen && !isNoteFolderDropdownOpen && !isFolderTreeOpen && !folderToDelete) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (folderToDelete) {
        setFolderToDelete(null);
        return;
      }
      if (isFolderModalOpen) {
        setIsFolderModalOpen(false);
        setEditingFolder(null);
        setParentFolderIdInput(null);
        setAssignCreatedFolderToNote(false);
        return;
      }
      if (isNoteFolderDropdownOpen) {
        setIsNoteFolderDropdownOpen(false);
      }
      if (isFolderTreeOpen) {
        setIsFolderTreeOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isFolderModalOpen, isNoteFolderDropdownOpen, isFolderTreeOpen, folderToDelete]);

  // Formatting active state (Bold & Text Color)
  const [isBoldActive, setIsBoldActive] = useState(false);
  const [activeTextColor, setActiveTextColor] = useState('#171717');
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);

  // References to contentEditable elements
  const activeEditorRef = useRef<HTMLDivElement>(null);
  const newEditorRef = useRef<HTMLDivElement>(null);
  const lastSavedContentRef = useRef<string>('');

  const activeNote = notes.find((n) => n.id === selectedNoteId);

  useEffect(() => {
    if (!onActiveStudyTargetChange) return;
    if (viewMode !== 'editor') return;

    if (activeNote) {
      const noteLabel = `یادداشت: ${activeNote.title || 'بدون عنوان'}`;
      onActiveStudyTargetChange({
        key: `note:${activeNote.id}`,
        kind: 'note',
        title: noteLabel,
        fileName: activeNote.attachedFileName || noteLabel,
      });
    } else if (isCreatingNew) {
      const draftLabel = `یادداشت: ${newTitle.trim() || 'یادداشت جدید'}`;
      onActiveStudyTargetChange({
        key: 'note:new',
        kind: 'note',
        title: draftLabel,
        fileName: draftLabel,
      });
    } else {
      onActiveStudyTargetChange(null);
    }
  }, [viewMode, activeNote, isCreatingNew, newTitle, onActiveStudyTargetChange]);

  useEffect(() => {
    return () => {
      onActiveStudyTargetChange?.(null);
    };
  }, [onActiveStudyTargetChange]);

  // Save folders to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
    } catch (e) {
      console.warn('Failed to save folders:', e);
    }
  }, [folders]);

  // Listen for data restoration events from Settings or another window
  useEffect(() => {
    const handleRestoreEvent = (e?: any) => {
      try {
        const saved = localStorage.getItem(FOLDERS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setFolders(parsed);
            return;
          }
        }
        if (e?.detail?.folders && Array.isArray(e.detail.folders) && e.detail.folders.length > 0) {
          setFolders(e.detail.folders);
        }
      } catch {}
    };

    window.addEventListener('study_workspace_data_restored', handleRestoreEvent);
    window.addEventListener('storage', handleRestoreEvent);
    return () => {
      window.removeEventListener('study_workspace_data_restored', handleRestoreEvent);
      window.removeEventListener('storage', handleRestoreEvent);
    };
  }, []);

  // Automatic category reconciliation: Ensures any note with a category name or folderId
  // is permanently linked to an existing folder in `folders` so categories are NEVER lost.
  useEffect(() => {
    if (!notes || notes.length === 0) return;

    let hasChanges = false;
    const currentFolders = [...folders];
    const folderIdSet = new Set(currentFolders.map((f) => f.id));
    const folderNameSet = new Map<string, NoteFolder>();
    currentFolders.forEach((f) => {
      if (f.name) folderNameSet.set(f.name.trim().toLowerCase(), f);
    });

    const FOLDER_PALETTE = ['#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#dc2626', '#0891b2', '#059669', '#d97706'];
    let paletteIdx = currentFolders.length;

    notes.forEach((note) => {
      if (note.category && typeof note.category === 'string' && note.category.trim()) {
        const catName = note.category.trim();
        const existingByName = folderNameSet.get(catName.toLowerCase());
        const existingById = note.folderId ? folderIdSet.has(note.folderId) : false;
        if (!existingByName && !existingById) {
          const newId = note.folderId || `f-auto-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          const newFolder: NoteFolder = {
            id: newId,
            name: catName,
            color: FOLDER_PALETTE[paletteIdx % FOLDER_PALETTE.length],
            createdAt: note.createdAt || new Date().toISOString(),
          };
          paletteIdx++;
          currentFolders.push(newFolder);
          folderIdSet.add(newId);
          folderNameSet.set(catName.toLowerCase(), newFolder);
          hasChanges = true;
        }
      } else if (note.folderId && !folderIdSet.has(note.folderId)) {
        const fallbackName = `دسته‌بندی ${currentFolders.length + 1}`;
        const newFolder: NoteFolder = {
          id: note.folderId,
          name: fallbackName,
          color: FOLDER_PALETTE[paletteIdx % FOLDER_PALETTE.length],
          createdAt: note.createdAt || new Date().toISOString(),
        };
        paletteIdx++;
        currentFolders.push(newFolder);
        folderIdSet.add(note.folderId);
        folderNameSet.set(fallbackName.toLowerCase(), newFolder);
        hasChanges = true;
      }
    });

    if (hasChanges) {
      setFolders(currentFolders);
      try {
        localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(currentFolders));
      } catch {}
    }
  }, [notes, folders]);

  // Synchronize active note content when note switches
  useEffect(() => {
    if (activeNote && activeEditorRef.current) {
      const normalizedHtml = normalizeStickyContentToHtml(activeNote.content || '');
      const currentCleanHtml = stripIosEmojiImgs(activeEditorRef.current.innerHTML);
      if (currentCleanHtml !== normalizedHtml) {
        activeEditorRef.current.innerHTML = normalizedHtml;
        upgradeIosEmojisInElement(activeEditorRef.current, { allowInsideEditable: true });
        lastSavedContentRef.current = normalizedHtml;
      } else if (!activeEditorRef.current.querySelector('img[data-ios-emoji="true"]')) {
        upgradeIosEmojisInElement(activeEditorRef.current, { allowInsideEditable: true });
      }
    }
  }, [selectedNoteId, activeNote?.id]);

  const syncFormattingState = useCallback(() => {
    try {
      const editor = isCreatingNew ? newEditorRef.current : activeEditorRef.current;
      const sel = window.getSelection();
      if (!editor || !sel || sel.rangeCount === 0 || !editor.contains(sel.anchorNode)) {
        return;
      }
      setIsBoldActive(document.queryCommandState('bold'));
      const rawColor = document.queryCommandValue('foreColor');
      if (rawColor) {
        setActiveTextColor(rgbToHex(String(rawColor)) || '#171717');
      }
    } catch {}
  }, [isCreatingNew]);

  useEffect(() => {
    document.addEventListener('selectionchange', syncFormattingState);
    return () => document.removeEventListener('selectionchange', syncFormattingState);
  }, [syncFormattingState]);

  // Execute standard formatting command
  const executeCommand = useCallback((command: string, value: string | undefined = undefined) => {
    const editor = isCreatingNew ? newEditorRef.current : activeEditorRef.current;
    if (editor && document.activeElement !== editor) {
      editor.focus();
    }
    document.execCommand(command, false, value);
    syncFormattingState();
    if (!isCreatingNew && activeNote && activeEditorRef.current) {
      const updatedHtml = stripIosEmojiImgs(activeEditorRef.current.innerHTML);
      lastSavedContentRef.current = updatedHtml;
      onUpdateNote(activeNote.id, activeNote.title, updatedHtml);
    }
  }, [isCreatingNew, activeNote, onUpdateNote, syncFormattingState]);

  // Insert image safely into editor at current selection or at the end
  const insertImageIntoEditor = useCallback((src: string, alt = 'تصویر یادداشت') => {
    const editor = isCreatingNew ? newEditorRef.current : activeEditorRef.current;
    if (!editor) return;

    editor.focus();
    const imgHtml = `<div class="my-3 text-center"><img src="${src}" alt="${alt}" class="max-w-full inline-block rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-sm max-h-[500px] object-contain cursor-zoom-in hover:ring-2 hover:ring-neutral-400" /><br/></div><p><br></p>`;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      document.execCommand('insertHTML', false, imgHtml);
    } else {
      editor.innerHTML += imgHtml;
    }

    if (!isCreatingNew && activeNote) {
      const updatedHtml = stripIosEmojiImgs(editor.innerHTML);
      lastSavedContentRef.current = updatedHtml;
      onUpdateNote(activeNote.id, activeNote.title, updatedHtml);
    }
  }, [isCreatingNew, activeNote, onUpdateNote]);

  // Open ImageZoomLightbox when clicking an image inside the rich-text editor
  const handleEditorImageClick = useCallback((e: React.MouseEvent<HTMLDivElement>, title?: string) => {
    const target = e.target as HTMLElement | null;
    if (!target || target.tagName !== 'IMG' || target.getAttribute('data-ios-emoji') === 'true') return;

    e.preventDefault();
    e.stopPropagation();

    const imgs = Array.from(e.currentTarget.querySelectorAll('img:not([data-ios-emoji="true"])'));
    const srcs = imgs.map((img) => img.getAttribute('src') || (img as HTMLImageElement).src).filter(Boolean);
    const clickedIndex = imgs.indexOf(target as HTMLImageElement);

    if (srcs.length > 0) {
      setLightboxState({
        images: srcs,
        index: clickedIndex >= 0 ? clickedIndex : 0,
        title: title || 'تصویر یادداشت',
      });
    }
  }, []);

  // Handle drag and drop image directly onto editor
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        try {
          const base64 = await compressImage(file);
          insertImageIntoEditor(base64, file.name);
        } catch (err) {
          console.error('Failed to process dropped image:', err);
        }
      }
    }
  };

  // Handle Ctrl+V image, ChatGPT Markdown/HTML tables, and rich text paste directly into editor
  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    const plainText = e.clipboardData?.getData('text/plain') || '';
    const htmlData = e.clipboardData?.getData('text/html') || '';

    if (items && !plainText && !htmlData) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          e.preventDefault();
          const file = items[i].getAsFile();
          if (file) {
            try {
              const base64 = await compressImage(file);
              insertImageIntoEditor(base64, 'تصویر پیست‌شده');
            } catch (err) {
              console.error('Failed to process pasted image:', err);
            }
          }
          return;
        }
      }
    }

    const pasted = extractCleanHtmlFromClipboard(e.clipboardData);
    if (pasted && pasted.html) {
      e.preventDefault();
      const upgradedHtml = upgradeIosEmojisInHtml(pasted.html);
      insertCleanHtmlAtCursor(e.currentTarget, upgradedHtml, pasted.isInline);
      if (!isCreatingNew && activeNote && activeEditorRef.current) {
        const html = stripIosEmojiImgs(activeEditorRef.current.innerHTML);
        lastSavedContentRef.current = html;
        onUpdateNote(activeNote.id, activeNote.title, html);
      }
      return;
    }

    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          e.preventDefault();
          const file = items[i].getAsFile();
          if (file) {
            try {
              const base64 = await compressImage(file);
              insertImageIntoEditor(base64, 'تصویر پیست‌شده');
            } catch (err) {
              console.error('Failed to process pasted image:', err);
            }
          }
          return;
        }
      }
    }
  };

  // Content change handler for active note
  const handleActiveContentInput = () => {
    if (!activeNote || !activeEditorRef.current) return;
    const html = stripIosEmojiImgs(activeEditorRef.current.innerHTML);
    lastSavedContentRef.current = html;
    onUpdateNote(activeNote.id, activeNote.title, html);
  };

  // Title change handler for active note
  const handleActiveTitleChange = (newTitleText: string) => {
    if (!activeNote) return;
    const currentHtml = activeEditorRef.current
      ? stripIosEmojiImgs(activeEditorRef.current.innerHTML)
      : activeNote.content;
    onUpdateNote(activeNote.id, newTitleText, currentHtml);
  };

  // Change folder of active note
  const handleAssignFolder = (folderId: string | undefined) => {
    if (!activeNote) return;
    const targetFolder = folderId ? folders.find((f) => f.id === folderId) : undefined;
    onUpdateNote(activeNote.id, activeNote.title, activeNote.content, {
      folderId,
      category: targetFolder?.name,
    });
    setIsNoteFolderDropdownOpen(false);
  };

  // Toggle pin status of active note
  const handleTogglePin = (noteId: string, currentPinned?: boolean) => {
    const targetNote = notes.find((n) => n.id === noteId);
    if (!targetNote) return;
    onUpdateNote(targetNote.id, targetNote.title, targetNote.content, {
      isPinned: !currentPinned,
    });
  };

  // Auto-select newly added note right after creation
  useEffect(() => {
    if (pendingSelectNewestRef.current && notes.length > 0) {
      pendingSelectNewestRef.current = false;
      setSelectedNoteId(notes[0].id);
      setIsCreatingNew(false);
    }
  }, [notes]);

  // Submit new note creation
  const handleCreateSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const content = stripIosEmojiImgs(newEditorRef.current?.innerHTML || '');
    if (!newTitle.trim() && !content.trim()) return;

    const targetFolderId =
      newFolderId !== undefined
        ? newFolderId
        : selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? selectedFolderId
        : undefined;

    const targetFolder = targetFolderId ? folders.find((f) => f.id === targetFolderId) : undefined;

    pendingSelectNewestRef.current = true;
    onAddNote({
      title: newTitle.trim() || 'یادداشت بدون عنوان',
      content: content.trim(),
      folderId: targetFolderId,
      category: targetFolder?.name,
    });

    setNewTitle('');
    if (newEditorRef.current) newEditorRef.current.innerHTML = '';
    setIsCreatingNew(false);
  };

  const handleCancelCreate = () => {
    setNewTitle('');
    if (newEditorRef.current) newEditorRef.current.innerHTML = '';
    if (notes.length > 0) {
      setIsCreatingNew(false);
      if (!selectedNoteId) {
        setSelectedNoteId(notes[0].id);
      }
    } else {
      setIsCreatingNew(false);
      setViewMode('overview');
    }
  };

  const handleStartNew = () => {
    setIsCreatingNew(true);
    setSelectedNoteId(null);
    setNewTitle('');
    setNewFolderId(
      selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? selectedFolderId
        : undefined
    );
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsListSidebarOpen(false);
    }
    setTimeout(() => {
      if (newEditorRef.current) newEditorRef.current.innerHTML = '';
    }, 0);
  };

  // Copy plain text of note to clipboard
  const handleCopyNote = () => {
    const editor = isCreatingNew ? newEditorRef.current : activeEditorRef.current;
    if (!editor) return;
    const text = editor.innerText || '';
    navigator.clipboard.writeText(text);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2000);
  };

  // Save new or edited folder
  const handleSaveFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderNameInput.trim()) return;

    if (editingFolder) {
      setFolders((prev) =>
        prev.map((f) =>
          f.id === editingFolder.id
            ? {
                ...f,
                name: folderNameInput.trim(),
                parentId: parentFolderIdInput,
                color: folderColorInput,
              }
            : f
        )
      );
    } else {
      const newFolder: NoteFolder = {
        id: `f-${Date.now()}`,
        name: folderNameInput.trim(),
        parentId: parentFolderIdInput,
        color: folderColorInput,
        createdAt: new Date().toISOString(),
      };
      setFolders((prev) => [...prev, newFolder]);
      // Expand parent if added inside a parent
      if (parentFolderIdInput) {
        setExpandedFolderIds((prev) => ({ ...prev, [parentFolderIdInput]: true }));
      }

      if (assignCreatedFolderToNote) {
        if (isCreatingNew) {
          setNewFolderId(newFolder.id);
        } else if (activeNote) {
          const currentHtml = activeEditorRef.current?.innerHTML || activeNote.content;
          onUpdateNote(activeNote.id, activeNote.title, currentHtml, {
            folderId: newFolder.id,
            category: newFolder.name,
          });
        }
        setAssignCreatedFolderToNote(false);
      } else {
        setSelectedFolderId(newFolder.id);
      }
    }

    setIsFolderModalOpen(false);
    setEditingFolder(null);
    setParentFolderIdInput(null);
    setFolderNameInput('');
    setAssignCreatedFolderToNote(false);
  };

  const handleOpenCreateFolderFromNoteDropdown = () => {
    setIsNoteFolderDropdownOpen(false);
    setEditingFolder(null);
    setParentFolderIdInput(null);
    setFolderNameInput('');
    setFolderColorInput(FOLDER_COLORS[0].value);
    setAssignCreatedFolderToNote(true);
    setIsFolderModalOpen(true);
  };

  // Delete folder (opens in-app confirmation modal)
  const handleDeleteFolder = (folderId: string) => {
    const target = folders.find((f) => f.id === folderId);
    if (target) {
      setFolderToDelete(target);
    }
  };

  const handleConfirmDeleteFolder = () => {
    if (!folderToDelete) return;
    const folderId = folderToDelete.id;
    const parentId = folderToDelete.parentId || null;

    setFolders((prev) =>
      prev
        .filter((f) => f.id !== folderId)
        .map((f) => (f.parentId === folderId ? { ...f, parentId } : f))
    );

    if (selectedFolderId === folderId) {
      setSelectedFolderId('all');
    }
    setFolderToDelete(null);
  };

  const handleConfirmDeleteNote = () => {
    if (!noteToDelete) return;
    const deletedId = noteToDelete.id;
    onDeleteNote(deletedId);
    if (selectedNoteId === deletedId) {
      const remaining = notes.filter((n) => n.id !== deletedId);
      setSelectedNoteId(remaining.length > 0 ? remaining[0].id : null);
    }
    setNoteToDelete(null);
  };

  const toggleFolderExpand = (folderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedFolderIds((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  };

  // Build hierarchical tree
  const folderTree = useMemo(() => buildFolderTree(folders), [folders]);

  // Count notes per folder (including descendants)
  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: notes.length,
      uncategorized: 0,
    };
    folders.forEach((f) => {
      counts[f.id] = 0;
    });

    notes.forEach((note) => {
      if (!note.folderId) {
        counts.uncategorized++;
      } else {
        const familyIds = getFolderAndDescendantIds(note.folderId, folders);
        familyIds.forEach((id) => {
          if (counts[id] !== undefined) {
            // Note is direct child
          }
        });
        if (counts[note.folderId] !== undefined) {
          counts[note.folderId]++;
        }
      }
    });

    return counts;
  }, [notes, folders]);

  // Precompute clean plain text and normalized search strings once per notes/folders change
  const noteSearchCache = useMemo(() => {
    const map = new Map<
      string,
      {
        cleanText: string;
        plainPreview: string;
        normTitle: string;
        normContent: string;
        searchableText: string;
      }
    >();
    for (const n of notes) {
      const cleanText = htmlToCleanPlainText(n.content || '');
      const plainPreview = getPreviewText(n.content);
      const normTitle = normalizePersianSearchText(n.title || '');
      const normContent = normalizePersianSearchText(cleanText);
      map.set(n.id, {
        cleanText,
        plainPreview,
        normTitle,
        normContent,
        searchableText: `${normTitle} ${normContent}`,
      });
    }
    return map;
  }, [notes]);

  // Filter notes by search and selected folder, with single-pass relevance & pinned notes on top
  const { filteredNotes, noteSearchMetaMap } = useMemo(() => {
    const trimmedQuery = deferredSearchQuery.trim();
    const normalizedQuery = trimmedQuery ? normalizePersianSearchText(trimmedQuery) : '';
    const queryTokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
    const metaMap = new Map<string, { matchAnalysis: SearchMatchAnalysis; excerpts: string[] }>();

    const allowedFolderIds =
      selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? getFolderAndDescendantIds(selectedFolderId, folders)
        : null;
    const targetFolder =
      selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
        ? folders.find((f) => f.id === selectedFolderId)
        : undefined;
    const targetNameLower = targetFolder?.name?.trim().toLowerCase();

    const matched = notes.filter((n) => {
      if (selectedFolderId === 'uncategorized') {
        if (n.folderId || n.category) return false;
      } else if (selectedFolderId !== 'all') {
        const matchesCategoryName =
          targetNameLower &&
          n.category &&
          n.category.trim().toLowerCase() === targetNameLower;
        const matchesFolderId = n.folderId && allowedFolderIds?.includes(n.folderId);
        if (!matchesFolderId && !matchesCategoryName) return false;
      }

      if (queryTokens.length === 0) return true;
      const cached = noteSearchCache.get(n.id);
      const searchableText = cached
        ? cached.searchableText
        : normalizePersianSearchText(`${n.title || ''} ${htmlToCleanPlainText(n.content || '')}`);
      for (let i = 0; i < queryTokens.length; i++) {
        if (!searchableText.includes(queryTokens[i])) return false;
      }
      return true;
    });

    if (queryTokens.length > 0) {
      const scored = matched.map((n) => {
        const cached = noteSearchCache.get(n.id);
        const cleanText = cached ? cached.cleanText : htmlToCleanPlainText(n.content || '');
        const matchAnalysis = analyzeSearchMatch(
          {
            title: n.title || '',
            content: cleanText,
          },
          trimmedQuery,
          cached
            ? {
                title: cached.normTitle,
                content: cached.normContent,
              }
            : undefined
        );
        const { excerpts } = extractMatchingExcerpts(cleanText || cached?.plainPreview || '', trimmedQuery, {
          maxFullTextLength: 160,
          contextBefore: 35,
          contextAfter: 65,
          maxExcerpts: 3,
        });
        metaMap.set(n.id, { matchAnalysis, excerpts });
        return { note: n, score: matchAnalysis.relevanceScore, time: getNoteTimestamp(n) };
      });

      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.note.isPinned && !b.note.isPinned) return -1;
        if (!a.note.isPinned && b.note.isPinned) return 1;
        return b.time - a.time;
      });

      return { filteredNotes: scored.map((s) => s.note), noteSearchMetaMap: metaMap };
    }

    const sortedNormal = [...matched].sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;

      const timeA = getNoteTimestamp(a);
      const timeB = getNoteTimestamp(b);

      if (sortBy === 'newest') {
        if (timeA !== timeB) return timeB - timeA;
        const idMatchA = String(a.id).match(/(\d{10,14})/);
        const idMatchB = String(b.id).match(/(\d{10,14})/);
        if (idMatchA && idMatchB && idMatchA[1] !== idMatchB[1]) {
          return Number(idMatchB[1]) - Number(idMatchA[1]);
        }
        return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
      } else if (sortBy === 'oldest') {
        if (timeA !== timeB) return timeA - timeB;
        const idMatchA = String(a.id).match(/(\d{10,14})/);
        const idMatchB = String(b.id).match(/(\d{10,14})/);
        if (idMatchA && idMatchB && idMatchA[1] !== idMatchB[1]) {
          return Number(idMatchA[1]) - Number(idMatchB[1]);
        }
        return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
      }
      return 0;
    });

    return { filteredNotes: sortedNormal, noteSearchMetaMap: metaMap };
  }, [notes, noteSearchCache, selectedFolderId, deferredSearchQuery, folders, sortBy]);

  // Current active note's folder
  const currentNoteFolder = useMemo(() => {
    if (isCreatingNew) {
      return folders.find((f) => f.id === newFolderId);
    }
    if (activeNote?.folderId) {
      return folders.find((f) => f.id === activeNote.folderId);
    }
    return undefined;
  }, [isCreatingNew, newFolderId, activeNote, folders]);

  // Current selected folder object for header display
  const activeSelectedFolder = useMemo(() => {
    if (selectedFolderId === 'all') return { name: 'همه یادداشت‌ها', color: '#171717' };
    if (selectedFolderId === 'uncategorized') return { name: 'عمومی و بدون پوشه', color: '#737373' };
    return folders.find((f) => f.id === selectedFolderId) || { name: 'پوشه', color: '#2563eb' };
  }, [selectedFolderId, folders]);

  // Active note breadcrumb path
  const noteBreadcrumbPath = useMemo(() => {
    const fId = isCreatingNew ? newFolderId : activeNote?.folderId;
    return getFolderPath(fId, folders);
  }, [isCreatingNew, newFolderId, activeNote?.folderId, folders]);

  // Recursive Tree Item Component for Folders
  const renderTreeItem = (node: FolderNode, level = 0) => {
    const isSelected = selectedFolderId === node.id;
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expandedFolderIds[node.id];
    const directCount = notes.filter((n) => n.folderId === node.id).length;

    return (
      <div key={node.id} className="select-none">
        <div
          onClick={() => setSelectedFolderId(node.id)}
          style={{ paddingRight: `${level * 16 + 10}px` }}
          className={`py-1.5 pl-2 flex items-center justify-between rounded-lg cursor-pointer group text-xs transition-colors ${
            isSelected
              ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold'
              : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white font-medium'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => toggleFolderExpand(node.id, e)}
                className={`p-0.5 rounded cursor-pointer ${
                  isSelected
                    ? 'hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950'
                    : 'hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-400 dark:text-neutral-500'
                }`}
              >
                {isExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronLeft className="w-3 h-3" />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}

            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: node.color || '#2563eb' }}
            />
            <span className="truncate">{node.name}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`font-mono text-[10px] tabular-nums ${
                isSelected ? 'text-neutral-300 dark:text-neutral-600' : 'text-neutral-400 dark:text-neutral-500'
              }`}
            >
              ({directCount})
            </span>

            {/* Quick Actions (Add Subfolder / Edit / Delete) */}
            <div className="hidden group-hover:flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingFolder(null);
                  setParentFolderIdInput(node.id);
                  setFolderNameInput('');
                  setFolderColorInput(node.color || FOLDER_COLORS[0].value);
                  setIsFolderModalOpen(true);
                }}
                className={`p-0.5 rounded cursor-pointer ${
                  isSelected
                    ? 'hover:bg-neutral-800 dark:hover:bg-neutral-200 text-neutral-200 dark:text-neutral-700'
                    : 'hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-500 dark:text-neutral-400'
                }`}
                title="افزودن زیرپوشه به این پوشه"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingFolder(node);
                  setParentFolderIdInput(node.parentId || null);
                  setFolderNameInput(node.name);
                  setFolderColorInput(node.color || FOLDER_COLORS[0].value);
                  setIsFolderModalOpen(true);
                }}
                className={`p-0.5 rounded cursor-pointer ${
                  isSelected
                    ? 'hover:bg-neutral-800 dark:hover:bg-neutral-200 text-neutral-200 dark:text-neutral-700'
                    : 'hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-500 dark:text-neutral-400'
                }`}
                title="ویرایش پوشه"
              >
                <Edit2 className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteFolder(node.id);
                }}
                className={`p-0.5 rounded cursor-pointer ${
                  isSelected
                    ? 'hover:bg-neutral-800 dark:hover:bg-neutral-200 text-neutral-200 dark:text-rose-600'
                    : 'hover:bg-neutral-200 dark:hover:bg-neutral-700 text-rose-500 dark:text-rose-400'
                }`}
                title="حذف پوشه"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Nested Sub-folders */}
        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {node.children.map((child) => renderTreeItem(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  if (viewMode === 'overview' && !isFullscreen) {
    return (
      <NotesOverview
        notes={notes}
        folders={folders}
        studyFiles={studyFiles}
        onSelectNoteToEdit={(noteId) => {
          setSelectedNoteId(noteId);
          setIsCreatingNew(false);
          setViewMode('editor');
        }}
        onStartNewNote={() => {
          handleStartNew();
          setViewMode('editor');
        }}
        onTogglePinNote={handleTogglePin}
        onDeleteNote={onDeleteNote}
        onOpenFileAtPage={onOpenFileAtPage}
        onUpdateStickyNote={onUpdateStickyNote}
        onDeleteStickyNote={onDeleteStickyNote}
        onSwitchToEditor={() => setViewMode('editor')}
        onAddFolder={(newF) => {
          const created: NoteFolder = {
            ...newF,
            id: `f-${Date.now()}`,
            createdAt: new Date().toISOString(),
          };
          setFolders((prev) => [...prev, created]);
        }}
        onUpdateFolder={(folderId, name, color, parentId) => {
          setFolders((prev) =>
            prev.map((f) =>
              f.id === folderId
                ? {
                    ...f,
                    name,
                    ...(color ? { color } : {}),
                    ...(parentId !== undefined ? { parentId } : {}),
                  }
                : f
            )
          );
        }}
        onDeleteFolder={handleDeleteFolder}
        onTriggerNewFile={onTriggerNewFile}
        onActiveStudyTargetChange={onActiveStudyTargetChange}
      />
    );
  }

  return (
    <div
      className={`h-full flex flex-col bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 overflow-hidden relative select-auto ${
        isFullscreen ? 'fixed inset-0 z-50' : ''
      }`}
    >

      {/* Unified Single-Row Top Bar (بدون تکرار دکمه‌ها و کاملاً جلو چشم) */}
      <header className="h-13 px-3 sm:px-5 border-b border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center justify-between gap-3 shrink-0 relative z-40">
        {/* Right Corner: Navigation, New Note & Folder Context */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {!isFullscreen && (
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className="px-2.5 py-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg cursor-pointer flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="بازگشت به مرور یادداشت‌ها"
            >
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              <span>مرور یادداشت‌ها</span>
            </button>
          )}

          {!isFullscreen && <span className="w-px h-4 bg-neutral-200 dark:bg-neutral-800 shrink-0" />}

          {!isFullscreen && (
            <button
              type="button"
              onClick={() => setIsListSidebarOpen((prev) => !prev)}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors shrink-0 ${
                isListSidebarOpen
                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
              title={isListSidebarOpen ? 'بستن فهرست یادداشت‌ها' : 'نمایش فهرست یادداشت‌ها'}
              aria-label="تغییر وضعیت فهرست یادداشت‌ها"
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}

          {!isCreatingNew && (
            <button
              type="button"
              onClick={handleStartNew}
              className="px-3 py-1.5 text-xs font-semibold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-black dark:hover:bg-neutral-200 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="ایجاد یادداشت جدید"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>یادداشت جدید</span>
            </button>
          )}

          {(isCreatingNew || activeNote) && !isFullscreen && (
            <span className="w-px h-4 bg-neutral-200 dark:bg-neutral-800 shrink-0" />
          )}

          {/* Folder Selector (+ Pin when editing) anchored in the corner */}
          {(isCreatingNew || activeNote) && (
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="relative" ref={noteFolderDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsNoteFolderDropdownOpen((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-100/75 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap max-w-[180px] sm:max-w-[240px]"
                  title="انتخاب دسته‌بندی یا پوشه"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentNoteFolder?.color || '#a3a3a3' }}
                  />
                  <span className="truncate text-neutral-800 dark:text-neutral-200">
                    {isCreatingNew
                      ? currentNoteFolder?.name || 'بدون دسته‌بندی (عمومی)'
                      : noteBreadcrumbPath.length > 0
                      ? noteBreadcrumbPath.map((p) => p.name).join(' / ')
                      : 'عمومی'}
                  </span>
                  <ChevronDown className="w-3 h-3 text-neutral-400 dark:text-neutral-500 shrink-0" />
                </button>

                {isNoteFolderDropdownOpen && (
                  <div className="absolute top-full mt-1.5 right-0 z-50 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-[0_18px_40px_-8px_rgba(0,0,0,0.18)] dark:shadow-[0_18px_40px_-8px_rgba(0,0,0,0.7)] rounded-2xl p-2 min-w-[235px] animate-ios-popover-open">
                    <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-neutral-100 dark:border-neutral-800">
                      <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        انتخاب دسته‌بندی
                      </span>
                      <button
                        type="button"
                        onClick={handleOpenCreateFolderFromNoteDropdown}
                        className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:text-black dark:hover:text-white flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>دسته جدید</span>
                      </button>
                    </div>

                    <div className="max-h-60 overflow-y-auto space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (isCreatingNew) {
                            setNewFolderId(undefined);
                            setIsNoteFolderDropdownOpen(false);
                          } else {
                            handleAssignFolder(undefined);
                          }
                        }}
                        className={`w-full text-right px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between cursor-pointer ${
                          (isCreatingNew ? !newFolderId : !activeNote?.folderId)
                            ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white font-bold'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <span>بدون دسته‌بندی (عمومی)</span>
                        {(isCreatingNew ? !newFolderId : !activeNote?.folderId) && (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>

                      {folders.map((f) => {
                        const path = getFolderPath(f.id, folders);
                        const isSelectedFolder = isCreatingNew
                          ? newFolderId === f.id
                          : activeNote?.folderId === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              if (isCreatingNew) {
                                setNewFolderId(f.id);
                                setIsNoteFolderDropdownOpen(false);
                              } else {
                                handleAssignFolder(f.id);
                              }
                            }}
                            className={`w-full text-right px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between cursor-pointer ${
                              isSelectedFolder
                                ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white font-bold'
                                : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60 text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: f.color || '#2563eb' }}
                              />
                              <span className="truncate">{path.map((p) => p.name).join(' › ')}</span>
                            </span>
                            {isSelectedFolder && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {!isCreatingNew && activeNote && (
                <button
                  type="button"
                  onClick={() => handleTogglePin(activeNote.id, activeNote.isPinned)}
                  className={`p-1.5 rounded-lg cursor-pointer transition-colors shrink-0 ${
                    activeNote.isPinned
                      ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100/70 dark:hover:bg-amber-950'
                      : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                  title={activeNote.isPinned ? 'برداشتن سنجاق' : 'سنجاق کردن یادداشت'}
                >
                  <Pin className={`w-3.5 h-3.5 ${activeNote.isPinned ? 'fill-amber-500' : ''}`} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Left Zone: Context-Specific Primary Actions & Focus Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isCreatingNew ? (
            <>
              <button
                type="button"
                onClick={handleCancelCreate}
                className="px-2.5 py-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => handleCreateSubmit()}
                className="px-3.5 py-1.5 bg-neutral-900 dark:bg-white hover:bg-black dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-semibold rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>ذخیره یادداشت</span>
              </button>
            </>
          ) : activeNote ? (
            <>
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500 font-mono tabular-nums hidden lg:inline px-1.5">
                {formatDisplayDate(activeNote.updatedAt || activeNote.createdAt)}
              </span>
              <button
                type="button"
                onClick={handleCopyNote}
                className="px-2.5 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg cursor-pointer flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                title="کپی متن یادداشت"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{copiedNotification ? 'کپی شد' : 'کپی'}</span>
              </button>
              <button
                type="button"
                onClick={() => setNoteToDelete(activeNote)}
                className="p-1.5 text-neutral-400 dark:text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg cursor-pointer transition-colors shrink-0"
                title="حذف یادداشت"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          ) : null}

          <span className="w-px h-4 bg-neutral-200 dark:bg-neutral-800 shrink-0" />

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg cursor-pointer transition-colors shrink-0"
            title={isFullscreen ? 'خروج از تمام‌صفحه' : 'حالت تمرکز تمام‌صفحه'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Slim Notes Index + Airy Writing Canvas */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Mobile backdrop when sidebar drawer is open */}
        {!isFullscreen && isListSidebarOpen && (
          <div
            className="fixed inset-0 bg-black/20 dark:bg-black/60 z-20 md:hidden"
            onClick={() => setIsListSidebarOpen(false)}
          />
        )}

        {/* Slim Notes Index Panel (خلوت، تخت، بدون دکمه تکراری) */}
        {!isFullscreen && isListSidebarOpen && (
          <aside className="absolute md:static inset-y-0 right-0 z-30 w-72 md:w-68 lg:w-72 border-l border-neutral-200/75 dark:border-neutral-800 bg-neutral-50/75 dark:bg-neutral-900/95 md:bg-neutral-50/50 md:dark:bg-neutral-900/60 backdrop-blur-sm md:backdrop-blur-none flex flex-col h-full shrink-0 shadow-xl md:shadow-none">
            {/* Search & Compact Filter Row */}
            <div className="p-3 space-y-2 border-b border-neutral-200/60 dark:border-neutral-800 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="جستجو..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-8 py-1.5 text-xs bg-white dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 rounded-lg focus:border-neutral-400 dark:focus:border-neutral-500 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5">
                {/* Folder Filter & Tree Popover */}
                <div className="relative min-w-0 flex-1" ref={folderTreePopoverRef}>
                  <button
                    type="button"
                    onClick={() => setIsFolderTreeOpen((prev) => !prev)}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between gap-1.5 transition-colors border ${
                      selectedFolderId !== 'all' || isFolderTreeOpen
                        ? 'bg-white dark:bg-neutral-800 border-neutral-300 dark:border-neutral-600 text-neutral-900 dark:text-white font-semibold'
                        : 'bg-white/70 dark:bg-neutral-800/70 hover:bg-white dark:hover:bg-neutral-800 border-neutral-200/70 dark:border-neutral-700/80 text-neutral-600 dark:text-neutral-300 font-medium'
                    }`}
                    title="فیلتر و مدیریت پوشه‌ها"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <FolderOpen className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                      <span className="truncate text-[11px]">{activeSelectedFolder.name}</span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-mono tabular-nums">
                        {filteredNotes.length}
                      </span>
                      <ChevronDown className="w-3 h-3 text-neutral-400 dark:text-neutral-500" />
                    </span>
                  </button>

                  {isFolderTreeOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-64 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-[0_20px_50px_-6px_rgba(0,0,0,0.2)] dark:shadow-[0_20px_50px_-6px_rgba(0,0,0,0.75)] p-2 z-50 animate-ios-popover-open">
                      <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-neutral-100 dark:border-neutral-800">
                        <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                          پوشه‌ها
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsFolderTreeOpen(false);
                            setEditingFolder(null);
                            setParentFolderIdInput(null);
                            setFolderNameInput('');
                            setFolderColorInput(FOLDER_COLORS[0].value);
                            setIsFolderModalOpen(true);
                          }}
                          className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:text-black dark:hover:text-white flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                        >
                          <FolderPlus className="w-3 h-3" />
                          <span>پوشه جدید</span>
                        </button>
                      </div>

                      <div className="max-h-64 overflow-y-auto space-y-0.5">
                        <div
                          onClick={() => {
                            setSelectedFolderId('all');
                            setIsFolderTreeOpen(false);
                          }}
                          className={`py-1.5 px-2.5 flex items-center justify-between rounded-lg cursor-pointer text-xs transition-colors ${
                            selectedFolderId === 'all'
                              ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                              : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" />
                            <span>همه یادداشت‌ها</span>
                          </span>
                          <span className="font-mono text-[10px] tabular-nums opacity-80">
                            {notes.length}
                          </span>
                        </div>

                        {folderTree.length > 0 && (
                          <div className="pt-0.5 space-y-0.5">
                            {folderTree.map((node) => renderTreeItem(node, 0))}
                          </div>
                        )}

                        <div
                          onClick={() => {
                            setSelectedFolderId('uncategorized');
                            setIsFolderTreeOpen(false);
                          }}
                          className={`py-1.5 px-2.5 flex items-center justify-between rounded-lg cursor-pointer text-xs transition-colors ${
                            selectedFolderId === 'uncategorized'
                              ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                              : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium'
                          }`}
                        >
                          <span>بدون پوشه (عمومی)</span>
                          <span className="font-mono text-[10px] tabular-nums opacity-80">
                            {folderCounts.uncategorized}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sort Dropdown Button */}
                <div className="relative shrink-0" ref={sortDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsSortDropdownOpen(!isSortDropdownOpen)}
                    className={`p-1.5 rounded-lg text-xs cursor-pointer flex items-center gap-1 transition-colors border ${
                      sortBy !== 'newest'
                        ? 'bg-neutral-900 dark:bg-white border-neutral-900 dark:border-white text-white dark:text-neutral-950'
                        : 'bg-white/70 dark:bg-neutral-800/70 hover:bg-white dark:hover:bg-neutral-800 border-neutral-200/70 dark:border-neutral-700/80 text-neutral-600 dark:text-neutral-300'
                    }`}
                    title={`مرتب‌سازی: ${NOTE_SORT_OPTIONS[sortBy]?.label || 'جدیدترین'}`}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  {isSortDropdownOpen && (
                    <div
                      className="absolute left-0 top-full mt-1.5 w-48 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-[0_18px_40px_-8px_rgba(0,0,0,0.2)] dark:shadow-[0_18px_40px_-8px_rgba(0,0,0,0.75)] p-1.5 z-50 animate-ios-jelly origin-top-left select-none"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="space-y-0.5">
                        {(Object.keys(NOTE_SORT_OPTIONS) as NoteSortOption[]).map((key) => {
                          const opt = NOTE_SORT_OPTIONS[key];
                          const Icon = opt.icon;
                          const isCurrent = sortBy === key;

                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setSortBy(key);
                                setIsSortDropdownOpen(false);
                              }}
                              className={`w-full text-right px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <Icon
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isCurrent ? 'text-white dark:text-neutral-950' : 'text-neutral-400 dark:text-neutral-500'
                                  }`}
                                />
                                <span className="text-[11px]">{opt.label}</span>
                              </div>
                              {isCurrent && <Check className="w-3 h-3 text-white dark:text-neutral-950 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Clean Notes List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-400 dark:text-neutral-500 leading-relaxed">
                  {deferredSearchQuery
                    ? 'هیچ یادداشتی یافت نشد.'
                    : selectedFolderId !== 'all'
                    ? 'این پوشه خالی است.'
                    : 'هنوز یادداشتی ثبت نشده است.'}
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const isSelected = !isCreatingNew && note.id === selectedNoteId;
                  const noteFolder =
                    folders.find((f) => f.id === note.folderId) ||
                    (note.category
                      ? folders.find((f) => f.name.trim().toLowerCase() === note.category?.trim().toLowerCase())
                      : undefined);
                  const categoryColor = noteFolder?.color || (note.category ? '#2563eb' : '#a3a3a3');
                  const hasActiveSearch = Boolean(deferredSearchQuery.trim());
                  const noteTitle = note.title || 'بدون عنوان';
                  const cached = noteSearchCache.get(note.id);
                  const plainPreview = cached ? cached.plainPreview : getPreviewText(note.content);

                  if (hasActiveSearch) {
                    const meta = noteSearchMetaMap.get(note.id);
                    const matchAnalysis = meta?.matchAnalysis;
                    const excerpts = meta?.excerpts ?? [];

                    return (
                      <div
                        key={note.id}
                        onClick={() => {
                          setSelectedNoteId(note.id);
                          setIsCreatingNew(false);
                          if (typeof window !== 'undefined' && window.innerWidth < 768) {
                            setIsListSidebarOpen(false);
                          }
                        }}
                        style={{ borderRightColor: categoryColor }}
                        className={`px-3 py-2.5 rounded-xl border border-r-[3.5px] cursor-pointer text-right transition-all ${
                          isSelected
                            ? 'bg-white dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 shadow-sm ring-1 ring-neutral-900/10 dark:ring-white/15'
                            : 'bg-white/85 dark:bg-neutral-900/80 border-neutral-200/80 dark:border-neutral-800 hover:bg-white dark:hover:bg-neutral-800/70 hover:border-neutral-300/90 dark:hover:border-neutral-700 hover:shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 whitespace-normal break-words leading-snug">
                            <HighlightedText text={noteTitle} query={deferredSearchQuery} />
                          </h4>
                          <span className="text-[10px] text-neutral-400 dark:text-neutral-500 shrink-0">
                            {noteFolder?.name || note.category || 'عمومی'}
                          </span>
                        </div>
                        {matchAnalysis && (matchAnalysis.isMultiWord || matchAnalysis.locations.length > 0) && (
                          <div className="mb-1 flex items-center flex-wrap gap-1.5 text-[10px] text-neutral-500 dark:text-neutral-400">
                            {matchAnalysis.isMultiWord && (
                              <span
                                className={`font-semibold ${
                                  matchAnalysis.isExactPhraseMatch
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {matchAnalysis.isExactPhraseMatch ? 'تطابق دقیق' : 'شامل کلمات'}
                              </span>
                            )}
                            {matchAnalysis.locations.length > 0 && (
                              <span>{matchAnalysis.locations.join(' · ')}</span>
                            )}
                          </div>
                        )}
                        <div className="space-y-0.5">
                          {excerpts.length > 0 ? (
                            excerpts.map((excerpt, idx) => (
                              <p
                                key={idx}
                                className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-[1.5] whitespace-pre-line"
                              >
                                <HighlightedText text={excerpt} query={deferredSearchQuery} />
                              </p>
                            ))
                          ) : (
                            <p className="text-[11px] text-neutral-400 dark:text-neutral-500">بدون متن</p>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={note.id}
                      onClick={() => {
                        setSelectedNoteId(note.id);
                        setIsCreatingNew(false);
                        if (typeof window !== 'undefined' && window.innerWidth < 768) {
                          setIsListSidebarOpen(false);
                        }
                      }}
                      style={{ borderRightColor: categoryColor }}
                      className={`px-3 py-2.5 rounded-xl border border-r-[3.5px] cursor-pointer text-right relative group transition-all ${
                        isSelected
                          ? 'bg-white dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 shadow-sm ring-1 ring-neutral-900/10 dark:ring-white/15'
                          : 'bg-white/85 dark:bg-neutral-900/80 border-neutral-200/80 dark:border-neutral-800 hover:bg-white dark:hover:bg-neutral-800/70 hover:border-neutral-300/90 dark:hover:border-neutral-700 hover:shadow-xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          {note.isPinned && (
                            <Pin className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                          <h4 className="text-[13px] font-bold text-neutral-900 dark:text-neutral-100 truncate leading-snug">
                            {noteTitle}
                          </h4>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePin(note.id, note.isPinned);
                            }}
                            className={`p-1 rounded-md cursor-pointer transition-opacity ${
                              note.isPinned
                                ? 'text-amber-500 hover:text-amber-600 dark:hover:text-amber-400'
                                : 'opacity-0 group-hover:opacity-100 text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200'
                            }`}
                            title={note.isPinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
                          >
                            <Pin className={`w-3 h-3 ${note.isPinned ? 'fill-amber-500' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteToDelete(note);
                            }}
                            className="opacity-0 group-hover:opacity-100 text-neutral-400 dark:text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 p-1 cursor-pointer rounded-md transition-opacity"
                            title="حذف یادداشت"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-1 mt-1 leading-relaxed">
                        {plainPreview}
                      </p>

                      {/* Zero-pill clean unboxed metadata */}
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-neutral-400 dark:text-neutral-500">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: noteFolder?.color || (note.category ? '#2563eb' : '#a3a3a3') }}
                        />
                        <span className="truncate">{noteFolder?.name || note.category || 'عمومی'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums shrink-0">{formatDisplayDate(note.createdAt)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Main Writing Canvas (کاغذ سفید، خلوت، تایپوگرافی دقیق) */}
        <div className="flex-1 flex flex-col min-w-0 h-full bg-white dark:bg-neutral-950 overflow-hidden relative">
          {isCreatingNew ? (
            <form
              onSubmit={handleCreateSubmit}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleCreateSubmit();
                }
              }}
              className="flex-1 flex flex-col min-h-0 overflow-hidden"
            >
              {/* Centered Airy Writing Sheet */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-10 md:px-14 pt-7 sm:pt-9 pb-20">
                <div className="max-w-2xl lg:max-w-3xl w-full mx-auto flex flex-col min-h-full" dir="rtl">
                  <input
                    type="text"
                    placeholder="عنوان یادداشت..."
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full text-2xl sm:text-[26px] font-extrabold tracking-tight text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-300 dark:placeholder:text-neutral-600 border-none border-b border-neutral-100 dark:border-neutral-800 pb-3.5 mb-5 outline-none focus:ring-0 bg-transparent text-right"
                    dir="rtl"
                    autoFocus
                  />

                  <div
                    ref={newEditorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onClick={(e) => handleEditorImageClick(e, newTitle || 'تصویر یادداشت')}
                    onKeyUp={syncFormattingState}
                    onMouseUp={syncFormattingState}
                    onPaste={handlePaste}
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
                    data-placeholder="اینجا بنویسید..."
                    dir="rtl"
                    className="study-rich-content study-rich-content-light flex-1 min-h-[280px] outline-none text-neutral-800 dark:text-neutral-200 leading-[1.85] text-[15px] prose max-w-none focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-neutral-300 dark:empty:before:text-neutral-600 empty:before:pointer-events-none text-right prose-p:text-right prose-headings:text-right prose-img:cursor-zoom-in prose-img:transition-transform hover:prose-img:scale-[1.01]"
                  />

                  <div className="pt-4 mt-6 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-4 text-[11px] text-neutral-400 dark:text-neutral-500 select-none">
                    <span>چسباندن یا کشیدن تصویر پشتیبانی می‌شود (Ctrl+V)</span>
                    <span className="font-mono tabular-nums hidden sm:inline">ذخیره سریع: Ctrl+Enter</span>
                  </div>
                </div>
              </div>
            </form>
          ) : activeNote ? (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Centered Airy Writing Sheet */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-10 md:px-14 pt-7 sm:pt-9 pb-20">
                <div className="max-w-2xl lg:max-w-3xl w-full mx-auto flex flex-col min-h-full" dir="rtl">
                  <input
                    type="text"
                    value={activeNote.title}
                    onChange={(e) => handleActiveTitleChange(e.target.value)}
                    className="w-full text-2xl sm:text-[26px] font-extrabold tracking-tight text-neutral-900 dark:text-neutral-100 border-none border-b border-neutral-100 dark:border-neutral-800 pb-3.5 mb-5 outline-none focus:ring-0 bg-transparent placeholder:text-neutral-300 dark:placeholder:text-neutral-600 text-right"
                    dir="rtl"
                    placeholder="عنوان یادداشت..."
                  />

                  <div
                    ref={activeEditorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onClick={(e) => handleEditorImageClick(e, activeNote.title || 'تصویر یادداشت')}
                    onKeyUp={syncFormattingState}
                    onMouseUp={syncFormattingState}
                    onInput={handleActiveContentInput}
                    onPaste={handlePaste}
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
                    data-placeholder="شروع به نوشتن کنید..."
                    dir="rtl"
                    className="study-rich-content study-rich-content-light flex-1 min-h-[280px] outline-none text-neutral-800 dark:text-neutral-200 leading-[1.85] text-[15px] prose max-w-none focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-neutral-300 dark:empty:before:text-neutral-600 empty:before:pointer-events-none text-right prose-p:text-right prose-headings:text-right prose-img:cursor-zoom-in prose-img:transition-transform hover:prose-img:scale-[1.01]"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Clean Empty State */
            <div className="h-full flex flex-col items-center justify-center p-6 text-center text-neutral-400 dark:text-neutral-500 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-500 dark:text-neutral-400">
                <FileEdit className="w-6 h-6 stroke-[1.5]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-neutral-800 dark:text-neutral-200">یادداشتی انتخاب نشده است</h3>
                <p className="text-xs text-neutral-400 dark:text-neutral-500 max-w-xs">
                  از فهرست کنار یک یادداشت را انتخاب کنید یا یادداشت تازه‌ای بنویسید.
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartNew}
                className="px-4 py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold rounded-lg cursor-pointer hover:bg-black dark:hover:bg-neutral-200 transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>یادداشت جدید</span>
              </button>
            </div>
          )}

          {/* Compact Floating Corner Formatting Bar */}
          {(isCreatingNew || activeNote) && (
            <EditorToolbar
              isBoldActive={isBoldActive}
              activeTextColor={activeTextColor}
              onToggleBold={() => executeCommand('bold')}
              onSelectTextColor={(color) => executeCommand('foreColor', color)}
            />
          )}
        </div>
      </div>

      {/* Hierarchical Folder Management Modal */}
      {isFolderModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          onClick={() => {
            setIsFolderModalOpen(false);
            setEditingFolder(null);
            setParentFolderIdInput(null);
            setAssignCreatedFolderToNote(false);
          }}
          dir="rtl"
        >
          <form
            onSubmit={handleSaveFolder}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] max-w-sm w-full p-5 sm:p-6 space-y-4 animate-ios-modal max-h-[min(88vh,600px)] overflow-y-auto my-auto shrink-0"
          >
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2">
                <FolderIcon className="w-4 h-4 text-neutral-800 dark:text-neutral-200" />
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  {editingFolder
                    ? 'ویرایش پوشه'
                    : parentFolderIdInput
                    ? 'افزودن زیرپوشه'
                    : 'ایجاد پوشه اصلی'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFolderModalOpen(false);
                  setEditingFolder(null);
                  setParentFolderIdInput(null);
                  setAssignCreatedFolderToNote(false);
                }}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-rose-500 hover:bg-rose-600 active:scale-90 text-white flex items-center justify-center cursor-pointer shadow-lg shadow-rose-500/30 shrink-0 transition-transform ios-spring-btn"
                title="خروج و بستن (Esc)"
                aria-label="خروج و بستن"
              >
                <X className="w-5 h-5 sm:w-5.5 sm:h-5.5 stroke-[2.5]" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
                  نام پوشه:
                </label>
                <input
                  type="text"
                  placeholder="مثال: حقوق مدنی، آزمون وکالت..."
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-neutral-100/80 dark:bg-neutral-800 focus:bg-white dark:focus:bg-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 dark:border dark:border-neutral-700 rounded-xl focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 focus:outline-none transition-all"
                  autoFocus
                />
              </div>

              {/* Parent Folder Selector */}
              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
                  پوشه مادر (برای ایجاد زیرمجموعه):
                </label>
                <select
                  value={parentFolderIdInput || ''}
                  onChange={(e) => setParentFolderIdInput(e.target.value ? e.target.value : null)}
                  className="w-full px-3.5 py-2 text-xs bg-neutral-100/80 dark:bg-neutral-800 focus:bg-white dark:focus:bg-neutral-800 text-neutral-900 dark:text-neutral-100 dark:border dark:border-neutral-700 rounded-xl focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 focus:outline-none cursor-pointer transition-all"
                >
                  <option value="">(پوشه اصلی و سرشاخه - بدون مادر)</option>
                  {folders
                    .filter((f) => !editingFolder || f.id !== editingFolder.id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.parentId ? '  ↳ ' : ''}{f.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1.5">
                  رنگ اختصاصی:
                </label>
                <div className="grid grid-cols-7 gap-2">
                  {FOLDER_COLORS.map((col) => (
                    <button
                      key={col.value}
                      type="button"
                      onClick={() => setFolderColorInput(col.value)}
                      className={`w-7 h-7 rounded-xl cursor-pointer transition-all flex items-center justify-center ${
                        folderColorInput === col.value
                          ? 'ring-2 ring-neutral-900 dark:ring-white ring-offset-2 dark:ring-offset-neutral-900 scale-110'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: col.value }}
                      title={col.name}
                    >
                      {folderColorInput === col.value && (
                        <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsFolderModalOpen(false);
                  setEditingFolder(null);
                  setParentFolderIdInput(null);
                  setAssignCreatedFolderToNote(false);
                }}
                className="px-3.5 py-1.5 text-xs text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white bg-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={!folderNameInput.trim()}
                className="px-4 py-1.5 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold rounded-xl hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-40 cursor-pointer shadow-xs ios-spring-btn"
              >
                {editingFolder ? 'ذخیره تغییرات' : 'ایجاد پوشه'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Delete Folder Confirmation Modal */}
      {folderToDelete && createPortal(
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 dark:bg-black/70 backdrop-blur-xs p-4"
          dir="rtl"
          onClick={() => setFolderToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-folder-modal-title"
            className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] border border-neutral-200/80 dark:border-neutral-800 p-5 space-y-4 animate-ios-modal"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="delete-folder-modal-title" className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                    حذف پوشه «{folderToDelete.name}»
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                    زیرپوشه‌ها و یادداشت‌های داخل آن حذف نخواهند شد و به سطح بالاتر منتقل می‌شوند.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFolderToDelete(null)}
                className="w-8 h-8 rounded-full text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFolderToDelete(null)}
                className="px-3.5 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl cursor-pointer transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteFolder}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs transition-colors"
              >
                حذف پوشه
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Note Confirmation Modal */}
      {noteToDelete && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200"
          dir="rtl"
          onClick={() => setNoteToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-note-modal-title"
            className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl max-w-sm w-full p-6 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.75)] space-y-4 animate-ios-modal text-center my-auto shrink-0"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 id="delete-note-modal-title" className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                حذف یادداشت
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed">
                آیا از حذف یادداشت «{noteToDelete.title || 'بدون عنوان'}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNoteToDelete(null)}
                className="flex-1 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer ios-spring-btn"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteNote}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md cursor-pointer ios-spring-btn"
              >
                بله، حذف شود
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Fullscreen Image Lightbox for Editor Images */}
      {lightboxState && (
        <ImageZoomLightbox
          images={lightboxState.images}
          initialIndex={lightboxState.index}
          isOpen={Boolean(lightboxState)}
          onClose={() => setLightboxState(null)}
          title={lightboxState.title}
        />
      )}
    </div>
  );
};

export const NotesView = React.memo(NotesViewComponent);

// ============================================================================
// Ultra-Minimal Formatting Bar (Bold + Inline Text Color)
// ============================================================================
interface EditorToolbarProps {
  isBoldActive: boolean;
  activeTextColor: string;
  onToggleBold: () => void;
  onSelectTextColor: (color: string) => void;
}

const EditorToolbar: React.FC<EditorToolbarProps> = ({
  isBoldActive,
  activeTextColor,
  onToggleBold,
  onSelectTextColor,
}) => {
  const handleToolbarMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      onMouseDown={handleToolbarMouseDown}
      className="absolute bottom-4 left-4 sm:bottom-5 sm:left-5 z-20 px-2 py-1.5 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-sm border border-neutral-200/85 dark:border-neutral-700 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_30px_-6px_rgba(0,0,0,0.6)] rounded-full flex items-center gap-2 select-none"
    >
      {/* Icon-only Bold Toggle (B) */}
      <button
        type="button"
        onClick={onToggleBold}
        aria-pressed={isBoldActive}
        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25 dark:focus-visible:ring-white/25 ${
          isBoldActive
            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
            : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
        }`}
        title="پررنگ (Ctrl+B)"
        aria-label="پررنگ"
      >
        <Bold className="w-3.5 h-3.5 stroke-[2.75]" />
      </button>

      <div className="w-px h-4 bg-neutral-200 dark:bg-neutral-700 shrink-0" />

      {/* Capsule Text Color Swatches (مشکی، آبی، سبز، قرمز) */}
      <div className="flex items-center gap-2 bg-neutral-100/85 dark:bg-neutral-800 rounded-full px-2.5 py-1.5">
        {TEXT_COLORS.map((c) => {
          const isSelected = activeTextColor === c.value.toLowerCase();
          return (
            <button
              key={c.value}
              type="button"
              onClick={() => onSelectTextColor(c.value)}
              aria-pressed={isSelected}
              className={`w-4 h-4 rounded-full cursor-pointer transition-transform border border-black/10 dark:border-white/25 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/30 dark:focus-visible:ring-white/30 ${
                isSelected
                  ? 'ring-2 ring-neutral-900 dark:ring-white ring-offset-1 dark:ring-offset-neutral-800 scale-110'
                  : 'hover:scale-115'
              }`}
              style={{ backgroundColor: c.value }}
              title={c.label}
              aria-label={c.label}
            />
          );
        })}
      </div>
    </div>
  );
};
