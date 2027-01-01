import { useEffect, useState } from "react";

export type BuilderModelChoice = "auto" | "deepseek-flash" | "kimi-k3.1-pro" | "gpt-6-astra";

export const BUILDER_MODEL_OPTIONS: {
  value: BuilderModelChoice;
  shortLabel: string;
  label: string;
  description: string;
}[] = [
  {
    value: "auto",
    shortLabel: "Auto",
    label: "Auto (DeepSeek first)",
    description: "DeepSeek V4.1 Flash, with Kimi K3.1 Pro as backup",
  },
  {
    value: "deepseek-flash",
    shortLabel: "DeepSeek",
    label: "DeepSeek V4.1 Flash",
    description: "Fast default builder · V4.1 Flash 1214",
  },
  {
    value: "kimi-k3.1-pro",
    shortLabel: "Kimi K3.1",
    label: "Kimi K3.1 Pro",
    description: "Pro lane for heavy builds, design and 3D",
  },
  {
    value: "gpt-6-astra",
    shortLabel: "GPT-6",
    label: "GPT-6 Astra (Lovable)",
    description: "Lovable AI Gateway — uses workspace credits",
  },
];

export const DEFAULT_MODEL_CHOICE: BuilderModelChoice = "auto";
const STORAGE_KEY = "builder88.model";
const CHANGE_EVENT = "builder88:model-change";

export function normalizeBuilderModel(value: unknown): BuilderModelChoice {
  return BUILDER_MODEL_OPTIONS.some((o) => o.value === value)
    ? (value as BuilderModelChoice)
    : DEFAULT_MODEL_CHOICE;
}

export function getBuilderModelChoice(): BuilderModelChoice {
  if (typeof window === "undefined") return DEFAULT_MODEL_CHOICE;
  try {
    return normalizeBuilderModel(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_MODEL_CHOICE;
  }
}

export function setBuilderModelChoice(choice: BuilderModelChoice): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Private browsing / storage disabled: still notify in-memory listeners.
  }
  window.dispatchEvent(new CustomEvent<BuilderModelChoice>(CHANGE_EVENT, { detail: choice }));
}

export function modelChoiceLabel(value: string | null): string {
  return BUILDER_MODEL_OPTIONS.find((o) => o.value === value)?.label ?? value ?? "AI";
}

export function useBuilderModelChoice(): [BuilderModelChoice, (c: BuilderModelChoice) => void] {
  const [choice, setChoice] = useState<BuilderModelChoice>(DEFAULT_MODEL_CHOICE);
  useEffect(() => {
    setChoice(getBuilderModelChoice());
    const onCustom = (e: Event) =>
      setChoice(normalizeBuilderModel((e as CustomEvent<unknown>).detail));
    const onStorage = () => setChoice(getBuilderModelChoice());
    window.addEventListener(CHANGE_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return [choice, setBuilderModelChoice];
}
