import {
  type Kind,
  type Trigger,
  type Catalog,
  variableKinds,
  targetKinds,
} from "./prototype-catalog";
import { useLayoutEffect, useRef, useState } from "react";
import { actionSchema, type PrototypeAction } from "../domain/prototype";

export type Value = string | number | boolean;

export type PrototypeComposerProps = {
  catalog: Catalog;
  createRule?: boolean;
  submit(action: PrototypeAction, trigger?: Trigger, delayMs?: number): void;
  cancel(): void;
};
export function usePrototypeComposer({
  catalog,
  createRule = false,
  submit,
  cancel,
}: PrototypeComposerProps) {
  const [kind, setKind] = useState<Kind | "">("");
  const [trigger, setTrigger] = useState<Trigger | "">("");
  const [delay, setDelay] = useState("1000");
  const [target, setTarget] = useState("");
  const [value, setValue] = useState<Value>();
  const [invalidValue, setInvalidValue] = useState(false);
  const { node, make, system, available, variablesFor, variableName } = catalog;
  const variable = kind && variableKinds.has(kind);
  const destination = kind && targetKinds.has(kind);
  const candidate =
    kind && (!(variable || destination) || target)
      ? make(kind, target || undefined)
      : undefined;
  const action =
    candidate?.kind === "openLink"
      ? { ...candidate, url: target.trim() }
      : candidate && "value" in candidate
        ? { ...candidate, value: value ?? candidate.value }
        : candidate;
  const validDelay =
    trigger !== "delay" ||
    (!!delay &&
      Number.isInteger(Number(delay)) &&
      Number(delay) >= 0 &&
      Number(delay) <= 60000);
  const ready =
    action &&
    !invalidValue &&
    actionSchema.safeParse(action).success &&
    (!createRule || (!!trigger && validDelay));
  const duplicate =
    createRule &&
    trigger &&
    [node.interaction, ...(node.interactions ?? [])].some(
      (r) =>
        r &&
        (r.trigger ?? "click") === trigger &&
        (r.actions?.length || r.otherwise?.length),
    );
  const title = createRule ? "新建交互" : "新建动作";
  const editor = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    editor.current?.scrollIntoView?.({ block: "nearest" });
  }, [trigger, kind, target, validDelay]);
  function handleComposerKey(ev: React.KeyboardEvent<HTMLDivElement>) {
    if (ev.key === "Escape" && !ev.nativeEvent.isComposing) {
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    }
  }
  return {
    selectKind(value: string) {
      setKind(value as Kind);
      setTarget("");
      setValue(undefined);
      setInvalidValue(false);
    },
    selectTarget(value: string) {
      setTarget(value);
      setValue(undefined);
      setInvalidValue(false);
    },
    addInteraction() {
      if (ready && action)
        submit(
          action,
          trigger || undefined,
          trigger === "delay" ? Number(delay) : undefined,
        );
    },

    handleComposerKey,
    catalog,
    createRule,
    submit,
    cancel,
    kind,
    setKind,
    trigger,
    setTrigger,
    delay,
    setDelay,
    target,
    setTarget,
    setValue,
    setInvalidValue,
    node,
    system,
    available,
    variablesFor,
    variableName,
    variable,
    destination,
    action,
    validDelay,
    ready,
    duplicate,
    title,
    editor,
  };
}
import type { DesignNode } from "../domain/document";
import { rangeError } from "./useControlInspector";
export type ValueFieldProps = {
  value: Value;
  colorLabel?: string;
  disabled?: boolean;
  control?: DesignNode["control"];
  onInvalid?(invalid: boolean): void;
  name?: string;
  onChange: (v: Value) => void;
};
export function useValueField({
  value,
  colorLabel,
  disabled = false,
  control,
  onInvalid,
  onChange,
  name = "值",
}: ValueFieldProps) {
  const [issue, setIssue] = useState<string>();

  const validate = (input: HTMLInputElement) => {
    const reason = !Number.isFinite(input.valueAsNumber)
      ? "请输入有效数字"
      : control && ["slider", "stepper", "progress"].includes(control.kind)
        ? rangeError([control], "value", input.value)
        : undefined;
    setIssue(reason);
    onInvalid?.(!!reason);
    return !reason;
  };

  function checkNumber(event: React.ChangeEvent<HTMLInputElement>) {
    validate(event.currentTarget);
  }
  function commitNumber(event: React.FocusEvent<HTMLInputElement>) {
    const el = event.currentTarget;
    if (validate(el) && el.valueAsNumber !== value) onChange(el.valueAsNumber);
  }
  function commitText(next: string) {
    if (next !== value) onChange(next);
  }
  function selectOption(next: string) {
    if (!control?.options?.length) return;
    const index = Number(next);
    onChange(
      typeof control.value === "string" ? control.options[index] : index,
    );
  }

  return {
    value,
    colorLabel,
    disabled,
    control,
    onChange,
    name,
    issue,
    validate,
    checkNumber,
    commitNumber,
    commitText,
    selectOption,
  };
}
