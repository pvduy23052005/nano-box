import { useMutation, useApolloClient } from "@apollo/client/react";
import { toast } from "sonner";

import { SEND_MESSAGE_MUTATION, GET_MESSAGE_QUERY } from "../mutation/mutation";
import { useAuthStore } from "../../auth/store/useAuthStore";
import { useRoomStore } from "../../room/stores/useRoomStore";
import { appendMessageToCache } from "../utils/chatCache";
import { updateRoomLastMessageInCache } from "../../room/room.cache";
import { Message, PAGINATION_LIMIT } from "../types/chat.types";

export interface SendMessageOptions {
  content: string;
  tempKeysPromise?: Promise<string[]>;
  previewUrls?: string[];
  roomId?: string;
  mentionedUserIds?: string[];
}

export interface UseSendMessageReturn {
  sendMessage: (options: SendMessageOptions) => void;
}

function revokeBlobUrls(urls?: string[]): void {
  urls?.forEach((url) => {
    if (url.startsWith("blob:")) {
      URL.revokeObjectURL(url.split("#")[0]);
    }
  });
}

/**
 * Provides optimistic message sending with optional async temp attachment keys.
 */
export const useSendMessage = (): UseSendMessageReturn => {
  const user = useAuthStore((state) => state.user);
  const activeRoomId = useRoomStore((state) => state.activeRoomId);
  const client = useApolloClient();
  const [sendMessageMutation] = useMutation(SEND_MESSAGE_MUTATION);

  const sendMessage = ({
    content,
    tempKeysPromise,
    previewUrls,
    roomId,
    mentionedUserIds,
  }: SendMessageOptions): void => {
    const targetRoomId = (roomId || activeRoomId)?.trim();
    if (!user || !targetRoomId) return;

    const optimisticId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const optimisticMsg: Message = {
      id: optimisticId,
      content,
      senderId: user.id,
      senderAvatar: user.avatar,
      senderName: user.name,
      avatar: user.avatar,
      roomId: targetRoomId,
      attachments: previewUrls ?? [],
      readBy: [],
      reactions: [],
      mentionedUserIds: mentionedUserIds ?? [],
      isMe: true,
      isSystem: false,
      createdAt: new Date().toISOString(),
    };
    appendMessageToCache(client.cache, GET_MESSAGE_QUERY, optimisticMsg, undefined, targetRoomId);

    updateRoomLastMessageInCache(client.cache, targetRoomId, {
      id: optimisticId,
      content,
      senderId: user.id,
      createdAt: new Date().toISOString(),
    });

    const removeOptimisticMessage = (): void => {
      client.cache.updateQuery<{
        getMessages?: { items: Message[]; hasMore: boolean; nextCursor: string | null };
      }>(
        {
          query: GET_MESSAGE_QUERY,
          variables: { limit: PAGINATION_LIMIT, roomId: targetRoomId },
        },
        (existing) => {
          if (!existing?.getMessages?.items) return existing;
          return {
            getMessages: {
              ...existing.getMessages,
              items: existing.getMessages.items.filter((item) => item.id !== optimisticId),
            },
          };
        },
      );
    };

    (async () => {
      try {
        const tempKeys = tempKeysPromise ? await tempKeysPromise : [];
        if (tempKeysPromise && tempKeys.length === 0 && !content.trim()) {
          removeOptimisticMessage();
          toast.error("Tải tệp đính kèm thất bại. Vui lòng thử lại!");
          return;
        }

        await sendMessageMutation({
          variables: {
            input: {
              content,
              roomId: targetRoomId,
              senderName: user.name,
              senderAvatar: user.avatar,
              ...(tempKeys.length ? { tempKeys } : {}),
              ...(mentionedUserIds?.length ? { mentionedUserIds } : {}),
            },
          },
          update: (cache, { data }) => {
            if (!data?.sendMessage) return;
            appendMessageToCache(
              cache,
              GET_MESSAGE_QUERY,
              {
                ...data.sendMessage,
                roomId: data.sendMessage.roomId || targetRoomId,
                reactions: data.sendMessage.reactions ?? [],
                mentionedUserIds: data.sendMessage.mentionedUserIds ?? [],
                isSystem: data.sendMessage.isSystem ?? false,
                isMe: data.sendMessage.senderId === user.id,
                createdAt:
                  (data.sendMessage.createdAt as string | Date | undefined) ||
                  new Date().toISOString(),
              },
              optimisticId,
              targetRoomId,
            );

            updateRoomLastMessageInCache(cache, targetRoomId, {
              id: data.sendMessage.id,
              content: data.sendMessage.content,
              senderId: data.sendMessage.senderId,
              createdAt: new Date().toISOString(),
              mentionedUserIds: data.sendMessage.mentionedUserIds ?? [],
            });
          },
        });
      } catch {
        removeOptimisticMessage();
        toast.error("Không thể gửi tin nhắn. Vui lòng thử lại!");
      } finally {
        revokeBlobUrls(previewUrls);
      }
    })();
  };

  return { sendMessage };
};
