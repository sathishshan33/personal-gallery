import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SelectProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: SelectOption<T>[];
  icon?: ReactNode;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
  align?: 'start' | 'center' | 'end';
}

export function Select<T extends string = string>({
  value,
  onValueChange,
  options,
  icon,
  placeholder,
  ariaLabel,
  size = 'md',
  className = '',
  align = 'start',
}: SelectProps<T>) {
  const heightCls = size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]';

  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={`inline-flex items-center justify-between gap-2 rounded-[6px] border border-white/[0.09] bg-white/[0.04] font-medium text-zinc-200 transition-colors duration-150 outline-none hover:border-white/[0.16] hover:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-sky-500/50 data-[state=open]:border-white/[0.22] data-[state=open]:bg-white/[0.08] ${heightCls} ${className}`}
      >
        <span className="flex items-center gap-1.5 truncate">
          {icon && <span className="shrink-0 text-zinc-400">{icon}</span>}
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          align={align}
          collisionPadding={8}
          className="ui-popover-motion z-[120] min-w-[var(--radix-select-trigger-width)] max-h-[280px] overflow-hidden rounded-[8px] border border-white/[0.1] bg-[var(--bg-popover)] p-1 text-zinc-200 shadow-[var(--shadow-popover)]"
        >
          <SelectPrimitive.Viewport className="space-y-0.5">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex cursor-pointer select-none items-center justify-between gap-3 rounded-[5px] px-2.5 py-1.5 text-[13px] text-zinc-300 outline-none transition-colors data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-white data-[state=checked]:font-medium data-[state=checked]:text-white"
              >
                <span className="flex items-center gap-2 truncate">
                  {opt.icon && <span className="shrink-0 text-zinc-400">{opt.icon}</span>}
                  <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                </span>
                <SelectPrimitive.ItemIndicator>
                  <Check className="h-3.5 w-3.5 text-sky-400" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
