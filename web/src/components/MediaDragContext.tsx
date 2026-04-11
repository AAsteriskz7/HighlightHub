"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type MediaDragContextValue = {
  isDraggingMedia: boolean;
  startMediaDrag: () => void;
  endMediaDrag: () => void;
};

export const MediaDragContext = createContext<MediaDragContextValue | null>(
  null,
);

export function MediaDragProvider({ children }: { children: ReactNode }) {
  const [isDraggingMedia, setDragging] = useState(false);
  const startMediaDrag = useCallback(() => setDragging(true), []);
  const endMediaDrag = useCallback(() => setDragging(false), []);
  const value = useMemo(
    () => ({ isDraggingMedia, startMediaDrag, endMediaDrag }),
    [isDraggingMedia, startMediaDrag, endMediaDrag],
  );
  return (
    <MediaDragContext.Provider value={value}>{children}</MediaDragContext.Provider>
  );
}

export function useMediaDragOptional(): MediaDragContextValue | null {
  return useContext(MediaDragContext);
}
