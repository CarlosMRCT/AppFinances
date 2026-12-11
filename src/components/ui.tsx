import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type Ref } from 'react';
import { Link, type LinkProps } from 'react-router';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  ref?: Ref<HTMLInputElement>;
};

export function Field({ label, error, className = '', ref, ...rest }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <input
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`rounded-xl border bg-surface px-4 py-3 text-base text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 ${
          error ? 'border-expense' : 'border-line'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p id={errorId} className="text-sm text-expense">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean };

export function Button({ loading, disabled, children, className = '', type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`flex min-h-12 items-center justify-center rounded-xl bg-primary px-4 py-3 text-base font-semibold text-on-primary transition-opacity active:opacity-80 disabled:opacity-50 ${className}`}
      {...rest}>
      {loading ? <Spinner /> : children}
    </button>
  );
}

export function TextLink({ className = '', ...rest }: LinkProps) {
  return <Link className={`py-2 text-center text-primary underline-offset-4 hover:underline ${className}`} {...rest} />;
}

export function Spinner({ label = 'Carregando' }: { label?: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      className="inline-block size-5 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

export function ErrorMessage({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-expense">
      {children}
    </p>
  );
}
