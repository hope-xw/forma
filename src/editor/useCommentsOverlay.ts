import { listen } from "./events";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CommentReply, DesignComment } from "../domain/document";
import type { Viewport } from "../domain/geometry";

export interface CommentsCanvasLayerProps {
  comments: DesignComment[];
  viewport: Viewport;
  activeCommentId: string | null;
  onSelectComment(id: string | null): void;
  onUpdateComments(comments: DesignComment[]): void;
}

export function useCommentsCanvasLayer({
  comments,
  viewport,
  activeCommentId,
  onSelectComment,
  onUpdateComments,
}: CommentsCanvasLayerProps) {
  const [replyDraft, setReplyDraft] = useState("");
  const popoverRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  const activeIndex = useMemo(
    () => comments.findIndex((c) => c.id === activeCommentId),
    [comments, activeCommentId],
  );
  const activeComment = activeIndex >= 0 ? comments[activeIndex] : null;

  useEffect(() => {
    setReplyDraft("");
  }, [activeCommentId]);

  useEffect(() => {
    if (!activeComment) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onSelectComment(null);
      }
    };
    return listen(document, "keydown", onKeyDown, true);
  }, [activeComment, onSelectComment]);

  const toggleResolve = (comment: DesignComment) => {
    onUpdateComments(
      comments.map((c) =>
        c.id === comment.id ? { ...c, resolved: !c.resolved } : c,
      ),
    );
  };

  const deleteComment = (id: string) => {
    onUpdateComments(comments.filter((c) => c.id !== id));
    if (activeCommentId === id) onSelectComment(null);
  };

  const deleteReply = (commentId: string, replyId: string) => {
    onUpdateComments(
      comments.map((c) =>
        c.id === commentId
          ? { ...c, replies: c.replies.filter((r) => r.id !== replyId) }
          : c,
      ),
    );
  };

  const submitReply = () => {
    if (!activeComment) return;
    const text = replyDraft.trim();
    if (!text) return;
    const reply: CommentReply = {
      id: crypto.randomUUID(),
      author: "设计师",
      text,
      createdAt: new Date().toISOString(),
    };
    onUpdateComments(
      comments.map((c) =>
        c.id === activeComment.id
          ? { ...c, replies: [...c.replies, reply] }
          : c,
      ),
    );
    setReplyDraft("");
    replyInputRef.current?.focus();
  };

  if (!comments.length) return null;

  const activeScreenX = activeComment
    ? activeComment.x * viewport.zoom + viewport.x
    : 0;
  const activeScreenY = activeComment
    ? activeComment.y * viewport.zoom + viewport.y
    : 0;
  return {
    comments,
    viewport,
    activeCommentId,
    onSelectComment,
    replyDraft,
    setReplyDraft,
    popoverRef,
    replyInputRef,
    activeIndex,
    activeComment,
    toggleResolve,
    deleteComment,
    deleteReply,
    submitReply,
    activeScreenX,
    activeScreenY,
  };
}
