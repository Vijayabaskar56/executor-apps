// One look for every chart, as props to spread onto Recharts parts. Colours are CSS variables,
// so charts follow the theme toggle without re-rendering.

/**
 * Series colours, used in this order and never any other: a chart with one series is blue, a
 * second series is orange, a third is aqua. These three pass the colour-blind checks in every
 * pairing on both themes (validate_palette.js from the dataviz skill); a fourth hue does not,
 * so a chart with more series folds the rest into "Other" or splits into small charts.
 * Orange and aqua are faint on the light surface, so any chart using them also shows its
 * numbers as text: a legend with values, labels on the latest marks, or a list beside it.
 */
export const seriesColor = {
  blue: "var(--series-blue)",
  orange: "var(--series-orange)",
  aqua: "var(--series-aqua)",
  /** A comparison that is not a measure of its own, such as last month. Draw it dashed or behind. */
  muted: "var(--series-muted)",
} as const

const tick = { fill: "var(--ink-3)", fontSize: 11 } as const

/** Axes recede: no lines, small quiet labels. */
export const xAxisProps = { axisLine: false, tickLine: false, tick, tickMargin: 8, minTickGap: 24 } as const

export const yAxisProps = { axisLine: false, tickLine: false, tick, tickMargin: 4, width: 40 } as const

/** Solid hairlines across, none down. */
export const gridProps = { stroke: "var(--line)", strokeWidth: 1, vertical: false } as const

/** Thin bars with a rounded top, flat on the baseline. */
export const barProps = { maxBarSize: 24, radius: [4, 4, 0, 0] as [number, number, number, number], isAnimationActive: true, animationDuration: 500 } as const

/** 2px lines; the hovered point gets a ring in the surface colour so it stays clear of the line. */
export const lineProps = {
  strokeWidth: 2,
  dot: false,
  activeDot: { r: 4, strokeWidth: 2, stroke: "var(--surface)" },
  isAnimationActive: true,
  animationDuration: 600,
} as const

/** The fill under a line, at a tenth of its colour. */
export const AREA_OPACITY = 0.1

/** What follows the pointer: a hairline on line charts, a soft band on bar charts. */
export const lineCursor = { stroke: "var(--line-strong)", strokeWidth: 1 } as const

export const barCursor = { fill: "var(--inset)" } as const

/** A reference line, such as a target, drawn dashed so it does not read as data. */
export const referenceProps = { stroke: "var(--ink-3)", strokeWidth: 1, strokeDasharray: "3 3" } as const
