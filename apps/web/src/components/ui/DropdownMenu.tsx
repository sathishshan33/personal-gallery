import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  children,
  align = 'end',
  side = 'bottom',
  sideOffset = 6,
  className = '',
}: {
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  sideOffset?: number;
  className?: string;
}) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        align={align}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={8}
        className={`ui-popover-motion z-[120] min-w-[200px] overflow-hidden rounded-[8px] border border-white/[0.1] bg-[var(--bg-popover)] p-1 text-zinc-200 shadow-[var(--shadow-popover)] ${className}`}
      >
        {children}
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuLabel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <DropdownMenuPrimitive.Label
      className={`px-2.5 py-1.5 text-xs text-zinc-400 ${className}`}
    >
      {children}
    </DropdownMenuPrimitive.Label>
  );
}

export function DropdownMenuSeparator() {
  return (
    <DropdownMenuPrimitive.Separator className="my-1 h-px bg-white/[0.07]" />
  );
}

export function DropdownMenuItem({
  children,
  icon,
  destructive = false,
  onSelect,
  disabled = false,
}: {
  children: ReactNode;
  icon?: ReactNode;
  destructive?: boolean;
  onSelect?: () => void;
  disabled?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Item
      disabled={disabled}
      onSelect={onSelect}
      className={`flex cursor-pointer select-none items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40 ${
        destructive
          ? 'text-rose-400 data-[highlighted]:bg-rose-500/15 data-[highlighted]:text-rose-300'
          : 'text-zinc-300 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-white'
      }`}
    >
      {icon && <span className="shrink-0 opacity-80">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
    </DropdownMenuPrimitive.Item>
  );
}
