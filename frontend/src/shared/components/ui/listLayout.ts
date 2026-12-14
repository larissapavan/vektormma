export const listGrid = 'grid items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]'
export const sidebar = 'rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-2'
export const option = (active: boolean) => `flex min-h-11 w-full cursor-pointer items-center rounded-sm px-2 py-2 text-left text-xs sm:px-3 sm:text-sm ${active ? 'bg-[var(--brand-wash)] font-bold' : 'font-medium hover:bg-[var(--panel-hover)]'}`
