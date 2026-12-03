"use client";

import { useEffect, useRef } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import UnderlineExtension from "@tiptap/extension-underline";
import LinkExtension from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Mention from "@tiptap/extension-mention";
import {
  AtSign,
  FileText,
  SendHorizontal,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Link,
  ListOrdered,
  List,
  Outdent,
  Image as ImageIcon,
} from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { Separator } from "@/src/components/ui/separator";
import { cn } from "@/src/lib/utils";

import { useSendMessage } from "../hooks/useSendMessage";
import { useSendTyping } from "../hooks/useSendTyping";
import { useChatAttachments } from "../hooks/useChatAttachments";
import { useRoomStore } from "../../room/stores/useRoomStore";
import { useGetRoomDetail } from "../../room/hooks/useGetRoomDetail";
import {
  clearSuggestionMembers,
  isMentionSuggestionOpen,
  mentionSuggestion,
  updateSuggestionMembers,
} from "./mention/suggestion";
import { MentionSuggestionItem } from "./mention/MentionList";
import ChatEmojiPicker from "./ChatEmojiPicker";
import ChatImagePreview from "./ChatImagePreview";

function hasMentionNode(doc: Editor["state"]["doc"]): boolean {
  let found = false;
  doc.descendants((node) => {
    if (node.type.name === "mention") {
      found = true;
      return false;
    }
  });
  return found;
}

function extractMentionedUserIds(editor: Editor): string[] {
  const mentionedUserIds: string[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "mention") {
      const id = node.attrs.id;
      if (typeof id === "string" && id) {
        mentionedUserIds.push(id);
      }
    }
  });
  return Array.from(new Set(mentionedUserIds));
}

export default function ChatFooter() {
  const activeRoomId = useRoomStore((state) => state.activeRoomId);
  const { room } = useGetRoomDetail(activeRoomId);
  const { sendMessage } = useSendMessage();
  const { sendTyping, stopTyping } = useSendTyping(activeRoomId ?? undefined);
  const {
    images,
    hasValidAttachments,
    hasPendingValidAttachments,
    handleSelectFiles,
    handleFileInputChange,
    handleRemoveImage,
    consumePendingAttachments,
  } = useChatAttachments({ enabled: Boolean(activeRoomId) });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!activeRoomId || !room?.members) {
      return;
    }

    const memberItems: MentionSuggestionItem[] = [];
    for (const member of room.members) {
      const user = member.user;
      if (user?.id) {
        memberItems.push({
          id: user.id,
          name: user.name || "Thành viên",
          avatar: user.avatar,
          role: member.role,
        });
      }
    }
    updateSuggestionMembers(activeRoomId, memberItems);

    return () => {
      clearSuggestionMembers(activeRoomId);
    };
  }, [room?.members, activeRoomId]);

  const handleSendRef = useRef<() => void>(() => {});

  const editor = useEditor({
    editable: Boolean(activeRoomId),
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
      }),
      UnderlineExtension,
      LinkExtension.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "underline cursor-pointer",
        },
      }),
      Placeholder.configure({
        placeholder: activeRoomId
          ? "Nhập tin nhắn..."
          : "Chọn một cuộc trò chuyện để bắt đầu",
      }),
      Mention.configure({
        HTMLAttributes: {
          class: "mention-node",
        },
        suggestion: mentionSuggestion,
      }),
    ],
    editorProps: {
      attributes: {
        class:
          "w-full min-h-[44px] border-0 bg-transparent p-3 text-sm outline-none placeholder:text-muted-foreground",
      },
      handleKeyDown: (view, event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          if (isMentionSuggestionOpen()) {
            return false;
          }

          event.preventDefault();
          if (!activeRoomId) return true;
          const textContent = view.state.doc.textContent.trim();
          if (
            !textContent &&
            !hasMentionNode(view.state.doc) &&
            !hasPendingValidAttachments()
          ) {
            return true;
          }
          handleSendRef.current();
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        if (!activeRoomId) return false;
        const items = event.clipboardData?.items;
        if (!items) return false;
        const pastedFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
          const file = items[i].getAsFile();
          if (file) pastedFiles.push(file);
        }
        if (pastedFiles.length > 0) {
          event.preventDefault();
          handleSelectFiles(pastedFiles);
          return true;
        }
        return false;
      },
      handleDrop: (_view, event) => {
        if (!activeRoomId) return false;
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
          event.preventDefault();
          handleSelectFiles(Array.from(files));
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      if (!activeRoomId) return;
      const text = currentEditor.getText().trim();
      if (text) {
        sendTyping();
      } else {
        stopTyping();
      }
    },
    immediatelyRender: false,
  });

  useEffect(() => {
    if (editor) {
      editor.setEditable(Boolean(activeRoomId));
    }
  }, [activeRoomId, editor]);

  const handleSend = () => {
    if (!editor || !activeRoomId) return;
    const textContent = editor.getText().trim();
    if (!textContent && !hasValidAttachments) return;

    stopTyping();
    const htmlContent = editor.isEmpty ? "" : editor.getHTML();
    const attachments = consumePendingAttachments();
    const mentionedUserIds = extractMentionedUserIds(editor);

    editor.commands.clearContent();

    sendMessage({
      content: htmlContent,
      roomId: activeRoomId,
      mentionedUserIds,
      ...(attachments ?? {}),
    });
  };
  useEffect(() => {
    handleSendRef.current = handleSend;
  });

  const handleEmojiSelect = (emoji: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent(emoji).run();
    sendTyping();
  };

  const handleSetLink = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("Nhập đường dẫn (URL):", previousUrl);
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  return (
    <div className="p-3 pt-2 shrink-0">
      <div className="flex flex-col bg-card border rounded-xl overflow-hidden focus-within:ring-1 focus-within:ring-ring shadow-sm">
        <div className="flex items-center gap-0.5 p-2 border-b bg-muted/30 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("bold") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <Bold />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("italic") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <Italic />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("underline") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            <Underline />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("strike") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <Strikethrough />
          </Button>

          <Separator orientation="vertical" className="h-4 mx-1 shrink-0" />

          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("link") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={handleSetLink}
          >
            <Link />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("orderedList") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("bulletList") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <List />
          </Button>

          <Separator orientation="vertical" className="h-4 mx-1 shrink-0" />

          <Button
            variant="ghost"
            size="icon"
            type="button"
            className={cn(
              "size-8 text-muted-foreground hover:text-foreground",
              editor?.isActive("blockquote") && "bg-accent text-accent-foreground font-bold",
            )}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            <Outdent />
          </Button>
        </div>

        <ChatImagePreview images={images} onRemove={handleRemoveImage} />

        <div className="max-h-[140px] overflow-y-auto">
          <EditorContent editor={editor} />
        </div>

        <div className="flex items-center justify-between p-2">
          <div className="flex items-center gap-1">
            <ChatEmojiPicker
              onSelect={handleEmojiSelect}
              disabled={!activeRoomId}
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              disabled={!activeRoomId}
              onChange={handleFileInputChange}
            />

            <Button
              variant="ghost"
              size="icon"
              type="button"
              disabled={!activeRoomId}
              className="size-10 text-muted-foreground hover:text-foreground cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
              title="Chọn ảnh"
            >
              <ImageIcon />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              type="button"
              disabled={!activeRoomId}
              className="size-10 text-muted-foreground hover:text-foreground cursor-pointer"
              onClick={() => docInputRef.current?.click()}
              title="Đính kèm file"
            >
              <FileText />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              type="button"
              disabled={!activeRoomId}
              className="size-10 text-muted-foreground hover:text-foreground cursor-pointer"
              onClick={() => {
                editor?.chain().focus().insertContent("@").run();
              }}
              title="Nhắc đến ai đó"
            >
              <AtSign />
            </Button>

            <input
              ref={docInputRef}
              type="file"
              multiple
              className="hidden"
              disabled={!activeRoomId}
              onChange={handleFileInputChange}
            />
          </div>

          <Button
            id="chat-send-btn"
            variant="ghost"
            size="icon"
            type="button"
            disabled={!activeRoomId}
            className="size-10 text-primary hover:text-primary/80 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            onClick={handleSend}
          >
            <SendHorizontal />
          </Button>
        </div>
      </div>
    </div>
  );
}
