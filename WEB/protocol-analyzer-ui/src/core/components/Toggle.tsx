type ToggleProps = {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  className?: string;
  disabled?: boolean;
};

export function Toggle({
  checked,
  onChange,
  label = "",
  className = "",
  disabled = false,
}: ToggleProps) {
  const classes = ["toggle", disabled ? "toggle-disabled" : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <label className={classes}>
      <input
        type="checkbox"
        role="switch"
        className="toggle-input"
        checked={checked}
        disabled={disabled}
        aria-label={label || undefined}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      <span className="toggle-track">
        <span className="toggle-thumb" />
      </span>
      {label && <span className="toggle-label">{label}</span>}
    </label>
  );
}
