import React, { useEffect, useId, useRef, useState } from 'react';

interface ConfirmActionProps {
  label: string;
  confirmLabel: string;
  confirmMessage: string;
  onConfirm: () => string | null | Promise<string | null>;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  disabled?: boolean;
  disabledMessage?: string;
  buttonClassName?: string;
  confirmButtonClassName?: string;
}

const ConfirmAction: React.FC<ConfirmActionProps> = ({
  label,
  confirmLabel,
  confirmMessage,
  onConfirm,
  isOpen,
  onOpenChange,
  disabled = false,
  disabledMessage,
  buttonClassName = 'bg-blue-600 hover:bg-blue-700 text-white',
  confirmButtonClassName = 'bg-blue-600 hover:bg-blue-700 text-white',
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const confirmationId = useId();
  const titleId = useId();
  const descriptionId = useId();
  const resolvedIsOpen = isOpen ?? internalIsOpen;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previouslyOpen = useRef(false);

  useEffect(() => {
    const visible = resolvedIsOpen && !disabled;
    if (visible && !previouslyOpen.current) cancelRef.current?.focus();
    if (!visible && previouslyOpen.current && !disabled) triggerRef.current?.focus({preventScroll:true});
    previouslyOpen.current = visible;
  }, [resolvedIsOpen, disabled]);

  const handleOpenChange = (nextIsOpen: boolean) => {
    if (isOpen === undefined) {
      setInternalIsOpen(nextIsOpen);
    }

    onOpenChange?.(nextIsOpen);
  };

  const handleConfirm = async () => {
    if (disabled || submittingRef.current) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);

    try {
      const result = await onConfirm();
      if (result) {
        setError(result);
        return;
      }

      handleOpenChange(false);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Handlingen kunne ikke gennemføres.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (disabled) return;
          setError(null);
          handleOpenChange(!resolvedIsOpen);
        }}
        aria-expanded={resolvedIsOpen}
        aria-controls={resolvedIsOpen && !disabled ? confirmationId : undefined}
        disabled={disabled || isSubmitting}
        className={`w-full rounded px-4 py-3 font-bold transition disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500 ${buttonClassName}`}
      >
        {isSubmitting ? 'Behandler…' : label}
      </button>

      {disabled && disabledMessage && (
        <p className="text-sm text-red-600">{disabledMessage}</p>
      )}

      {resolvedIsOpen && !disabled && (
        <div
          id={confirmationId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onKeyDown={event => {
            if (event.key === 'Escape' && !isSubmitting) {
              event.preventDefault();
              event.stopPropagation();
              setError(null);
              handleOpenChange(false);
            }
          }}
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-gray-800 shadow-sm"
        >
          <p id={titleId} className="font-semibold text-amber-900">Bekræft handling</p>
          <p id={descriptionId} className="mt-1">{confirmMessage}</p>

          {error && (
            <p role="alert" className="mt-3 rounded bg-red-100 px-3 py-2 text-red-700">{error}</p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={disabled || isSubmitting}
              className={`min-h-11 flex-1 basis-32 rounded px-4 py-2 font-bold transition disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500 ${confirmButtonClassName}`}
            >
              {isSubmitting ? 'Behandler…' : confirmLabel}
            </button>
            <button
              ref={cancelRef}
              type="button"
              onClick={() => {
                if (isSubmitting) return;
                setError(null);
                handleOpenChange(false);
              }}
              disabled={isSubmitting}
              className="min-h-11 flex-1 basis-32 rounded bg-white px-4 py-2 font-semibold text-gray-700 ring-1 ring-gray-300 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:bg-gray-100"
            >
              Annuller
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ConfirmAction;
