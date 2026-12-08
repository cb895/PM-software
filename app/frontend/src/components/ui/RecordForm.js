import React, { useState } from 'react';
import { Button } from './UI';
import './RecordForm.css';

/*
 * Config-driven form used by the record pages (validation, ranch modules).
 *
 * fields: [{ name, label, type, options, required, full, hint, placeholder, min, step }]
 *   type: 'text' | 'textarea' | 'date' | 'number' | 'select'
 *   options (select): [{ value, label }]
 *   full: span both grid columns
 *
 * On submit, empty strings become null and number fields are parsed, so the
 * payload can go straight to a FastAPI/pydantic endpoint. When `onlyChanged`
 * is set (edit forms), only fields that differ from `initial` are sent.
 */
export function toFormValues(fields, initial = {}) {
  const v = {};
  fields.forEach(f => {
    const raw = initial[f.name];
    if (raw == null) v[f.name] = f.default ?? '';
    else if (f.type === 'date') v[f.name] = String(raw).slice(0, 10);
    else v[f.name] = String(raw);
  });
  return v;
}

export function toPayload(fields, values) {
  const out = {};
  fields.forEach(f => {
    let val = values[f.name];
    if (typeof val === 'string') val = val.trim();
    if (val === '' || val == null) { out[f.name] = null; return; }
    if (f.type === 'number' || f.numeric) {
      const n = Number(val);
      out[f.name] = Number.isFinite(n) ? n : null;
      return;
    }
    out[f.name] = val;
  });
  return out;
}

export default function RecordForm({
  fields, initial, onSubmit, onCancel, loading, submitLabel = 'Save', onlyChanged = false,
}) {
  const [values, setValues] = useState(() => toFormValues(fields, initial));
  const [errors, setErrors] = useState({});

  const set = (name, value) => {
    setValues(v => ({ ...v, [name]: value }));
    if (errors[name]) setErrors(e => ({ ...e, [name]: null }));
  };

  const handleSubmit = e => {
    e.preventDefault();
    const errs = {};
    fields.forEach(f => {
      if (f.required && !String(values[f.name] ?? '').trim()) errs[f.name] = 'Required';
    });
    if (Object.keys(errs).length) { setErrors(errs); return; }

    let payload = toPayload(fields, values);
    if (onlyChanged) {
      const before = toPayload(fields, toFormValues(fields, initial));
      payload = Object.fromEntries(
        Object.entries(payload).filter(([k, v]) => v !== before[k])
      );
      if (!Object.keys(payload).length) { onCancel?.(); return; }
    }
    onSubmit(payload);
  };

  return (
    <form className="record-form" onSubmit={handleSubmit} noValidate>
      <div className="record-form-grid">
        {fields.map(f => {
          const id = `rf-${f.name}`;
          const common = {
            id,
            className: `field-input ${f.type === 'textarea' ? 'field-textarea' : ''} ${errors[f.name] ? 'field-input--error' : ''}`,
            value: values[f.name],
            onChange: e => set(f.name, e.target.value),
            placeholder: f.placeholder,
            disabled: f.disabled,
          };
          let control;
          if (f.type === 'textarea') control = <textarea rows={f.rows || 3} {...common} />;
          else if (f.type === 'select') control = (
            <select {...common}>
              {!f.required && <option value="">—</option>}
              {f.required && !values[f.name] && <option value="">Select…</option>}
              {(f.options || []).map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          );
          else control = (
            <input
              type={f.type || 'text'}
              min={f.min} step={f.step ?? (f.type === 'number' ? 'any' : undefined)}
              {...common}
            />
          );
          return (
            <div key={f.name} className={`field ${f.full || f.type === 'textarea' ? 'record-form-full' : ''}`}>
              <label className="field-label" htmlFor={id}>
                {f.label}{f.required && <span className="record-form-req"> *</span>}
              </label>
              {control}
              {errors[f.name] && <span className="field-error">{errors[f.name]}</span>}
              {f.hint && !errors[f.name] && <span className="field-hint">{f.hint}</span>}
            </div>
          );
        })}
      </div>
      <div className="record-form-actions">
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" loading={loading}>{submitLabel}</Button>
      </div>
    </form>
  );
}
