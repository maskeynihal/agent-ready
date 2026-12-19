interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Accessible on/off switch. Use this for every boolean toggle in the UI. */
export function Switch({ label, checked, onChange }: Props) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
      <span>{label}</span>
    </label>
  );
}
