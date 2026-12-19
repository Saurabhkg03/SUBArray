"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, BellRing, Check } from "lucide-react";

export interface ToastMessage {
  id: string;
  message: string;
  kind: "success" | "info" | "error";
}

export function ToastStack({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            className={`toast-item toast-${t.kind}`}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
          >
            {t.kind === "success" && <Check size={15} strokeWidth={2.5} />}
            {t.kind === "info" && <BellRing size={15} strokeWidth={2.2} />}
            {t.kind === "error" && <AlertCircle size={15} strokeWidth={2.2} />}
            <span>{t.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
