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
        'fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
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
      // A date picker is open in a body portal. Its own outside-click handler
      // closes the calendar first, never the dialog underneath.
      event.preventDefault();
      return;
    }

    const target = event.detail.originalEvent.target;
    if (
      target instanceof Element &&
      (target.closest('[data-floating-alert="true"]') ||
        target.closest('[data-searchable-select-portal="true"]'))
    ) {
      // Alerts and searchable combobox popovers are intentionally rendered in
      // body portals above dialogs. Interacting with them must not dismiss the
      // dialog underneath.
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
      // Escape must first close an open combobox or calendar popover.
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
          'fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border/70 bg-background p-0 shadow-xl duration-200 outline-none sm:max-h-[92dvh] sm:w-[calc(100%-2rem)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          className,
        )}
        onInteractOutside={handleInteractOutside}
        onFocusOutside={handleFocusOutside}
        onEscapeKeyDown={handleEscapeKeyDown}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <DialogPrimitive.Close className="absolute top-4 right-4 z-20 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none">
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
        'flex shrink-0 flex-col gap-1.5 border-b border-border/70 bg-background px-5 py-4 pr-12 sm:px-6 sm:pr-12',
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
        'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6',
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
        'flex shrink-0 flex-col-reverse gap-2 border-t border-border/70 bg-background px-5 py-4 sm:flex-row sm:justify-end sm:px-6',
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
      className={cn('text-lg leading-none font-semibold tracking-tight', className)}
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
      className={cn('text-sm text-muted-foreground', className)}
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
