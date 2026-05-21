// Minimal toast hook — single global queue.

import * as React from "react";
import type { ToastProps } from "@/components/ui/toast";

type ToasterToast = ToastProps & {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
};

const listeners: Array<(t: ToasterToast[]) => void> = [];
let toasts: ToasterToast[] = [];

function emit() {
  listeners.forEach((l) => l(toasts));
}

let counter = 0;
export function toast(opts: Omit<ToasterToast, "id">) {
  const id = String(++counter);
  toasts = [{ ...opts, id }, ...toasts].slice(0, 5);
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, 5000);
  return id;
}

export function useToast() {
  const [state, setState] = React.useState<ToasterToast[]>(toasts);
  React.useEffect(() => {
    listeners.push(setState);
    return () => {
      const i = listeners.indexOf(setState);
      if (i >= 0) listeners.splice(i, 1);
    };
  }, []);
  return { toasts: state, toast };
}
