import { cn } from '@/lib/utils';

interface OrovaSpinnerProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function OrovaSpinner({ size = 'md', className }: OrovaSpinnerProps) {
  const dims =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
      ? 'w-4 h-4'
      : size === 'lg'
      ? 'w-9 h-9'
      : 'w-6 h-6';

  return (
    <span className={cn('relative inline-flex items-center justify-center shrink-0', dims, className)}>
      <span className="absolute inset-0 rounded-full border-2 border-[#E6DDD0]" />
      <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#541B2B] border-r-[#C8A96A] animate-spin" />
    </span>
  );
}

interface OrovaLoaderProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function OrovaLoader({ label = 'Fetching data...', size = 'md', className }: OrovaLoaderProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2.5 py-8 text-center', className)}>
      <OrovaSpinner size={size} />
      {label && (
        <span className="text-xs font-medium text-[#292929]/70 tracking-wide">{label}</span>
      )}
    </div>
  );
}
