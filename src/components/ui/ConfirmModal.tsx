import { IconLoader2, IconTrash } from "@tabler/icons-react";

import { Button } from "./Button";
import { Modal } from "./Modal";

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = "Delete",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal
      title={title}
      icon={<IconTrash size={16} stroke={1.65} className="h-4 w-4 shrink-0 text-red-500" />}
      onClose={() => {
        if (!loading) onCancel();
      }}
      maxWidthClass="max-w-sm"
    >
      <div className="space-y-4 p-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" disabled={loading} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={loading}
            onClick={onConfirm}
            className="cursor-pointer"
          >
            {loading && (
              <IconLoader2 size={14} stroke={1.65} className="h-3.5 w-3.5 animate-spin" />
            )}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
