export function SectionHeader({ kicker, title, children, actions }: { kicker?: string; title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        {kicker && <div className="card-tab">{kicker}</div>}
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {children && <p className="mt-1 max-w-3xl text-[15.5px] text-muted">{children}</p>}
      </div>
      {actions}
    </header>
  );
}
