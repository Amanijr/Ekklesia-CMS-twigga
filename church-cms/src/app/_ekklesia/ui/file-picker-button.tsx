'use client';

import { useId, useRef, type ChangeEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '../icons';
import { buttonClassName, type ButtonSize, type ButtonVariant } from './button';
import { cn } from './utils';

export type FilePickerButtonProps = {
  /** Called with the selected file list (empty if cleared). */
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  /** Visible button label. Defaults to Common.choosePhoto / choosePhotos. */
  label?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconLeft?: IconName;
  className?: string;
  /** Optional id for the file input (Field label association). */
  id?: string;
};

/**
 * Visible “Choose photo(s)” control — hides the native file input chrome.
 */
export function FilePickerButton({
  onFiles,
  accept = 'image/jpeg,image/png,image/webp,image/gif',
  multiple = false,
  disabled = false,
  label,
  variant = 'secondary',
  size = 'sm',
  iconLeft = 'image',
  className,
  id,
}: FilePickerButtonProps): React.ReactElement {
  const t = useTranslations('Common');
  const reactId = useId();
  const inputId = id ?? `file-picker-${reactId}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const resolvedLabel =
    label ?? (multiple ? t('choosePhotos') : t('choosePhoto'));

  const onChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    onFiles(files);
  };

  return (
    <div className={cn('inline-flex flex-wrap items-center gap-2', className)}>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={onChange}
      />
      <label
        htmlFor={inputId}
        className={cn(
          buttonClassName({ variant, size }),
          disabled
            ? 'pointer-events-none cursor-not-allowed opacity-60'
            : 'cursor-pointer',
        )}
      >
        {iconLeft ? <Icon name={iconLeft} size={size === 'lg' ? 18 : 16} /> : null}
        <span className="truncate">{resolvedLabel}</span>
      </label>
    </div>
  );
}
