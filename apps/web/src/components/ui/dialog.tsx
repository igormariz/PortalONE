import type * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal(props: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose(props: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-zinc-950/45 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        className,
      )}
      {...props}
    />
  );
}

/**
 * Dialog shell with a strict three-zone flex layout:
 * fixed header, scrollable body and fixed footer.
 *
 * Never add `overflow-y-auto`, `grid` or global padding here. Those choices
 * force children to fake fixed zones with sticky positioning and negative
 * margins, which causes content to be clipped behind headers/footers.
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  onInteractOutside,
  onFocusOutside,
  onEscapeKeyDown,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean;
}) {
  const handleInteractOutside: React.ComponentProps<
    typeof DialogPrimitive.Content
  >['onInteractOutside'] = (event) => {
    onInteractOutside?.(event);

    if (event.defaultPrevented) return;

    if (
      document.body.getAttribute('data-date-picker-open') === 'true' ||
      document.querySelector('[data-date-picker-portal="true"]')
    ) {
      event.preventDefault();
      return;
    }

    const target = event.detail.originalEvent.target;
    if (
      target instanceof Element &&
      (target.closest('[data-floating-alert="true"]') ||
        target.closest('[data-searchable-select-portal="true"]'))
    ) {
      event.preventDefault();
    }
  };

  const handleEscapeKeyDown: React.ComponentProps<
    typeof DialogPrimitive.Content
  >['onEscapeKeyDown'] = (event) => {
    onEscapeKeyDown?.(event);

    if (event.defaultPrevented) return;

    if (
      document.querySelector('[data-searchable-select-portal="true"]') ||
      document.querySelector('[data-date-picker-portal="true"]')
    ) {
      event.preventDefault();
    }
  };

  const handleFocusOutside: React.ComponentProps<
    typeof DialogPrimitive.Content
  >['onFocusOutside'] = (event) => {
    onFocusOutside?.(event);

    if (event.defaultPrevented) return;

    if (
      document.body.getAttribute('data-date-picker-open') === 'true' ||
      document.querySelector('[data-date-picker-portal="true"]')
    ) {
      event.preventDefault();
      return;
    }

    const target = event.target;
    if (
      target instanceof Element &&
      target.closest('[data-searchable-select-portal="true"]')
    ) {
      event.preventDefault();
    }
  };

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-0 shadow-2xl duration-200 outline-none sm:max-h-[92dvh] sm:w-[calc(100%-2rem)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          className,
        )}
        onInteractOutside={handleInteractOutside}
        onFocusOutside={handleFocusOutside}
        onEscapeKeyDown={handleEscapeKeyDown}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <DialogPrimitive.Close className="absolute top-4 right-4 z-20 flex size-8 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 focus:ring-2 focus:ring-amber-500/40 focus:outline-hidden disabled:pointer-events-none">
            <X className="size-4" />
            <span className="sr-only">Fechar</span>
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        'flex shrink-0 flex-col gap-1.5 border-b border-zinc-200/80 bg-[#faf9f6] px-5 py-4 pr-12 sm:px-6 sm:pr-12',
        className,
      )}
      {...props}
    />
  );
}

/**
 * The only scrollable zone of a dialog. `min-h-0` is required so a flex child
 * can shrink inside a max-height parent; without it long forms push the footer
 * out of the viewport. The vertical padding guarantees real breathing room for
 * the first and last fields.
 */
function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white px-5 py-4 sm:px-6',
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'flex shrink-0 flex-col-reverse gap-2 border-t border-zinc-200/80 bg-[#faf9f6] px-5 py-4 sm:flex-row sm:justify-end sm:px-6',
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        'text-lg leading-tight font-bold tracking-tight text-zinc-900',
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-sm text-zinc-500', className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
