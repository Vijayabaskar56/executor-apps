import { type FormEvent, useState } from "react"
import { Button } from "@/components/ui/button.tsx"
import { Dialog } from "@/components/ui/dialog.tsx"
import { Field, Input } from "@/components/ui/input.tsx"
import { saveBody } from "@/lib/actions.ts"

type BodyEntry = Parameters<typeof saveBody>[0]

/** The plausible span for each measure; a figure outside it is almost always a typo. */
const LIMITS = {
  weight: { min: 20, max: 300, unit: "kg" },
  sleep: { min: 0, max: 24, unit: "hours" },
  heartRate: { min: 20, max: 250, unit: "bpm" },
} as const

type Measure = keyof typeof LIMITS

type Values = Record<Measure, string> & { day: string }

type Errors = Partial<Record<Measure | "day" | "form", string>>

/** Reads "55,5" as well as "55.5", since a phone's decimal keypad may offer either. */
const parse = (text: string) => Number(text.trim().replace(",", "."))

/** Checks the form; returns the entry to save, or what is wrong with it. */
function validate(values: Values, today: string): { entry: BodyEntry } | { errors: Errors } {
  const errors: Errors = {}
  const numbers: Partial<Record<Measure, number>> = {}
  for (const measure of Object.keys(LIMITS) as Measure[]) {
    const text = values[measure].trim()
    if (text === "") continue
    const value = parse(text)
    const { min, max, unit } = LIMITS[measure]
    if (!Number.isFinite(value) || value < min || value > max) errors[measure] = `Enter ${min} to ${max} ${unit}`
    else numbers[measure] = value
  }
  if (values.day === "" || values.day > today) errors.day = "Pick today or an earlier day"
  const filled = (Object.keys(LIMITS) as Measure[]).some((measure) => values[measure].trim() !== "")
  if (!filled) errors.form = "Fill in at least one of weight, sleep or heart rate."
  if (Object.keys(errors).length > 0) return { errors }
  const entry: BodyEntry = { day: values.day }
  if (numbers.weight !== undefined) entry.weightKg = numbers.weight
  if (numbers.sleep !== undefined) entry.sleepHours = numbers.sleep
  if (numbers.heartRate !== undefined) entry.restingHr = Math.round(numbers.heartRate)
  return { entry }
}

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (message === undefined) return null
  return (
    <p id={id} className="mt-1 text-[13px] text-ink-2">
      {message}
    </p>
  )
}

interface MeasureFieldProps {
  measure: Measure
  label: string
  values: Values
  errors: Errors
  onChange: (measure: Measure, value: string) => void
  autoFocus?: boolean
}

function MeasureField({ measure, label, values, errors, onChange, autoFocus }: MeasureFieldProps) {
  const errorId = `log-${measure}-error`
  return (
    <div>
      <Field label={label} hint={LIMITS[measure].unit}>
        <Input
          inputMode="decimal"
          autoComplete="off"
          value={values[measure]}
          onChange={(event) => onChange(measure, event.target.value)}
          aria-invalid={errors[measure] !== undefined}
          aria-describedby={errors[measure] === undefined ? undefined : errorId}
          autoFocus={autoFocus}
        />
      </Field>
      <FieldError id={errorId} message={errors[measure]} />
    </div>
  )
}

/** The form inside the dialog. It mounts each time the dialog opens, so it always starts blank on today. */
function LogForm({ today, onDone }: { today: string; onDone: () => void }) {
  const [values, setValues] = useState<Values>({ weight: "", sleep: "", heartRate: "", day: today })
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  function change(field: keyof Values, value: string) {
    setValues({ ...values, [field]: value })
    // A field's complaint goes once it is edited; the rest wait for the next Save.
    if (errors[field] !== undefined || errors.form !== undefined) setErrors({ ...errors, [field]: undefined, form: undefined })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const checked = validate(values, today)
    if ("errors" in checked) {
      setErrors(checked.errors)
      return
    }
    setSaving(true)
    const saved = await saveBody(checked.entry)
    setSaving(false)
    // On failure the toast says why, and the values stay for another try.
    if (saved) onDone()
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <MeasureField measure="weight" label="Weight" values={values} errors={errors} onChange={change} autoFocus />
        <MeasureField measure="sleep" label="Sleep" values={values} errors={errors} onChange={change} />
        <MeasureField measure="heartRate" label="Resting heart rate" values={values} errors={errors} onChange={change} />
        <div>
          <Field label="Day">
            <Input
              type="date"
              value={values.day}
              max={today}
              onChange={(event) => change("day", event.target.value)}
              aria-invalid={errors.day !== undefined}
              aria-describedby={errors.day === undefined ? undefined : "log-day-error"}
            />
          </Field>
          <FieldError id="log-day-error" message={errors.day} />
        </div>
      </div>
      <p role="alert" className="mt-3 min-h-5 text-[13px] text-ink-2">
        {errors.form}
      </p>
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="ghost" size="lg" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="lg" disabled={saving}>
          {saving ? "Saving" : "Save"}
        </Button>
      </div>
    </form>
  )
}

interface LogDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  today: string
}

/** Logs weight, sleep or resting heart rate by hand, for days the phone missed or cannot measure. */
export function LogDialog({ open, onOpenChange, today }: LogDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Log body" description="Fill in any of them; the rest can stay empty.">
      <LogForm today={today} onDone={() => onOpenChange(false)} />
    </Dialog>
  )
}
