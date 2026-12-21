import { Plus } from "lucide-react"
import { type FormEvent, useState } from "react"
import { addWeekTask } from "@/lib/actions.ts"
import { Icon } from "@/lib/icons.tsx"

/** One line that adds a task to the week list chosen in Settings. Enter saves; the box clears at once. */
export function QuickAdd() {
  const [title, setTitle] = useState("")

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = title.trim()
    if (text === "") return
    setTitle("")
    // If the task app refuses, give the words back unless the user has already typed something new.
    void addWeekTask(text).then((saved) => {
      if (!saved) setTitle((current) => (current === "" ? text : current))
    })
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-3 border-t border-line py-2.5">
      <span className="grid size-[22px] shrink-0 place-items-center rounded-full border border-dashed border-line-strong text-ink-3">
        <Icon icon={Plus} size={12} />
      </span>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Add a task for this week"
        aria-label="Add a task for this week"
        maxLength={200}
        enterKeyHint="done"
        className="h-6 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 sm:text-sm"
      />
    </form>
  )
}
