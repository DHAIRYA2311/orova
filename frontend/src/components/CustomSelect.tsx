import React, { Children, isValidElement, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { OrovaSpinner } from '@/components/ui/OrovaLoader';

export interface CustomSelectOption {
  value: string | number;
  label: React.ReactNode;
  disabled?: boolean;
}

interface CustomSelectProps {
  value?: string | number | null;
  onChange?: (e: { target: { value: string } }) => void;
  onValueChange?: (val: string) => void;
  children?: React.ReactNode;
  items?: CustomSelectOption[];
  className?: string;
  placeholder?: string;
  searchable?: boolean;
  disabled?: boolean;
  isLoading?: boolean;
  loadingText?: string;
}

const EMPTY_SENTINEL = '__orova_empty__';

function extractTextLabel(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractTextLabel).join('');
  if (isValidElement(node) && (node as any).props?.children) {
    return extractTextLabel((node as any).props.children);
  }
  return '';
}

export function CustomSelect({
  value,
  onChange,
  onValueChange,
  children,
  items,
  className,
  placeholder,
  searchable,
  disabled = false,
  isLoading = false,
  loadingText = 'Fetching options...',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);

  const handleValueChange = (val: string) => {
    const cleanVal = val === EMPTY_SENTINEL ? '' : val;
    if (onChange) {
      onChange({ target: { value: cleanVal } });
    }
    if (onValueChange) {
      onValueChange(cleanVal);
    }
    setOpen(false);
  };

  const options: CustomSelectOption[] = items ? [...items] : [];
  if (!items && children) {
    const collectOptions = (nodes: React.ReactNode) => {
      Children.forEach(nodes, (child) => {
        if (!isValidElement(child)) return;
        if (child.type === 'option') {
          const props = (child as any).props;
          const rawVal = props.value !== undefined ? props.value : extractTextLabel(props.children);
          options.push({
            value: rawVal,
            label: props.children,
            disabled: Boolean(props.disabled),
          });
        } else if (child.type === React.Fragment && (child as any).props?.children) {
          collectOptions((child as any).props.children);
        }
      });
    };
    collectOptions(children);
  }

  const safeOptions = options.map((opt) => ({
    ...opt,
    rawLabel: extractTextLabel(opt.label),
    value:
      opt.value === '' || opt.value === undefined || opt.value === null
        ? EMPTY_SENTINEL
        : String(opt.value),
  }));

  const safeValue =
    value === '' || value === undefined || value === null ? EMPTY_SENTINEL : String(value);

  const shouldSearch = searchable ?? safeOptions.length >= 10;

  if (shouldSearch) {
    const selectedOption = safeOptions.find((opt) => opt.value === safeValue);

    return (
      <Popover open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            data-state={open ? 'open' : 'closed'}
            className={cn(
              'group flex min-h-9 w-full items-center justify-between gap-2 rounded-xl border border-[#E2D9CC] bg-white px-3.5 py-2 text-xs font-medium text-[#292929] shadow-2xs transition-all cursor-pointer',
              'hover:border-[#541B2B]/55 hover:bg-[#F5EFE5]/45',
              'focus:outline-none focus:border-[#541B2B] focus:ring-2 focus:ring-[#541B2B]/15',
              'data-[state=open]:border-[#541B2B] data-[state=open]:ring-2 data-[state=open]:ring-[#541B2B]/15',
              'disabled:cursor-not-allowed disabled:opacity-55',
              className
            )}
          >
            <span className={cn('truncate text-left', !selectedOption && 'text-gray-400')}>
              {isLoading
                ? loadingText
                : selectedOption
                ? selectedOption.label
                : placeholder || 'Select an option'}
            </span>
            <span className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F5EFE5] text-[#541B2B] transition-all duration-200 group-hover:bg-[#541B2B]/10 group-data-[state=open]:bg-[#541B2B] group-data-[state=open]:text-white group-data-[state=open]:rotate-180">
              {isLoading ? (
                <OrovaSpinner size="xs" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 stroke-[2.25]" />
              )}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[var(--radix-popover-trigger-width)] min-w-[230px] p-0 rounded-2xl border border-[#E2D9CC] bg-white shadow-xl z-[120] overflow-hidden"
          align="start"
        >
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#292929]/70">
              <OrovaSpinner size="sm" />
              <span>{loadingText}</span>
            </div>
          ) : (
            <Command>
              <CommandInput placeholder="Search options..." className="text-xs" />
              <CommandList className="max-h-60 p-1">
                <CommandEmpty className="py-4 text-center text-xs text-gray-400">
                  No matching option.
                </CommandEmpty>
                <CommandGroup>
                  {safeOptions.map((opt, i) => (
                    <CommandItem
                      key={`${opt.value}-${i}`}
                      value={`${opt.rawLabel} ${opt.value}`}
                      disabled={opt.disabled}
                      onSelect={() => handleValueChange(opt.value)}
                      className={cn(
                        'rounded-xl py-2 px-2.5 text-xs font-medium cursor-pointer aria-selected:bg-[#F5EFE5] aria-selected:text-[#541B2B]',
                        safeValue === opt.value && 'bg-[#F5EFE5]/85 text-[#541B2B] font-semibold'
                      )}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-3.5 w-3.5 text-[#541B2B] shrink-0',
                          safeValue === opt.value ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      <span className="truncate">{opt.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          )}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Select value={safeValue} onValueChange={handleValueChange} disabled={disabled}>
      <SelectTrigger className={className} isLoading={isLoading}>
        <SelectValue placeholder={isLoading ? loadingText : placeholder || 'Select an option'} />
      </SelectTrigger>
      <SelectContent>
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-[#292929]/70">
            <OrovaSpinner size="sm" />
            <span>{loadingText}</span>
          </div>
        ) : safeOptions.length === 0 ? (
          <div className="py-3 text-center text-xs text-gray-400">No options available</div>
        ) : (
          safeOptions.map((opt, i) => (
            <SelectItem key={`${opt.value}-${i}`} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  );
}
