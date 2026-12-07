import { forwardRef, type ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'md' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-sky-500 text-zinc-950 font-medium hover:bg-sky-400 active:bg-sky-500/90 border border-transparent',
  secondary:
    'bg-white/[0.04] text-zinc-200 font-medium border border-white/[0.09] hover:bg-white/[0.08] hover:border-white/[0.14] active:bg-white/[0.05]',
  ghost:
    'bg-transparent text-zinc-400 font-medium border border-transparent hover:bg-white/[0.06] hover:text-zinc-100 active:bg-white/[0.04]',
  destructive:
    'bg-rose-600/90 text-white font-medium border border-rose-500/40 hover:bg-rose-500 active:bg-rose-600',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-xs gap-1.5 rounded-[5px]',
  md: 'h-8 px-3 text-[13px] gap-1.5 rounded-[6px]',
  icon: 'h-8 w-8 p-0 justify-center rounded-[6px]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', className = '', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={`inline-flex items-center justify-center whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 disabled:pointer-events-none disabled:opacity-45 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';
