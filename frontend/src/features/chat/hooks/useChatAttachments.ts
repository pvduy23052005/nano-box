"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";

import { uploadTempFile } from "@/src/services/upload.service";

import { PendingImage, UploadStatus } from "../components/ChatImagePreview";
import { useChatDropStore } from "../stores/useChatDropStore";

type TempUploadResult = { tempKey: string; url: string } | null;

export interface UseChatAttachmentsOptions {
  enabled?: boolean;
}

export interface PendingAttachmentsPayload {
  previewUrls: string[];
  tempKeysPromise: Promise<string[]>;
}

export interface UseChatAttachmentsReturn {
  images: PendingImage[];
  hasValidAttachments: boolean;
  hasPendingValidAttachments: () => boolean;
  handleSelectFiles: (files: File[]) => void;
  handleFileInputChange: (e: ChangeEvent<HTMLInputElement>) => void;
  handleRemoveImage: (id: string) => void;
  consumePendingAttachments: () => PendingAttachmentsPayload | null;
}

function buildPreviewUrl(file: File): string {
  const objectUrl = URL.createObjectURL(file);
  if (file.type.startsWith("image/")) {
    return objectUrl;
  }
  return `${objectUrl}#name=${encodeURIComponent(file.name)}&size=${file.size}`;
}

function revokePreviewUrl(previewUrl: string): void {
  URL.revokeObjectURL(previewUrl.split("#")[0]);
}

export function useChatAttachments({
  enabled = true,
}: UseChatAttachmentsOptions = {}): UseChatAttachmentsReturn {
  const [images, setImages] = useState<PendingImage[]>([]);
  const uploadPromisesRef = useRef(new Map<string, Promise<TempUploadResult>>());
  const imagesRef = useRef<PendingImage[]>([]);

  const hasValidAttachments = images.some((img) => img.status !== UploadStatus.ERROR);
  const hasValidAttachmentsRef = useRef(hasValidAttachments);

  useEffect(() => {
    imagesRef.current = images;
    hasValidAttachmentsRef.current = hasValidAttachments;
  }, [images, hasValidAttachments]);

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => revokePreviewUrl(img.previewUrl));
    };
  }, []);

  const hasPendingValidAttachments = useCallback(
    (): boolean => hasValidAttachmentsRef.current,
    [],
  );

  const handleSelectFiles = useCallback((files: File[]): void => {
    if (!files.length) return;

    const newImages: PendingImage[] = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: buildPreviewUrl(file),
      status: UploadStatus.UPLOADING,
    }));

    setImages((prev) => [...prev, ...newImages]);

    const uploadAttachment = async (item: PendingImage): Promise<TempUploadResult> => {
      try {
        const result = await uploadTempFile(item.file);
        setImages((prev) =>
          prev.map((img) =>
            img.id === item.id
              ? {
                  ...img,
                  status: UploadStatus.SUCCESS,
                  uploadedUrl: result.url,
                  tempKey: result.tempKey,
                }
              : img,
          ),
        );
        return result;
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : "Tải ảnh thất bại";
        setImages((prev) =>
          prev.map((img) =>
            img.id === item.id
              ? { ...img, status: UploadStatus.ERROR, errorMessage }
              : img,
          ),
        );
        return null;
      }
    };

    newImages.forEach((item) => {
      uploadPromisesRef.current.set(item.id, uploadAttachment(item));
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    return useChatDropStore.getState().registerDropHandler(handleSelectFiles);
  }, [enabled, handleSelectFiles]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>): void => {
    if (e.target.files && e.target.files.length > 0) {
      handleSelectFiles(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  const handleRemoveImage = (id: string): void => {
    uploadPromisesRef.current.delete(id);
    setImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target?.previewUrl) {
        revokePreviewUrl(target.previewUrl);
      }
      return prev.filter((img) => img.id !== id);
    });
  };

  const consumePendingAttachments = (): PendingAttachmentsPayload | null => {
    const validImages: PendingImage[] = [];
    const failedImages: PendingImage[] = [];

    for (const img of images) {
      if (img.status === UploadStatus.ERROR) {
        failedImages.push(img);
      } else {
        validImages.push(img);
      }
    }

    failedImages.forEach((img) => {
      uploadPromisesRef.current.delete(img.id);
      revokePreviewUrl(img.previewUrl);
    });
    imagesRef.current = [];
    setImages([]);

    if (validImages.length === 0) {
      return null;
    }

    const previewUrls = validImages.map((img) => img.previewUrl);
    const promises = validImages
      .map((img) => uploadPromisesRef.current.get(img.id))
      .filter(
        (uploadPromise): uploadPromise is Promise<TempUploadResult> => Boolean(uploadPromise),
      );

    validImages.forEach((img) => uploadPromisesRef.current.delete(img.id));

    const tempKeysPromise = Promise.all(promises).then((results) =>
      results
        .filter((result): result is { tempKey: string; url: string } => result !== null)
        .map((result) => result.tempKey),
    );

    return { previewUrls, tempKeysPromise };
  };

  return {
    images,
    hasValidAttachments,
    hasPendingValidAttachments,
    handleSelectFiles,
    handleFileInputChange,
    handleRemoveImage,
    consumePendingAttachments,
  };
}
