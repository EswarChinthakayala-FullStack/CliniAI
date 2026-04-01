import * as React from "react"
import { DayPicker, getDefaultClassNames } from "react-day-picker"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { ChevronLeftIcon, ChevronRightIcon, ChevronDownIcon } from "lucide-react"

/*
  Calendar — ClinicAI / Supabase theme
  ─────────────────────────────────────
  • Only `rounded` (4 px)
  • shadcn CSS vars throughout
  • Date number is always perfectly centred — selected or not
*/

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  locale,
  formatters,
  components,
  ...props
}) {
  const defaultClassNames = getDefaultClassNames()

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        "group/calendar bg-background p-4 [--cell-size:2rem] [--cell-radius:0.25rem]",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className
      )}
      captionLayout={captionLayout}
      locale={locale}
      formatters={{
        formatMonthDropdown: (date) =>
          date.toLocaleString(locale?.code, { month: "short" }),
        ...formatters,
      }}
      classNames={{
        root: cn("w-fit", defaultClassNames.root),
        months: cn("relative flex flex-col gap-4 md:flex-row", defaultClassNames.months),
        month:  cn("flex w-full flex-col gap-4", defaultClassNames.month),

        nav: cn(
          "absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
          defaultClassNames.nav
        ),
        button_previous: cn(
          buttonVariants({ variant: buttonVariant }),
          "size-(--cell-size) rounded p-0 select-none hover:bg-primary/10 hover:text-primary aria-disabled:opacity-30",
          defaultClassNames.button_previous
        ),
        button_next: cn(
          buttonVariants({ variant: buttonVariant }),
          "size-(--cell-size) rounded p-0 select-none hover:bg-primary/10 hover:text-primary aria-disabled:opacity-30",
          defaultClassNames.button_next
        ),

        month_caption: cn(
          "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
          defaultClassNames.month_caption
        ),
        caption_label: cn(
          "text-sm font-bold text-foreground select-none tracking-tight",
          captionLayout !== "label" && "flex items-center gap-1 rounded text-sm [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
          defaultClassNames.caption_label
        ),

        dropdowns:     cn("flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium", defaultClassNames.dropdowns),
        dropdown_root: cn("relative rounded", defaultClassNames.dropdown_root),
        dropdown:      cn("absolute inset-0 bg-popover opacity-0", defaultClassNames.dropdown),

        table:    "w-full border-collapse",
        weekdays: cn("flex", defaultClassNames.weekdays),
        weekday:  cn(
          "flex-1 rounded text-[0.75rem] font-semibold text-muted-foreground/50 select-none py-1 text-center uppercase tracking-wider",
          defaultClassNames.weekday
        ),

        week: cn("mt-1.5 flex w-full", defaultClassNames.week),
        week_number_header: cn("w-(--cell-size) select-none", defaultClassNames.week_number_header),
        week_number: cn("text-[0.75rem] text-muted-foreground/40 select-none", defaultClassNames.week_number),

        /* ── Day cell wrapper ──
           aspect-square so it's always a square, no extra padding */
        day: cn(
          "group/day relative aspect-square h-full w-full p-0 text-center select-none",
          props.showWeekNumber
            ? "[&:nth-child(2)[data-selected=true]_button]:rounded-l"
            : "[&:first-child[data-selected=true]_button]:rounded-l",
          "[&:last-child[data-selected=true]_button]:rounded-r",
          defaultClassNames.day
        ),

        range_start: cn(
          "relative isolate z-0 rounded-l bg-primary/10 after:absolute after:inset-y-0 after:right-0 after:w-3 after:bg-primary/10",
          defaultClassNames.range_start
        ),
        range_middle: cn("rounded-none bg-primary/10 text-foreground", defaultClassNames.range_middle),
        range_end: cn(
          "relative isolate z-0 rounded-r bg-primary/10 after:absolute after:inset-y-0 after:left-0 after:w-3 after:bg-primary/10",
          defaultClassNames.range_end
        ),

        today: cn(
          "rounded bg-primary/8 text-primary font-semibold data-[selected=true]:rounded-none",
          defaultClassNames.today
        ),
        outside: cn("text-muted-foreground/30 aria-selected:text-muted-foreground/30", defaultClassNames.outside),
        disabled: cn("text-muted-foreground opacity-25 cursor-not-allowed", defaultClassNames.disabled),
        hidden:   cn("invisible", defaultClassNames.hidden),

        ...classNames,
      }}
      components={{
        Root: ({ className, rootRef, ...props }) => (
          <div data-slot="calendar" ref={rootRef} className={cn(className)} {...props} />
        ),

        Chevron: ({ className, orientation, ...props }) => {
          if (orientation === "left")  return <ChevronLeftIcon  className={cn("size-4", className)} {...props} />
          if (orientation === "right") return <ChevronRightIcon className={cn("size-4", className)} {...props} />
          return <ChevronDownIcon className={cn("size-4", className)} {...props} />
        },

        DayButton: (props) => <CalendarDayButton locale={locale} {...props} />,

        WeekNumber: ({ children, ...props }) => (
          <td {...props}>
            <div className="flex size-(--cell-size) items-center justify-center text-center">{children}</div>
          </td>
        ),

        ...components,
      }}
      {...props}
    />
  )
}

function CalendarDayButton({ className, day, modifiers, locale, ...props }) {
  const defaultClassNames = getDefaultClassNames()
  const ref = React.useRef(null)

  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus()
  }, [modifiers.focused])

  return (
    <button
      ref={ref}
      data-day={day.date.toLocaleDateString(locale?.code)}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      {...props}
      className={cn(
        /* ── Size: fill the parent square cell perfectly ── */
        "relative isolate z-10",
        "w-full h-full",                    /* fill the aspect-square cell    */
        "min-w-(--cell-size)",

        /* ── CRITICAL: centre the number ── */
        "flex items-center justify-center", /* horizontal + vertical centre   */
        "text-sm leading-none font-normal", /* single-line number, no orphans */

        /* ── Reset ── */
        "border-0 p-0 m-0",
        "cursor-pointer select-none",
        "transition-all duration-150",
        "rounded",                          /* always 4 px, never more        */

        /* ── Hover ── */
        "hover:bg-primary/10 hover:text-primary",

        /* ── Focus ring ── */
        "group-data-[focused=true]/day:ring-2 group-data-[focused=true]/day:ring-primary/40",
        "group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10",

        /* ── Selected single ── */
        "data-[selected-single=true]:bg-primary",
        "data-[selected-single=true]:text-primary-foreground",
        "data-[selected-single=true]:font-semibold",
        "data-[selected-single=true]:shadow-[0_0_0_2px_hsl(var(--primary)/0.25)]",
        "data-[selected-single=true]:rounded",   /* keep rounded even when selected */

        /* ── Range start ── */
        "data-[range-start=true]:rounded",
        "data-[range-start=true]:bg-primary",
        "data-[range-start=true]:text-primary-foreground",
        "data-[range-start=true]:font-semibold",

        /* ── Range middle ── */
        "data-[range-middle=true]:rounded-none",
        "data-[range-middle=true]:bg-primary/10",
        "data-[range-middle=true]:text-foreground",

        /* ── Range end ── */
        "data-[range-end=true]:rounded",
        "data-[range-end=true]:bg-primary",
        "data-[range-end=true]:text-primary-foreground",
        "data-[range-end=true]:font-semibold",

        defaultClassNames.day,
        className
      )}
    />
  )
}

export { Calendar, CalendarDayButton }