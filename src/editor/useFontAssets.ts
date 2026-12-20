import type { FontAsset } from "../domain/fonts";
import { listen } from "./events";
import { useEditorPort } from "./useEditorPort";
import type { FontFaceChoice } from "../application/ports/assets";
import { setFontOption } from "../domain/font-settings";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  PopoverDocumentSessionContext,
  PopoverSurfaceContext,
} from "./useAnchoredPopover";
import type { EditorController } from "./useEditor";
import type { DesignNode } from "../domain/node";
import { isLocked } from "../domain/tree";

export type FontAssetsProps = {
  editor: EditorController;
  nodes: DesignNode[];
};
export function useFontAssets({ editor: e, nodes }: FontAssetsProps) {
  const { releaseDocumentFonts, readFont } = useEditorPort("assets");

  const input = useRef<HTMLInputElement>(null);
  type Faces = FontFaceChoice[];
  const [choices, setChoices] = useState<Faces>();
  const picker = useRef<((index?: number) => void) | undefined>(undefined);
  const surfaceActive = useContext(PopoverSurfaceContext);
  const documentSession = useContext(PopoverDocumentSessionContext);
  const documentSessionRef = useRef(documentSession);
  const active = useRef(false);
  const docId = e.committed.id;
  const selectionKey = JSON.stringify(e.selection);
  // The typography inspector supplies text layers and editable button labels.
  const targetIds = nodes.map((n) => n.id).sort();
  const sequence = useRef(0);
  function captureTarget() {
    return { tokenId: ++sequence.current, docId, targetIds, documentSession };
  }
  const pendingChooserRef = useRef<ReturnType<typeof captureTarget> | null>(
    null,
  );
  // An invalidated native dialog can still deliver a change after reactivation.
  const awaitingChooser = useRef(false);
  const pending = useRef<{ owner: string; controller: AbortController } | null>(
    null,
  );
  function cancelImport() {
    if (pending.current) {
      pending.current.controller.abort();
      releaseDocumentFonts(pending.current.owner);
      pending.current = null;
    }
    picker.current?.();
  }
  useLayoutEffect(() => {
    documentSessionRef.current = documentSession;
    active.current = surfaceActive;
    const field = input.current;
    const dismissChooser = () => {
      awaitingChooser.current = false;
      pendingChooserRef.current = null;
    };
    const stopChooserCancel = listen(field, "cancel", dismissChooser);
    setChoices(undefined);
    return () => {
      stopChooserCancel();
      active.current = false;
      pendingChooserRef.current = null;
      cancelImport();
    };
  }, [surfaceActive, docId, selectionKey, documentSession]);
  const locked = nodes.some((n) => isLocked(e.doc, n.id));
  const sharedFamily = nodes.every(
    (n) => n.style.fontFamily === nodes[0].style.fontFamily,
  );
  const family = sharedFamily ? nodes[0].style.fontFamily : undefined;
  const asset = family && e.doc.fonts?.[family];
  const changeFontFamily = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    e.update(
      {},
      {
        fontFamily: ev.target.value || undefined,
        fontVariationSettings: undefined,
      },
    );
  const importFont = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    const target = awaitingChooser.current
      ? pendingChooserRef.current
      : captureTarget();
    awaitingChooser.current = false;
    pendingChooserRef.current = null;
    if (
      !file ||
      !active.current ||
      !target ||
      documentSessionRef.current !== target.documentSession ||
      target.docId !== e.historyRef.current.present.id ||
      target.docId !== docId ||
      !targetIds.length ||
      target.targetIds.length !== targetIds.length ||
      target.targetIds.some((id, i) => id !== targetIds[i])
    )
      return;
    cancelImport();
    setChoices(undefined);
    const job = {
      owner: "import-pending:" + crypto.randomUUID(),
      controller: new AbortController(),
    };
    pending.current = job;
    const signal = job.controller.signal;
    const doc = e.historyRef.current.present;
    const current = () =>
      active.current &&
      !signal.aborted &&
      documentSessionRef.current === target.documentSession &&
      sequence.current === target.tokenId &&
      e.historyRef.current.present.id === target.docId;
    try {
      const weight = nodes[0].style.fontWeight ?? 400;
      const italic = nodes[0].style.fontStyle === "italic";
      const shared = nodes.every(
        (n) =>
          (n.style.fontWeight ?? 400) === weight &&
          (n.style.fontStyle === "italic") === italic,
      );
      const { id, asset } = await readFont(
        file,
        {
          ...(shared ? { weight, italic } : {}),
          chooseFace: (faces) =>
            new Promise((resolve, reject) => {
              if (!current()) {
                reject(new DOMException("已取消", "AbortError"));
                return;
              }
              picker.current?.();
              picker.current = (index) => {
                picker.current = undefined;
                if (index === undefined)
                  reject(new DOMException("已取消", "AbortError"));
                else resolve(index);
              };
              setChoices(faces);
            }),
        },
        { owner: job.owner, signal },
      );
      if (!current()) return;
      // Commit the document owner before releasing the temporary registration.
      flushSync(() =>
        e.apply(
          [
            { type: "putFont", id, font: asset },
            ...target.targetIds.map((nodeId) => ({
              type: "update" as const,
              id: nodeId,
              patch: {},
              style: {
                fontFamily: id,
                fontVariationSettings: undefined,
              },
            })),
          ],
          doc.revision,
        ),
      );
    } catch (err) {
      if (
        !current() ||
        (err instanceof DOMException && err.name === "AbortError")
      )
        return;
      e.setError(err instanceof Error ? err.message : String(err));
    } finally {
      releaseDocumentFonts(job.owner);
      if (pending.current === job) pending.current = null;
    }
  };
  const changeFontAxis = (a: { tag: string }, v: number) =>
    e.attempt(() =>
      e.apply(
        nodes.map((n) => {
          return {
            type: "update",
            id: n.id,
            patch: {},
            style: {
              fontVariationSettings: setFontOption(
                n.style.fontVariationSettings,
                a.tag,
                v,
              ),
            },
          };
        }),
      ),
    );
  const changeFontFeature = (
    tag: string,
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const v = ev.target.value;
    e.attempt(() =>
      e.apply(
        nodes.map((n) => ({
          type: "update",
          id: n.id,
          patch: {},
          style: {
            fontFeatureSettings: setFontOption(
              n.style.fontFeatureSettings,
              tag,
              v === "default" ? undefined : Number(v),
            ),
          },
        })),
      ),
    );
  };
  function openFontPicker() {
    if (!input.current || !active.current) return;
    cancelImport();
    pendingChooserRef.current = captureTarget();
    awaitingChooser.current = true;
    input.current.click();
  }
  return {
    openFontPicker,
    e,
    nodes,
    input,
    choices,
    chooseFont(value: string) {
      setChoices(undefined);
      picker.current?.(value === "cancel" ? undefined : Number(value));
    },
    selectionKey,
    locked,
    sharedFamily,
    family,
    asset,
    changeFontFamily,
    importFont,
    changeFontAxis,
    changeFontFeature,
  };
}

export type AxisProps = {
  axis: FontAsset["axes"][number];
  value: number;
  mixed: boolean;
  disabled?: boolean;
  commit: (n: number) => void;
};
export function useAxis({ axis, value, mixed, disabled, commit }: AxisProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const val = draft ?? value;
  const dragging = useRef(false);
  const cancelled = useRef(false);
  function discard() {
    cancelled.current = true;
    dragging.current = false;
    setDraft(null);
  }
  const finish = (v: number) => {
    setDraft(null);
    if (!Number.isFinite(v) || v < axis.min || v > axis.max) return false;
    if (mixed || v !== value) commit(v);
    return true;
  };
  function beginAxisDrag() {
    dragging.current = true;
    cancelled.current = false;
  }
  function previewAxis(ev: React.ChangeEvent<HTMLInputElement>) {
    if (!cancelled.current) setDraft(ev.currentTarget.valueAsNumber);
  }
  function endAxisDrag(ev: React.PointerEvent<HTMLInputElement>) {
    dragging.current = false;
    if (!cancelled.current) finish(ev.currentTarget.valueAsNumber);
  }
  function loseAxisCapture() {
    if (dragging.current) discard();
  }
  function handleAxisSliderKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.key === "Escape") {
      ev.stopPropagation();
      ev.preventDefault();
      discard();
    } else if (!dragging.current) cancelled.current = false;
  }
  function finishAxisKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (!cancelled.current && !dragging.current && draft !== null)
      finish(ev.currentTarget.valueAsNumber);
  }
  function blurAxisSlider(ev: React.FocusEvent<HTMLInputElement>) {
    if (dragging.current) discard();
    else if (!cancelled.current && draft !== null)
      finish(ev.currentTarget.valueAsNumber);
  }
  function finishAxisInput(ev: React.FocusEvent<HTMLInputElement>) {
    const field = ev.currentTarget;
    if (!field.validity.valid || !finish(field.valueAsNumber))
      field.value = mixed ? "" : String(value);
  }
  function handleAxisInputKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape") {
      ev.stopPropagation();
      ev.currentTarget.value = mixed ? "" : String(value);
      ev.currentTarget.blur();
    } else if (ev.key === "Enter") ev.currentTarget.blur();
  }
  return {
    beginAxisDrag,
    previewAxis,
    endAxisDrag,
    loseAxisCapture,
    handleAxisSliderKey,
    finishAxisKey,
    blurAxisSlider,
    finishAxisInput,
    handleAxisInputKey,
    axis,
    value,
    mixed,
    disabled,
    draft,
    val,
    discard,
  };
}
