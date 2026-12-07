import * as ContextMenuPrimitive from '@radix-ui/react-context-menu';
import type { ReactNode } from 'react';

export const ContextMenu = ContextMenuPrimitive.Root;
export const ContextMenuTrigger = ContextMenuPrimitive.Trigger;

export function ContextMenuContent({ children }: { children: ReactNode }) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        collisionPadding={8}
        className="ui-popover-motion z-[120] min-w-[185px] overflow-hidden rounded-[8px] border border-white/[0.1] bg-[var(--bg-popover)] p-1 text-zinc-200 shadow-[var(--shadow-popover)]"
      >
        {children}
      </ContextMenuPrimitive.Content>
    </ContextMenuPrimitive.Portal>
  );
}

export function ContextMenuItem({
  children,
  icon,
  destructive = false,
  onSelect,
}: {
  children: ReactNode;
  icon?: ReactNode;
  destructive?: boolean;
  onSelect?: () => void;
}) {
  return (
    <ContextMenuPrimitive.Item
      onSelect={onSelect}
      className={`flex cursor-pointer select-none items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] outline-none transition-colors ${
        destructive
          ? 'text-rose-400 data-[highlighted]:bg-rose-500/15 data-[highlighted]:text-rose-300'
          : 'text-zinc-300 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-white'
      }`}
    >
      {icon && <span className="shrink-0 opacity-80">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
    </ContextMenuPrimitive.Item>
  );
}

export function ContextMenuSeparator() {
  return <ContextMenuPrimitive.Separator className="my-1 h-px bg-white/[0.07]" />;
}
